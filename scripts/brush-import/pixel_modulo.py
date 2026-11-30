"""Krita registry IDs for the ordinary U8 Pixel Build-up profile."""
from pixel_allanon236 import pixel_allanon236_scope

MODULO_MODES = (
    'modulo', 'modulo_continuous', 'divisive_modulo', 'divisive_modulo_continuous',
    'modulo_shift', 'modulo_shift_continuous',
)


def pixel_modulo_scope(d):
    if not isinstance(d, dict) or d.get('version') != 268:
        return False
    behavior = d.get('behavior')
    if not isinstance(behavior, dict):
        return False
    rendering = behavior.get('rendering')
    if not isinstance(rendering, dict) or rendering.get('blendMode') not in MODULO_MODES:
        return False
    return pixel_allanon236_scope({
        **d, 'version': 236,
        'behavior': {**behavior, 'rendering': {**rendering, 'blendMode': 'allanon'}},
    })
