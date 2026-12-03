"""Offline texture tone compilation, independently implemented from native math.

Reference (not incorporated code): Krita bd6e8d061d2f0388c5b10278786cf0fe62e3135f,
plugins/paintops/libpaintop/KisTextureMaskInfo.cpp, recalculateMask:
https://invent.kde.org/graphics/krita/-/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/libpaintop/KisTextureMaskInfo.cpp

Supply already decoded native pattern pixels,
not positive GBR brush coverage.
"""
import math
import struct
from PIL import Image
from brush_contract import MAX_PIXELS


def _float32(value):
    try:
        return struct.unpack('=f', struct.pack('=f', value))[0]
    except OverflowError:
        return math.copysign(math.inf, value)


def _byte(value):
    return min(255, max(0, math.floor(value * 255 + .5)))


def native_pattern_size(size, scale):
    """Compute Krita's scaled image size before allocating its pixel storage."""
    if scale == 0 or abs(scale - 1) * 1e12 <= min(abs(scale), 1):
        return size
    if max(size) * scale > 8193:
        raise ValueError('Krita texture native period exceeds8192')

    from PyQt5.QtCore import QRect, QSize, Qt
    from PyQt5.QtGui import QTransform

    rect = QTransform().scale(scale, scale).mapRect(QRect(0, 0, *size))
    bounds = QSize(max(2, rect.width()), max(2, rect.height()))
    scaled = QSize(*size).scaled(bounds, Qt.KeepAspectRatio)
    return scaled.width(), scaled.height()


def resample_pattern(image, size):
    """Apply the same ARGB32 smooth filter as KisTextureMaskInfo."""
    from PyQt5.QtCore import Qt
    from PyQt5.QtGui import QImage

    rgba = image.convert('RGBA')
    raw = rgba.tobytes()
    source = QImage(raw, rgba.width, rgba.height, rgba.width * 4, QImage.Format_RGBA8888)
    scaled = source.convertToFormat(QImage.Format_ARGB32).scaled(
        *size, Qt.IgnoreAspectRatio, Qt.SmoothTransformation
    ).convertToFormat(QImage.Format_RGBA8888)
    pixels = scaled.constBits().asstring(scaled.sizeInBytes())
    return Image.frombytes('RGBA', size, pixels)


def pattern_has_alpha(image):
    """Match KoPattern's scan for at least one nonopaque source pixel."""
    return image.convert('RGBA').getchannel('A').getextrema()[0] < 255


def preprocess_texture(image, *, brightness=0.0, contrast=1.0,
                       neutral_point=0.5, invert=False, cutoff_policy=0,
                       cutoff_left=0, cutoff_right=255, preserve_alpha=False,
                       max_pixels=MAX_PIXELS, source_has_alpha=None):
    """Return L coverage or grayscale RGBA when preserving source alpha.

    Cutoff0 leaves values,1 makes outside values transparent,2 makes them opaque.
    In RGBA the cutoff changes alpha only; in L it changes the scalar instead.
    Source alpha is composited over white BEFORE tone adjustment, even when it
    is also retained in RGBA. Native float intermediates are explicitly rounded.
    Geometry/resampling is intentionally the caller's responsibility.
    """
    if not isinstance(image, Image.Image):
        raise ValueError('Expected a decoded PIL image')
    if not isinstance(max_pixels, int) or not 0 < max_pixels <= MAX_PIXELS:
        raise ValueError('Invalid texture pixel budget')
    if min(image.size) <= 0 or image.width * image.height > max_pixels:
        raise ValueError('Texture exceeds pixel budget')
    # KisTextureOptionData::read and KisTextureMaskInfo::recalculateMask do
    # not range-check these values: the pre-invert clamp and the neutral-point
    # remap keep any finite tone result in 0..1, cutoff policies other than
    # 1/2 disable the cutoff, and out-of-range cutoff bounds are just compared.
    for name, value in [('brightness',brightness),('contrast',contrast),
                        ('neutral_point',neutral_point)]:
        if isinstance(value,bool) or not isinstance(value,(int,float)) or not math.isfinite(value):
            raise ValueError('Invalid '+name)
    if type(cutoff_policy) is not int:
        raise ValueError('Invalid cutoff policy')
    if any(type(x) is not int for x in (cutoff_left,cutoff_right)):
        raise ValueError('Invalid cutoff bounds')
    if type(invert) is not bool or type(preserve_alpha) is not bool:
        raise ValueError('Expected boolean texture options')
    if preserve_alpha and source_has_alpha is None:
        source_has_alpha = pattern_has_alpha(image)
    use_alpha = preserve_alpha and source_has_alpha
    result = bytearray()
    for r,g,b,a in image.convert('RGBA').get_flattened_data():
        alpha = _float32(a / 255)
        gray = (11*r + 16*g + 5*b) // 32
        # The native 255.0 literal promotes the gray term to double.
        # Only the white term and the assigned result round to float here.
        value = _float32(gray / 255 * alpha + _float32(1-alpha))
        value = _float32(value - brightness)
        value = _float32((value - .5) * contrast + .5)
        value = min(1.0,max(0.0,value))
        if invert:
            value = _float32(1-value)
        if neutral_point == 1 or (neutral_point != 0 and value <= neutral_point):
            value = _float32(value / (2*neutral_point))
        else:
            value = _float32(.5 + (value-neutral_point) / (2-2*neutral_point))
        outside = value < cutoff_left/255 or value > cutoff_right/255
        if cutoff_policy in (1,2) and outside:
            alpha = float(cutoff_policy == 2)
            if not use_alpha:
                value = alpha
        tone = _byte(value)
        result.extend((tone,tone,tone,_byte(alpha)) if use_alpha else (tone,))
    return Image.frombytes('RGBA' if use_alpha else 'L',image.size,bytes(result))
