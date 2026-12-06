"""Root Pixel size/opacity/flow axis tilt, retaining old descriptor semantics."""
import math
REV215 = ('kritaTiltX', 'kritaTiltY', 'kritaTiltElevation')
DEGREES = ('kritaXTiltDegrees', 'kritaYTiltDegrees', 'kritaDeclination')
NEW = REV215 + DEGREES
OLD = ('tiltX', 'tiltY', 'tiltElevation')
FORBIDDEN = ('mixer','wet','texture','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal')

from bristle_soak139 import geometry_keys

def controls(value, names):
    if isinstance(value,dict):
        return ([value] if value.get('control') in names else []) + [c for v in value.values() for c in controls(v,names)]
    if isinstance(value,list):return [c for v in value for c in controls(v,names)]
    return []

def scope(d):
    if not isinstance(d,dict) or d.get('version')!=215:return False
    b=d.get('behavior');tip=d.get('tip')
    if not isinstance(b,dict) or not isinstance(tip,dict):return False
    from deform_wide214 import deform_wide214_scope
    is_deform=deform_wide214_scope({**d,'version':214,'behavior':{**b,'spacing':{'mode':'diameter','coefficient':250,'isotropic':True}}})
    curve=d.get('curveTrace');render=b.get('rendering')
    is_curve=(d.get('model')=='stamp' and isinstance(curve,dict) and set(curve)<={'version','history','smoothing','connect','opacity','dynamics'} and curve.get('version') in (2,3) and type(curve.get('history')) is int and (1 if curve['version']==3 else 2)<=curve['history']<=300 and type(curve.get('smoothing')) is bool and type(curve.get('connect')) is bool and type(curve.get('opacity')) in (int,float) and 0<=curve['opacity']<=1 and tip.get('kind')=='round' and 'profile' not in tip and d.get('paperInteraction')==0 and isinstance(render,dict) and render.get('accumulation')=='directOver' and render.get('blendMode')=='normal' and not any(k in d for k in FORBIDDEN if k!='curveTrace') and 'scatter' not in d)
    h=d.get('hatching');num=lambda v,a,z:type(v) in (int,float) and math.isfinite(v) and a<=v<=z
    is_hatch=(d.get('model')=='stamp' and isinstance(h,dict) and set(h)<={'version','angle','separation','thickness','origin','style','intervals','antialias','subpixel','dynamics','opaqueBackground'} and h.get('version')==1 and num(h.get('angle'),-360,360) and (num(h.get('separation'),0,0) or num(h.get('separation'),.1,10000)) and num(h.get('thickness'),0,1000) and isinstance(h.get('origin'),list) and len(h['origin'])==2 and all(num(v,-1e9,1e9) for v in h['origin']) and h.get('style') in ('none','perpendicular','minusPlus','plusMinus','moire') and type(h.get('intervals')) is int and 1<=h['intervals']<=7 and type(h.get('antialias')) is bool and type(h.get('subpixel')) is bool and ('opaqueBackground' not in h or h['opaqueBackground'] is True) and d.get('paperInteraction')==0 and isinstance(render,dict) and render.get('accumulation')=='directOver' and not any(k in d for k in FORBIDDEN if k not in ('hatching','texture')) and 'scatter' not in d)
    hair=d.get('bristle')
    is_bristle=(d.get('model')=='stamp' and isinstance(hair,dict) and geometry_keys(hair)=={'version','hairs','scale','shear','random','mousePressure','threshold','connected','antialias','compositing'} and hair.get('version')==1 and isinstance(hair.get('hairs'),list) and len(hair['hairs'])<=8192 and all(isinstance(v,list) and len(v)==3 and num(v[0],-.5,.5) and num(v[1],-.5,.5) and num(v[2],0,1) for v in hair['hairs']) and num(hair.get('scale'),-10,10) and num(hair.get('shear'),-10,10) and num(hair.get('random'),-100,100) and all(type(hair.get(k)) is bool for k in ('mousePressure','threshold','connected','antialias','compositing')) and tip.get('kind')=='round' and 'profile' not in tip and d.get('paperInteraction')==0 and isinstance(render,dict) and render.get('accumulation')=='directOver' and render.get('blendMode')=='normal' and not any(k in d for k in FORBIDDEN if k!='bristle') and 'scatter' not in d)
    if not is_bristle and isinstance(hair,dict) and 'initialization' in hair:
        from bristle_soak139 import bristle_resize141_scope,bristle_source143_scope
        is_bristle=bristle_resize141_scope(d) or bristle_source143_scope(d)
    clone=d.get('clone')
    is_clone=(d.get('model')=='stamp' and isinstance(clone,dict) and set(clone)=={'version','moveSourcePoint'} and clone.get('version')==1 and type(clone.get('moveSourcePoint')) is bool and d.get('paperInteraction')==0 and isinstance(render,dict) and render.get('accumulation')=='directOver' and render.get('blendMode')=='normal' and render.get('wetEdges')==0 and render.get('burntEdges')==0 and not any(k in d for k in FORBIDDEN if k!='clone') and 'scatter' not in d)
    if not is_deform and not is_curve and not is_hatch and not is_bristle and not is_clone and (d.get('model')!='stamp' or any(k in d for k in FORBIDDEN if k!='texture')):return False
    texture=d.get('texture')
    if texture is not None and (not isinstance(texture,dict) or not isinstance(texture.get('application'),dict) or texture['application'].get('mode') not in ('multiply','subtract','darken','overlay','linearDodge','linearBurn','colorDodge','colorBurn','hardMixPhotoshop','hardMixSofterPhotoshop') or 'material' in texture):return False
    if is_hatch and texture is not None and (texture['application'].get('mode') not in ('multiply','subtract') or 'eraseId' in texture):return False
    allowed_behavior={'version','modulations','rendering','spacing','rotation','speedInput'} if is_deform or is_bristle or is_clone else {'version','modulations','rendering','speedInput'} if is_curve else {'version','modulations','rendering','spacing','mirror','speedInput'} if is_hatch else {'version','modulations','rendering','spacing','mirror','rotation','scatter','speedInput','softness','colorAdjustment'}
    if is_hatch or not (is_deform or is_curve or is_bristle or is_clone):
        allowed_behavior.add('precision')
    if set(b)-allowed_behavior or any(k in tip for k in ('animation','color','material','imageSampling','autoNoise','autoShape')):return False
    if isinstance(tip.get('alphaThreshold'),dict) and 'alignment' in tip['alphaThreshold']:return False
    m=b.get('modulations',{})
    if not isinstance(m,dict) or set(m)-({'size','opacity'} if is_deform or is_bristle or is_clone else {'size','opacity','grainDepth'} if is_hatch else {'opacity'} if is_curve else {'size','opacity','flow','roundness','scatter','softness','sharpness','grainDepth'}):return False
    if 'grainDepth' in m and texture is None:return False
    allowed=[c for key in ('size','opacity','flow','roundness','scatter','softness','sharpness','grainDepth') for c in m.get(key,[]) if isinstance(c,dict) and c.get('control') in NEW] if all(isinstance(m.get(k,[]),list) for k in ('size','opacity','flow','roundness','scatter','softness','sharpness','grainDepth')) else []
    if not (is_deform or is_curve or is_hatch or is_bristle or is_clone):
        for values in m.values():
            if isinstance(values,list):
                for entry in values:
                    combo=entry.get('combine') if isinstance(entry,dict) else None
                    if isinstance(combo,dict) and 'absolute' not in combo and isinstance(combo.get('scaling'),list):allowed.extend(c for c in combo['scaling'] if isinstance(c,dict) and c.get('control') in NEW)
    for key in (() if is_deform or is_curve or is_bristle or is_clone else ('mirror',) if is_hatch else ('spacing','mirror')):
        profile=b.get(key)
        if isinstance(profile,dict) and isinstance(profile.get('dynamics'),list):allowed.extend(c for c in profile['dynamics'] if isinstance(c,dict) and c.get('control') in NEW)
    rotation=b.get('rotation');composition=rotation.get('composition') if isinstance(rotation,dict) else None
    if isinstance(composition,dict) and isinstance(composition.get('scaling'),list):allowed.extend(c for c in composition['scaling'] if isinstance(c,dict) and c.get('control') in NEW)
    color=b.get('colorAdjustment')
    if isinstance(color,dict):allowed.extend(c for c in color.values() if isinstance(c,dict) and c.get('control') in NEW)
    if is_bristle and controls(d,('time','distance','dabProgress','strokeRandom','random')):return False
    if is_curve or is_hatch:
        dynamics=(curve if is_curve else h).get('dynamics')
        if isinstance(dynamics,dict):
            if set(dynamics)-({'width','opacity'} if is_curve else {'angle','cross','separation','thickness'}):return False
            for value in dynamics.values():
                if isinstance(value,list):allowed.extend(c for c in value if isinstance(c,dict) and c.get('control') in NEW)
                else:return False
        elif dynamics is not None:return False
        if controls(d,('time','distance','dabProgress','strokeRandom','random')):return False
    found=controls(d,NEW)
    return bool(found) and len(found)==len(allowed) and not controls(d,OLD)

