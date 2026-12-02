"""Krita KisDabCacheBase policy for ordinary deterministic Pixel tips."""
from native_timing195 import _native_bool
import re

_NON_PIXEL = ('mixer', 'spray', 'sketch', 'bristle', 'curveTrace', 'hatching', 'grid',
              'particle', 'experiment', 'deform', 'filter', 'clone', 'mypaint', 'tangentNormal', 'wet')
_UNSUPPORTED_BEHAVIOR = ('mirror', 'taper', 'dual', 'wetMix', 'grain', 'colorSource', 'edgeBleed')
_UNSUPPORTED_TIP = ('autoNoise', 'alphaThreshold', 'generatorSize', 'color', 'material', 'animation')


def supports_pixel_precision(descriptor):
    tip = descriptor.get('tip', {})
    behavior = descriptor.get('behavior', {})
    return (
        descriptor.get('version') in (27, 29, 30, 31, 32, 33, 34, 57, 59, 60, 61, 62, 63, 64, 68, 78, 79, 80, 148, 196, 199, 296, 297)
        and descriptor.get('model') == 'stamp'
        and isinstance(tip, dict)
        and (tip.get('kind') == 'bitmap' and isinstance(tip.get('imageSampling'), dict)
             or isinstance(tip.get('profile'), dict)
             and (tip.get('kind') == 'round' and tip['profile'].get('kind') == 'gaussian'
                  or tip.get('kind') == 'procedural' and tip['profile'].get('kind') in (
                      'standard', 'radialCurve', 'radialCurveSoftness', 'gaussian2D',
                      'curveRectangle', 'curveRectangleSoftness')))
        and isinstance(behavior, dict)
        and not any(key in descriptor for key in _NON_PIXEL)
        and not any(key in behavior for key in _UNSUPPORTED_BEHAVIOR)
        and not any(key in tip for key in _UNSUPPORTED_TIP)
    )


def read_pixel_precision(params):
    raw = params.get('KisPrecisionOption/precisionLevel', '5').strip()
    if not re.fullmatch(r'[+-]?[0-9]+', raw) or len(raw) > 16:
        raise ValueError('Invalid native Pixel precision level')
    level = int(raw)
    if not 1 <= level <= 5:
        raise ValueError('Native Pixel precision level outside 1..5')
    auto = _native_bool(params, 'KisPrecisionOption/AutoPrecisionEnabled')
    if not auto and level == 5:
        return None
    hints = ('PressureMirror', 'PressureScatter', 'PressureRotation', 'Texture/Pattern/Enabled')
    imprecise = any(_native_bool(params, key) for key in hints)
    return {'level': level, 'auto': auto, 'imprecisePosition': imprecise}


def valid_pixel_precision(policy):
    return (
        isinstance(policy, dict) and set(policy) == {'level', 'auto', 'imprecisePosition'}
        and type(policy['level']) is int and 1 <= policy['level'] <= 5
        and type(policy['auto']) is bool and type(policy['imprecisePosition']) is bool
    )
