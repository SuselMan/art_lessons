"""Root adapted paintops read pen twist, tangential pressure and PressureIn
from the same KisPaintInformation as Pixel (#872); recorded inputs carry them."""
ADAPTER_KEYS=('clone','tangentNormal','bristle','curveTrace','hatching','deform','filter','sketch','spray')
def adapter_sensor872_scope(d):
    b=d.get('behavior') if isinstance(d,dict) else None
    return isinstance(b,dict) and 'dual' not in b and any(k in d for k in ADAPTER_KEYS)