def upgrade_tilt215(d):
    old=controls(d,OLD)
    if not old:return False
    old_version=d['version']
    for c in old:c['control']={'tiltX':'kritaTiltX','tiltY':'kritaTiltY','tiltElevation':'kritaTiltElevation'}[c['control']]
    d['version']=215
    if scope(d):return True
    d['version']=old_version
    for c in old:c['control']={'kritaTiltX':'tiltX','kritaTiltY':'tiltY','kritaTiltElevation':'tiltElevation'}[c['control']]
    return False

def sketch194_scope(d):
    from sketch_spray194 import scope194
    if not scope194(d):return False
    b=d['behavior'];allowed=[]
    for table in (b.get('dynamics'),b.get('modulations')):
        if isinstance(table,dict):
            for key in ('size','opacity'):
                v=table.get(key);values=v if isinstance(v,list) else [v]
                allowed.extend(c for c in values if isinstance(c,dict) and c.get('control') in NEW)
    rotation=b.get('rotation');composition=rotation.get('composition') if isinstance(rotation,dict) else None
    if isinstance(composition,dict) and isinstance(composition.get('scaling'),list):allowed.extend(c for c in composition['scaling'] if isinstance(c,dict) and c.get('control') in NEW)
    sketch=d.get('sketch');dynamics=sketch.get('dynamics') if isinstance(sketch,dict) else None
    if isinstance(dynamics,dict):
        for v in dynamics.values():
            if isinstance(v,list):allowed.extend(c for c in v if isinstance(c,dict) and c.get('control') in NEW)
    found=controls(d,NEW)
    return bool(found) and len(found)==len(allowed) and not controls(d,OLD)

