"""Lower Particle Wash and its independent Pixel masking child."""
import math,copy
from collections import ChainMap

from brush_contract import compatibility, finalize_identity
from independent_mask190 import MODES, component190
from native_sketch_spray194 import lower_masking_child194
from particle_wash134 import particle_wash134_scope, particle_wide_scope

def child212_scope(child):
    if not isinstance(child,dict)or not isinstance(child.get('behavior'),dict):return False
    b=child['behavior'];t=b.get('taper')
    if t is not None:
        if not isinstance(t,dict)or set(t)!={'start','end','size','opacity','pressure'}or type(t['pressure'])is not bool:return False
        if any(type(t[k])not in(int,float)or not math.isfinite(t[k])or not 0<=t[k]<=1 for k in ('start','end','size','opacity')):return False
        if isinstance(b.get('rendering'),dict)and 'accumulation'in b['rendering']:return False
    reduced={**child,'behavior':{k:v for k,v in child['behavior'].items() if k!='taper'}}
    return component190(reduced)


def particle_mask212_scope(d):
    """Candidate closed authority; ordinary full portable validation remains required."""
    if not isinstance(d,dict) or type(d.get('version')) is not int or d['version']!=212:
        return False
    behavior=d.get('behavior')
    if not isinstance(behavior,dict):return False
    dual=behavior.get('dual')
    if not isinstance(dual,dict) or set(dual)!={'brush','blendMode','sampling','sizePolicy'}:
        return False
    child=dual['brush'];tip=child.get('tip',{}) if isinstance(child,dict) else {}
    if isinstance(tip,dict) and isinstance(tip.get('color'),dict) and 'gradient' in tip['color']:return False
    size=dual['sizePolicy']
    if (dual['sampling']!='independent' or dual['blendMode'] not in MODES.values()
        or not child212_scope(dual['brush']) or not isinstance(size,dict)
        or set(size)!={'kind','diameter'} or size['kind']!='resource'
        or type(size['diameter']) not in (int,float) or not math.isfinite(size['diameter'])
        or not .01<=size['diameter']<=10000):return False
    # Do not relax the proven request/Wash grammar of the root.
    root=copy.deepcopy(d)
    root['version']=293 if behavior.get('erase') is True else 134
    del root['behavior']['dual']
    if 'timing' in behavior:
        timing = root['behavior'].pop('timing')
        if not isinstance(timing, dict) or timing.get('version') != 2 or 'hostOnly' in timing:
            return False
    particle = root.get('particle')
    if isinstance(particle, dict):
        signed = any(type(particle.get(k)) in (int, float) and particle[k] < 0
                     for k in ('gravity', 'scaleX', 'scaleY'))
        if particle_wide_scope({**root, 'version': 272 if signed else 271}):
            return root['behavior']['rendering']['accumulation'] == 'alphaDarken'
    return particle_wash134_scope(root)


def lower_particle_mask212(data, root, params, name, catalog, external):
    from krita_import import enabled
    from krita_particle import particle_preset
    from native_timing195 import clock_enabled, _native_bool

    if root.get('paintopid') != 'particlebrush' or params.get('PaintOpAction', '2') != '2':
        raise ValueError('Particle mask212 requires native Wash')
    if not enabled(params.get('MaskingBrush/Enabled')):
        raise ValueError('Particle mask212 requires an enabled mask')
    if any(clock_enabled(params,k) for k in ('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')):
        raise ValueError('Particle mask212 requires the native host clock')
    # A copy is used only to reuse the validated Particle root without its
    # temporary fail-closed mask guard; original bytes own final identity.
    plain = {**params, 'MaskingBrush/Enabled':'false'}
    parent_result = particle_preset(data, root, plain, name, catalog, external)
    parent = parent_result['descriptor']
    if not (particle_wash134_scope(parent) or particle_wide_scope(parent)):
        raise ValueError('Invalid Particle mask212 root')
    resources = ChainMap({}, external)
    child, child_result, warning = lower_masking_child194(root, params, name, catalog, resources)
    if not component190(child):
        raise ValueError('Invalid Particle mask212 child')
    mode = MODES.get(params.get('MaskingBrush/MaskingCompositeOp','multiply'))
    if mode is None:
        raise ValueError('Unknown Particle masking composite')
    if _native_bool({'value':params.get('MaskingBrush/UseMasterSize','true')},'value'):
        # KisNoSizePaintOpSettings::paintOpSize() is 1.0 for Particle.
        from native_mask190 import native_master_coefficient
        size=native_master_coefficient(root)
        if not .01 <= size <= 8:
            raise ValueError('Particle masking master diameter outside .01..8')
    else:
        size = child_result.get('sourceDefaults',{}).get('sizePx')
        if type(size) not in (int,float) or not math.isfinite(size) or not .01 <= size <= 10000:
            raise ValueError('Missing Particle masking resource diameter')
    dual = {'brush':child,'blendMode':mode,'sampling':'independent',
            'sizePolicy':{'kind':'resource','diameter':size}}
    parent['version']=212
    parent['behavior']['dual']=dual
    if not particle_mask212_scope(parent):raise ValueError('Particle mask212 whole role rejected')
    finalize_identity(child,data+b'\0MaskingBrush/Preset/')
    finalize_identity(parent,data)
    parent_result['compatibility'].extend({**note,'feature':'masking.'+note['feature']} for note in child_result['compatibility'])
    if warning:parent_result['compatibility'].append(compatibility('masking.nativeText212',warning))
    return parent_result
