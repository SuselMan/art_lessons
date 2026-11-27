"""WIP source alpha for native IMAGESTAMP erase; not publicly admitted.

Pinned KoCompositeOpErase multiplies destination alpha by one minus the
source alpha, opacity and optional mask. It does not inspect source RGB.
The native image classifier and rendering/host state still gate admission.
"""
from PIL import Image


def image_stamp_erase_alpha(image):
    if image.mode not in ('RGB','RGBA'):
        raise ValueError('IMAGESTAMP erase requires RGB or RGBA source')
    return image.getchannel('A') if image.mode=='RGBA' else Image.new('L',image.size,255)


def is_png_native_image(image):
    """KisPngBrush classifies only opaque all-gray pixels as MASK."""
    if image.mode not in ('RGB','RGBA'):
        raise ValueError('PNG classifier requires RGB or RGBA source')
    rgba=image.convert('RGBA')
    return any(r!=g or g!=b or a!=255 for r,g,b,a in rgba.get_flattened_data())