def upgrade_sketch194(d):
    old=controls(d,OLD)
    if not old:return False
    for c in old:c['control']={'tiltX':'kritaTiltX','tiltY':'kritaTiltY','tiltElevation':'kritaTiltElevation'}[c['control']]
    if sketch194_scope(d):return True
    for c in old:c['control']={'kritaTiltX':'tiltX','kritaTiltY':'tiltY','kritaTiltElevation':'tiltElevation'}[c['control']]
    return False

def smudge193_scope(d):
    from color_smudge193 import scope193
    if not scope193(d):return False
    b=d['behavior'];m=d['mixer'];allowed=[]
    def add(v):
        values=v if isinstance(v,list) else [v]
        allowed.extend(c for c in values if isinstance(c,dict) and c.get('control') in NEW)
    for table in (b.get('dynamics'),b.get('modulations')):
        if isinstance(table,dict):
            for key in ('size','opacity','roundness','scatter','grainDepth'):add(table.get(key))
    for profile in (b.get('spacing'),b.get('mirror')):
        if isinstance(profile,dict):add(profile.get('dynamics'))
    rotation=b.get('rotation');composition=rotation.get('composition') if isinstance(rotation,dict) else None
    if isinstance(composition,dict):add(composition.get('scaling'))
    add(m.get('pickupDynamics'));sampling=m.get('sampling')
    if isinstance(sampling,dict):add(sampling.get('radiusDynamics'))
    foreground=m.get('foreground')
    if isinstance(foreground,dict):
        add(foreground.get('dynamics'));gradient=foreground.get('gradient')
        if isinstance(gradient,dict):add(gradient.get('dynamics'));add(gradient.get('positionDynamics'))
    thickness=m.get('paintThickness')
    if isinstance(thickness,dict):add(thickness.get('dynamics'))
    found=controls(d,NEW)
    return bool(found) and len(found)==len(allowed) and not controls(d,OLD)

def upgrade_smudge193(d):
    old=controls(d,OLD)
    if not old:return False
    for c in old:c['control']={'tiltX':'kritaTiltX','tiltY':'kritaTiltY','tiltElevation':'kritaTiltElevation'}[c['control']]
    if smudge193_scope(d):return True
    for c in old:c['control']={'kritaTiltX':'tiltX','kritaTiltY':'tiltY','kritaTiltElevation':'tiltElevation'}[c['control']]
    return False

