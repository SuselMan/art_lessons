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
    from round_marker258 import _number,_curve
    allowed={'id','version','model','category','tip','paperInteraction','spacing','flow','flowPer','flowSpan','sizeByPressure','flowByPressure','opacityByPressure','pressureSmoothingPx','opacity','behavior'}
    if (set(descriptor)-allowed or not isinstance(descriptor.get('id'),str) or not re.fullmatch(r'imported-[a-f0-9]{16,64}',descriptor['id'])
            or descriptor.get('category') not in ('line','paint','wet','soft','texture','scatter')
            or not _number(descriptor.get('spacing'),.000001,2) or not _number(descriptor.get('flow'),0,1)
            or 'flowSpan' in descriptor and not _number(descriptor['flowSpan'],.01,1)
            or not _number(descriptor.get('opacity'),0,1) or not _number(descriptor.get('pressureSmoothingPx'),0,100)
            or descriptor.get('flowPer') not in ('pass','stamp')
            or not _curve(descriptor.get('sizeByPressure'),8) or not _curve(descriptor.get('flowByPressure')) or not _curve(descriptor.get('opacityByPressure'))):return False
    tip=descriptor.get('tip');b=descriptor.get('behavior')
    if not isinstance(tip,dict) or not isinstance(b,dict):return False
    import math
    if not _number(tip.get('hardness'),0,1) or not _number(tip.get('aspect'),1,16) or not _number(tip.get('angle'),-2*math.pi,2*math.pi) or tip.get('rotation') not in ('fixed','path','travel'):return False
    if 'maskBounds' in tip:
        bounds=tip['maskBounds']
        if (not isinstance(bounds,dict) or set(bounds)!={'x','y','width','height'} or not _number(bounds['x'],0,1) or not _number(bounds['y'],0,1) or not _number(bounds['width'],1/2048,1) or not _number(bounds['height'],1/2048,1) or bounds['x']+bounds['width']>1 or bounds['y']+bounds['height']>1):return False
    speed=b.get('speedInput')
    if speed is not None and (not isinstance(speed,dict) or set(speed)!={'version','space','maximum','estimator'} or type(speed['version']) is not int or speed['version']!=1 or speed['space']!='view' or not _number(speed['maximum'],.001,1000) or speed['estimator']!='grafettoEMA30ms'):return False
    spacing=b.get('spacing')
    if spacing is not None:
        if not isinstance(spacing,dict) or set(spacing)-{'mode','coefficient','isotropic','axisScale','angleOffset'} or spacing.get('mode') not in ('kritaAuto','diameter') or not _number(spacing.get('coefficient'),0 if spacing.get('mode')=='diameter' else .001,100) or 'isotropic' in spacing and type(spacing['isotropic']) is not bool or 'angleOffset' in spacing and not _number(spacing['angleOffset'],-math.pi,math.pi):return False
        if 'axisScale' in spacing:
            axis=spacing['axisScale']
            if not isinstance(axis,dict) or set(axis)!={'x','y'} or not _number(axis['x'],0,2) or not _number(axis['y'],0,2) or axis['x']<=0 or axis['y']<=0:return False
    color=tip.get('color');r=b.get('rendering')
    return (tip.get('kind')=='bitmap' and isinstance(tip.get('mask'),str) and re.fullmatch(r'asset:[a-f0-9]{64}',tip['mask']) and not set(tip)-{'kind','mask','maskBounds','hardness','aspect','rotation','angle','color'}
            and isinstance(color,dict) and set(color)=={'planes'} and isinstance(color['planes'],list) and len(color['planes'])==3
            and all(isinstance(x,str) and re.fullmatch(r'asset:[a-f0-9]{64}',x) for x in color['planes'])
            and b.get('version')==2 and b.get('erase') is True and not set(b)-{'version','rendering','spacing','speedInput','erase'}
            and isinstance(r,dict) and not set(r)-{'mode','accumulation','blendMode','wetEdges','burntEdges','burntEdgesMode','opacityCeiling'} and r.get('mode')=='buildUp' and r.get('accumulation')=='directOver' and r.get('blendMode')=='normal'
            and _number(r.get('wetEdges'),0,0) and _number(r.get('burntEdges'),0,0) and r.get('burntEdgesMode') in ('normal','multiply','screen','overlay','darken','lighten','colorBurn','linearBurn','colorDodge','add','subtract','difference','exclusion','softLight','hardLight','divide','linearLight','vividLight','pinLight','hardMix','darkerColor','lighterColor','hue','saturation','color','luminosity') and ('opacityCeiling' not in r or r['opacityCeiling'] in ('shape','uniform')))
