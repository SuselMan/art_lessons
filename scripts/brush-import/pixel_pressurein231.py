"""Closed Pixel pressure-in admission; input history is replayed per gesture."""
def pressurein_modulation(control):
    if not isinstance(control, dict):
        return False
    if control.get('control') == 'pressureIn':
        return 'combine' not in control
    group = control.get('combine')
    return (control.get('control') == 'off' and isinstance(group, dict)
            and 'policy' not in group and 'absolute' not in group
            and group.get('additive') == [] and isinstance(group.get('scaling'), list)
            and sum(isinstance(leaf, dict) and leaf.get('control') == 'pressureIn'
                    for leaf in group['scaling']) == 1)


def pixel_pressurein231_scope(d):
    if not isinstance(d,dict) or d.get('version')!=231 or d.get('model')!='stamp' or d.get('paperInteraction')!=0:return False
    t=d.get('tip');b=d.get('behavior')
    if not isinstance(t,dict) or t.get('kind') not in ('round','procedural','bitmap') or any(k in t for k in ('color','material','animation','autoNoise','autoShape','alphaThreshold')) or not isinstance(b,dict):return False
    if any(k in d for k in ('mixer','wet','scatter','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal')):return False
    r=b.get('rendering');m=b.get('modulations',{});color=b.get('colorAdjustment',{})
    if set(b)-{'version','rendering','modulations','spacing','rotation','speedInput','colorAdjustment','strokeInput'} or not isinstance(r,dict) or r.get('blendMode')!='normal' or r.get('accumulation') not in ('directOver','alphaDarken') or not isinstance(m,dict) or set(m)-{'size','opacity','flow','grainDepth'}:return False
    # HSV options compose pressure-in inside their native combination.
    if not isinstance(color,dict) or not all(isinstance(c,dict) and isinstance(c.get('combine'),dict) and c['combine'].get('policy')==('native-hue-v1' if k=='hue' else 'native-hsv-strength-v1') for k,c in color.items()):return False
    if not all(isinstance(v,list) and all(isinstance(c,dict) and ('combine' not in c or pressurein_modulation(c)) for c in v) for v in m.values()):return False
    def count(v):
        if isinstance(v,dict):return int(v.get('control')=='pressureIn')+sum(count(x) for x in v.values())
        return sum(count(x) for x in v) if isinstance(v,list) else 0
    found=sum(pressurein_modulation(c) for v in m.values() for c in v)+sum(x.get('control')=='pressureIn' for c in color.values() for x in c['combine'].get('scaling',[]) if isinstance(x,dict))
    rotation = b.get('rotation')
    composition = rotation.get('composition') if isinstance(rotation, dict) else None
    if isinstance(composition, dict):
        scaling = composition.get('scaling', [])
        if isinstance(scaling, list):
            pressure_count = sum(isinstance(c, dict) and c.get('control') == 'pressureIn' for c in scaling)
            if pressure_count:
                if pressure_count != 1:
                    return False
                found += pressure_count
    if 'strokeInput' in b:
        if not isinstance(composition, dict) or not isinstance(composition.get('absolute'), dict):
            return False
        policy = b['strokeInput']
        if not isinstance(policy, dict) or policy.get('version') != 1 or policy.get('initialDirection') != 'cursorHistory':
            return False
    if 'texture'in d:
        texture=d['texture'];application=texture.get('application') if isinstance(texture,dict) else None
        if not isinstance(application,dict) or application.get('mode')not in ('multiply','subtract','darken','overlay','colorDodge','colorBurn','linearDodge','linearBurn','hardMixPhotoshop','hardMixSofterPhotoshop') or 'material'in texture or 'eraseId'in texture or not any(c.get('control')=='pressureIn' for c in m.get('grainDepth',[])):return False
    elif 'grainDepth'in m:return False
    return found>0 and found==count(b)
