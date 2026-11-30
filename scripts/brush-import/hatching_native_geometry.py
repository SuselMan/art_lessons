"""Unwired WIP: retain auto-brush construction geometry for Hatching."""
import math


def auto_geometry(diameter, ratio, spikes, legacy_scale):
    """Calculate initial KisAutoBrush integer dimensions for an unrotated tip.

    KisMaskGenerator width is diameter; height is diameter*ratio for two
    spikes and diameter otherwise. KisBrush::setWidth/Height take qint32.
    The constructor's second imageSize pass at default shape and zero
    subpixel preserves those integer dimensions. BrushVersion scale is
    applied later by KisBrush::fromXML.
    """
    if any(type(x) not in (int, float) or not math.isfinite(x)
           for x in (diameter, ratio, spikes, legacy_scale)):
        raise ValueError('Invalid native auto-brush geometry')
    if not (0 < diameter <= 10000 and 0 < ratio <= 1 and spikes == 2 and legacy_scale in (1, 2)):
        raise ValueError('Unsupported native auto-brush geometry')
    return {'version': 1, 'width': max(1, int(diameter)),
            'height': max(1, int(diameter * ratio)), 'brushScale': legacy_scale}
