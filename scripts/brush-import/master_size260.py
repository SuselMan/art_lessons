"""Inactive constructor for the bounded root Pixel master-size prototype.

No importer calls this until public validation, replay and runtime admission
have been independently verified. The captured 3000 is an explicit default
Krita configuration assumption, not a value read from the source KPP.
"""
import copy
import math

from brush_contract import finalize_identity
from independent_mask190 import independent_mask190_scope


def build_master260_candidate(parent, child, blend_mode, coefficient, source):
    if type(coefficient) not in (int,float) or not math.isfinite(coefficient) or not .000001<=coefficient<=100000:
        raise ValueError('Master size260 coefficient outside prototype range')
    result=copy.deepcopy(parent)
    secondary=copy.deepcopy(child)
    result['version']=secondary['version']=260
    result['behavior']['dual']={'brush':secondary,'blendMode':blend_mode,'sampling':'independent',
        'sizePolicy':{'kind':'master260','coefficient':coefficient,'maxDiameter':3000}}
    if not independent_mask190_scope(result):raise ValueError('Unsupported master size260 prototype scope')
    finalize_identity(secondary,source+b'\0MaskingBrush/Preset/')
    finalize_identity(result,source)
    return result