def filter192_scope(d):
    from filter_mask192 import scope192
    if not scope192(d):return False
    b=d['behavior'];allowed=[]
    def add(v):
        values=v if isinstance(v,list) else [v]
        allowed.extend(c for c in values if isinstance(c,dict) and c.get('control') in NEW)
    for table in (b.get('dynamics'),b.get('modulations')):
        if isinstance(table,dict):
            for key in ('size','grainDepth'):add(table.get(key))
    mirror=b.get('mirror')
    if isinstance(mirror,dict):add(mirror.get('dynamics'))
    rotation=b.get('rotation');composition=rotation.get('composition') if isinstance(rotation,dict) else None
    if isinstance(composition,dict):add(composition.get('scaling'))
    found=controls(d,NEW)
    return bool(found) and len(found)==len(allowed) and not controls(d,OLD)

def upgrade_filter192(d):
    old=controls(d,OLD)
    if not old:return False
    for c in old:c['control']={'tiltX':'kritaTiltX','tiltY':'kritaTiltY','tiltElevation':'kritaTiltElevation'}[c['control']]
    if filter192_scope(d):return True
    for c in old:c['control']={'kritaTiltX':'tiltX','kritaTiltY':'tiltY','kritaTiltElevation':'tiltElevation'}[c['control']]
    return False

def clone_versioned_scope(d):
    if not isinstance(d,dict) or d.get('version') not in (149,152,200,213,218,219,220,221) or not isinstance(d.get('clone'),dict) or not isinstance(d.get('behavior'),dict):return False
    c=d['clone'];b=d['behavior'];r=b.get('rendering')
    textured=d['version'] in (218,219,220,221)
    if d.get('model')!='stamp' or d.get('paperInteraction')!=0 or not isinstance(r,dict) or r.get('accumulation')!='directOver' or r.get('blendMode')!='normal' or r.get('wetEdges')!=0 or r.get('burntEdges')!=0 or any(k in d for k in FORBIDDEN if k!='clone' and not (textured and k=='texture')) or 'scatter' in d or any(k in b for k in ('dual','timing','wetMix','taper')):return False
    if textured:
        from clone_texture218 import clone_texture218_scope
        if not clone_texture218_scope(d):return False
    elif d['version']==152:
        from clone_healing152 import clone_healing152_scope
        if not clone_healing152_scope(d):return False
    elif d['version']==149:
        from clone_projection149 import validate_clone_projection149
        if c.get('source')!='projectionCanvas' or c.get('sourcePolicy')!='canonical-begin-v1':return False
        try:validate_clone_projection149(d)
        except ValueError:return False
    elif d['version']==213:
        from clone_texture218 import reset_source_fields
        if not reset_source_fields(c) or c.get('version')!=1 or c.get('moveSourcePoint') is not True or c.get('resetSourcePoint') is not True:return False
    elif set(c)!={'version','moveSourcePoint'} or c.get('version')!=1 or type(c.get('moveSourcePoint')) is not bool:return False
    allowed=[]
    def add(v):
        values=v if isinstance(v,list) else [v]
        allowed.extend(x for x in values if isinstance(x,dict) and x.get('control') in NEW)
    for table in (b.get('dynamics'),b.get('modulations')):
        if isinstance(table,dict):
            for key in ('size','opacity','grainDepth') if textured else ('size','opacity'):add(table.get(key))
    rotation=b.get('rotation');composition=rotation.get('composition') if isinstance(rotation,dict) else None
    if isinstance(composition,dict):add(composition.get('scaling'))
    found=controls(d,NEW)
    return bool(found) and len(found)==len(allowed) and not controls(d,OLD)

def upgrade_clone_versioned(d):
    old=controls(d,OLD)
    if not old:return False
    for c in old:c['control']={'tiltX':'kritaTiltX','tiltY':'kritaTiltY','tiltElevation':'kritaTiltElevation'}[c['control']]
    if clone_versioned_scope(d):return True
    for c in old:c['control']={'kritaTiltX':'tiltX','kritaTiltY':'tiltY','kritaTiltElevation':'tiltElevation'}[c['control']]
    return False

