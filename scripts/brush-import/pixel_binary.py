"""Krita registry IDs for the ordinary U8 Pixel Build-up profile."""
from pixel_allanon236 import pixel_allanon236_scope

BINARY_MODES = (
    'xor', 'or', 'and', 'nand', 'nor', 'xnor',
    'implication', 'not_implication', 'converse', 'not_converse',
)


def pixel_binary_scope(d):
    if not isinstance(d, dict) or d.get('version') != 282:
        return False
    behavior = d.get('behavior')
    if not isinstance(behavior, dict):
        return False
    rendering = behavior.get('rendering')
    if not isinstance(rendering, dict) or rendering.get('blendMode') not in BINARY_MODES:
        return False
    return pixel_allanon236_scope({
        **d, 'version': 236,
        'behavior': {**behavior, 'rendering': {**rendering, 'blendMode': 'allanon'}},
    })
