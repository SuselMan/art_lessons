"""Krita KisDabCacheBase policy for deterministic stamp tips."""
from native_timing195 import _native_bool
import re

PRECISION_KEYS = ('KisPrecisionOption/precisionLevel', 'KisPrecisionOption/AutoPrecisionEnabled',
                  'PressureMirror', 'PressureScatter', 'PressureRotation', 'Texture/Pattern/Enabled',
                  'PaintOpSettings/isAirbrushing')

PRECISION_ENGINES = ('paintbrush', 'tangentnormal', 'duplicate', 'filter', 'hatchingbrush', 'colorsmudge')

_NON_STAMP = ('mixer', 'spray', 'sketch', 'bristle', 'curveTrace', 'hatching', 'grid',
              'particle', 'experiment', 'dyna', 'deform', 'filter', 'mypaint', 'wet')
_UNSUPPORTED_BEHAVIOR = ('taper', 'wetMix', 'grain', 'edgeBleed')
_UNSUPPORTED_TIP = ('autoNoise', 'generatorSize')


def supports_pixel_precision(descriptor, policy):
    tip = descriptor.get('tip', {})
    behavior = descriptor.get('behavior', {})
    bitmap_size = policy.get('bitmapSize') if isinstance(policy, dict) else None
    animation = tip.get('animation') if isinstance(tip, dict) else None
    variable_frame = isinstance(animation, dict) and 'geometry' in animation
    has_native_geometry = isinstance(tip, dict) and ('imageSampling' in tip or 'sourceGeometry' in tip or variable_frame)
    tangent = descriptor.get('tangentNormal')
    clone = descriptor.get('clone')
    filter_op = descriptor.get('filter')
    hatching = descriptor.get('hatching')
    version = descriptor.get('version')
    rotation = behavior.get('rotation') if isinstance(behavior, dict) else None
    dual = behavior.get('dual') if isinstance(behavior, dict) else None
    independent_root = (
        isinstance(dual, dict) and dual.get('sampling') == 'independent'
        and (all(op is None for op in (tangent, clone, filter_op, hatching)) and version in (190, 191, 195, 260)
             or isinstance(hatching, dict) and version == 265)
    )
    smudge = filter_op is None and descriptor.get('model') == 'mixer'
    if smudge:
        from color_smudge193 import scope193
        accepted_version = scope193(descriptor, clock195=version == 195)
    elif tangent is not None:
        tangent_versions = ((56, 91, 92, 124, 148, 216, 273) if isinstance(tip, dict) and 'material' in tip
                            else (56, 136, 148, 195, 206, 207, 209, 216, 217, 273, 295))
        accepted_version = isinstance(tangent, dict) and version in tangent_versions
    elif clone is not None:
        accepted_version = (isinstance(clone, dict) and isinstance(descriptor.get('cloneSourceOrigin'), dict) and not variable_frame
                            and version in (54, 149, 152, 195, 200, 213, 218, 219, 220, 221, 294))
    elif filter_op is not None:
        accepted_version = isinstance(filter_op, dict) and version in (52, 95, 99, 117, 147, 153, 159, 169, 179, 186, 192, 195)
    elif hatching is not None:
        accepted_version = isinstance(hatching, dict) and version in (47, 67, 94, 195, 215, 222, 223, 224, 263, 265, 267, 275)
    else:
        accepted_version = version in (27, 28, 29, 30, 31, 32, 33, 34, 57, 59, 60, 61, 62, 63, 64, 68, 71, 74, 75, 77, 78, 79, 80, 84, 86, 90, 91, 92, 98, 100, 105, 108, 110, 111, 112, 113, 115, 118, 119, 121, 123, 124, 125, 126, 138, 148, 150, 188, 190, 191, 195, 196, 197, 198, 199, 201, 202, 211, 215, 234, 236, 237, 238, 239, 240, 241, 242, 243, 245, 246, 247, 248, 249, 250, 251, 252, 253, 254, 260, 262, 268, 282, 290, 296, 297)
    return (
        accepted_version
        and descriptor.get('model') == ('mixer' if filter_op is not None or smudge else 'stamp')
        and isinstance(tip, dict)
        and (tip.get('kind') == 'bitmap' and (has_native_geometry != (bitmap_size is not None))
             or bitmap_size is None and filter_op is not None and tip.get('kind') == 'round' and 'profile' not in tip
             or bitmap_size is None and isinstance(tip.get('profile'), dict)
             and (tip.get('kind') == 'round' and tip['profile'].get('kind') == 'gaussian'
                  or tip.get('kind') == 'procedural' and tip['profile'].get('kind') in (
                      'standard', 'radialCurve', 'radialCurveSoftness', 'gaussian2D',
                      'curveRectangle', 'curveRectangleSoftness')))
        and isinstance(behavior, dict)
        and not any(key in descriptor for key in _NON_STAMP if not (filter_op is not None and key in ('filter', 'mixer') or hatching is not None and key == 'hatching' or smudge and key == 'mixer'))
        and ('dual' not in behavior or independent_root)
        and not any(key in behavior for key in _UNSUPPORTED_BEHAVIOR)
        and not any(key in tip for key in _UNSUPPORTED_TIP)
        and ('mirror' not in behavior or
             rotation is None or isinstance(rotation, dict) and not any(rotation.get(axis) for axis in ('flipX', 'flipY')))
    )


def owns_pixel_precision_child(parent, child):
    if not isinstance(parent, dict) or parent.get('version') not in (190, 191, 195, 260, 265):
        return False
    hatching_mask = parent.get('version') == 265 and isinstance(parent.get('hatching'), dict)
    if parent.get('model') != 'stamp' or any(
        key in parent for key in (*_NON_STAMP, 'clone', 'tangentNormal')
        if not (hatching_mask and key == 'hatching')
    ):
        return False
    behavior = parent.get('behavior')
    dual = behavior.get('dual') if isinstance(behavior, dict) else None
    return (isinstance(dual, dict) and dual.get('sampling') == 'independent'
            and dual.get('brush') is child and child.get('version') in (190, 191, 260))


def read_pixel_precision(params, engine='paintbrush'):
    raw = params.get('KisPrecisionOption/precisionLevel', '5').strip()
    if not re.fullmatch(r'[+-]?[0-9]+', raw) or len(raw) > 16:
        raise ValueError('Invalid native Pixel precision level')
    level = int(raw)
    if not 1 <= level <= 5:
        raise ValueError('Native Pixel precision level outside 1..5')
    auto = _native_bool(params, 'KisPrecisionOption/AutoPrecisionEnabled')
    if not auto and PRECISION_KEYS[0] not in params:
        return None
    hints = PRECISION_KEYS[2:] if engine == 'paintbrush' else ('PressureMirror', 'Texture/Pattern/Enabled')
    imprecise = any(_native_bool(params, key) for key in hints)
    return {'level': level, 'auto': auto, 'imprecisePosition': imprecise}


def valid_pixel_precision(policy):
    return (
        isinstance(policy, dict) and set(policy) - {'bitmapSize'} == {'level', 'auto', 'imprecisePosition'}
        and type(policy['level']) is int and 1 <= policy['level'] <= 5
        and type(policy['auto']) is bool and type(policy['imprecisePosition']) is bool
        and ('bitmapSize' not in policy or valid_bitmap_size(policy['bitmapSize']))
    )


def valid_bitmap_size(value):
    return (isinstance(value, dict) and set(value) == {'width', 'height'}
            and all(type(side) is int and 1 <= side <= 10000 for side in value.values()))