def tangent_versioned_scope(d):
    if not isinstance(d,dict) or d.get('version') not in (56,136,206,207,209) or d.get('model')!='stamp' or d.get('paperInteraction')!=0 or not isinstance(d.get('tangentNormal'),dict) or not isinstance(d.get('behavior'),dict) or not isinstance(d.get('tip'),dict):return False
    b=d['behavior'];t=d['tip'];normal=d['tangentNormal'];render=b.get('rendering')
    if any(k in d for k in FORBIDDEN if k not in ('tangentNormal','texture')) or any(k in t for k in ('color','material')) or any(k in b for k in ('dual','wetMix','colorAdjustment')) or not isinstance(render,dict):return False
    if d['version']!=56:
        from tangent_wash136 import tangent_wash136_scope
        if not tangent_wash136_scope(d):return False
    elif render.get('accumulation')!='directOver':return False
    if normal.get('version')!=1 or normal.get('direction') not in ('tilt','direction','mix'):return False
    allowed=[]
    def add(v):
        values=v if isinstance(v,list) else [v]
        allowed.extend(x for x in values if isinstance(x,dict) and x.get('control') in NEW)
    for table in (b.get('dynamics'),b.get('modulations')):
        if isinstance(table,dict):
            for key in ('size','opacity'):add(table.get(key))
    rotation=b.get('rotation');composition=rotation.get('composition') if isinstance(rotation,dict) else None
    if isinstance(composition,dict):add(composition.get('scaling'))
    found=controls(d,NEW)
    return bool(found) and len(found)==len(allowed) and not controls(d,OLD)

def upgrade_tangent_versioned(d):
    old=controls(d,OLD)
    if not old:return False
    for c in old:c['control']={'tiltX':'kritaTiltX','tiltY':'kritaTiltY','tiltElevation':'kritaTiltElevation'}[c['control']]
    if tangent_versioned_scope(d):return True
    for c in old:c['control']={'kritaTiltX':'tiltX','kritaTiltY':'tiltY','kritaTiltElevation':'tiltElevation'}[c['control']]
    return False

def stationary_rate_scope(d):
    from stationary195 import role195
    try:family=role195(d)
    except ValueError:return False
    if family not in ('pixel','smudge','sketch','spray','particle','deform','tangentNormal'):return False
    timing=d['behavior'].get('timing');rate=timing.get('rateDynamics') if isinstance(timing,dict) else None
    if not isinstance(rate,list):return False
    found=controls(d,NEW)
    return bool(found) and len(found)==len(controls(rate,NEW))

def upgrade_stationary_rate(d):
    rate=d.get('behavior',{}).get('timing',{}).get('rateDynamics',[])
    old=controls(rate,OLD)
    for c in old:c['control']={'tiltX':'kritaTiltX','tiltY':'kritaTiltY','tiltElevation':'kritaTiltElevation'}[c['control']]
    if old and stationary_rate_scope(d):return True
    for c in old:c['control']={'kritaTiltX':'tiltX','kritaTiltY':'tiltY','kritaTiltElevation':'tiltElevation'}[c['control']]
    return False

def finalize_native_tilt(d):
    """Update each executable KPP component after its engine-specific lowering."""
    from brush_contract import finalize_identity
    mapping = dict(zip(OLD, DEGREES)) | dict(zip(REV215, DEGREES))
    child = d.get('behavior', {}).get('dual', {}).get('brush')
    changed = isinstance(child, dict) and finalize_native_tilt(child)
    stack = [d]
    while stack:
        entry = stack.pop()
        if isinstance(entry, dict):
            control = entry.get('control')
            if isinstance(control, str) and control in mapping:
                entry['control'] = mapping[control]
                changed = True
            stack.extend(value for key, value in entry.items()
                         if key not in ('dual', 'curve', 'hairs') and isinstance(value, (dict, list)))
        elif isinstance(entry, list):
            stack.extend(value for value in entry if isinstance(value, (dict, list)))
    if changed:
        # The previous identity includes the component source and any adapter revision.
        finalize_identity(d, d['id'].encode(), identity_revision='native-degree-tilt-v1')
    return changed


def validate_tilt215(d,depth):
    found=controls(d,REV215)
    if (found or isinstance(d,dict) and d.get('version')==215) and (depth or not (scope(d) or sketch194_scope(d) or smudge193_scope(d) or filter192_scope(d) or clone_versioned_scope(d) or tangent_versioned_scope(d) or stationary_rate_scope(d))):
        raise ValueError('Invalid Krita tilt215 scope')
