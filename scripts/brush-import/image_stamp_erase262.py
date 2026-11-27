"""WIP source alpha for native IMAGESTAMP erase; not publicly admitted.

Pinned KoCompositeOpErase multiplies destination alpha by one minus the
source alpha, opacity and optional mask. It does not inspect source RGB.
The native image classifier and rendering/host state still gate admission.
"""
import re
from contextvars import ContextVar
from PIL import Image

# Private testing only; public importer never sets it.
IMAGE_ERASE262 = ContextVar("IMAGE_ERASE262",default=False)


def image_stamp_erase_alpha(image):
    if image.mode not in ('RGB','RGBA'):
        raise ValueError('IMAGESTAMP erase requires RGB or RGBA source')
    return image.convert('RGBA').getchannel('A')


def is_png_native_image(image):
    """KisPngBrush classifies only opaque all-gray pixels as MASK."""
    if image.mode not in ('RGB','RGBA'):
        raise ValueError('PNG classifier requires RGB or RGBA source')
    rgba=image.convert('RGBA')
    return any(r!=g or g!=b or a!=255 for r,g,b,a in rgba.get_flattened_data())


def image_stamp_erase_scope(descriptor):
    """Candidate restricted to static root Pixel RGBA + ordinary eraser."""
    if not isinstance(descriptor,dict) or type(descriptor.get('version')) is not int or descriptor['version']!=262 or descriptor.get('model')!='stamp' or descriptor.get('paperInteraction')!=0:
        return False
    if any(k in descriptor for k in ('mixer','wet','texture','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal','scatter')):
        return False
    tip=descriptor.get('tip');b=descriptor.get('behavior')
    if not isinstance(tip,dict) or not isinstance(b,dict):return False
    color=tip.get('color');r=b.get('rendering')
    return (tip.get('kind')=='bitmap' and isinstance(tip.get('mask'),str) and re.fullmatch(r'asset:[a-f0-9]{64}',tip['mask']) and not set(tip)-{'kind','mask','maskBounds','hardness','aspect','rotation','angle','color'}
            and isinstance(color,dict) and set(color)=={'planes'} and isinstance(color['planes'],list) and len(color['planes'])==3
            and all(isinstance(x,str) and re.fullmatch(r'asset:[a-f0-9]{64}',x) for x in color['planes'])
            and b.get('version')==2 and b.get('erase') is True and not set(b)-{'version','rendering','spacing','speedInput','erase'}
            and isinstance(r,dict) and not set(r)-{'mode','accumulation','blendMode','wetEdges','burntEdges','burntEdgesMode','opacityCeiling'} and r.get('mode')=='buildUp' and r.get('accumulation')=='directOver' and r.get('blendMode')=='normal'
            and r.get('wetEdges',0)==0 and r.get('burntEdges',0)==0 and not r.get('gammaCorrect') and not r.get('luminance'))
