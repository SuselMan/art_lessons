"""Root Pixel size/opacity/flow axis tilt, retaining old descriptor semantics."""
NEW = ('kritaTiltX', 'kritaTiltY')
OLD = ('tiltX', 'tiltY')
FORBIDDEN = ('mixer','wet','texture','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal')

def controls(value, names):
    if isinstance(value,dict):
        return ([value] if value.get('control') in names else []) + [c for v in value.values() for c in controls(v,names)]
    if isinstance(value,list):return [c for v in value for c in controls(v,names)]
    return []

def scope(d):
    if not isinstance(d,dict) or d.get('version')!=215 or d.get('model')!='stamp' or any(k in d for k in FORBIDDEN):return False
    b=d.get('behavior');tip=d.get('tip')
    if not isinstance(b,dict) or not isinstance(tip,dict) or set(b)-{'version','modulations','rendering','spacing','mirror','rotation','scatter','speedInput','softness','colorAdjustment'} or any(k in tip for k in ('animation','color','material','imageSampling','autoNoise','autoShape')):return False
    if isinstance(tip.get('alphaThreshold'),dict) and 'alignment' in tip['alphaThreshold']:return False
    m=b.get('modulations',{})
    if not isinstance(m,dict) or set(m)-{'size','opacity','flow','roundness','scatter','softness','sharpness'}:return False
    allowed=[c for key in ('size','opacity','flow','roundness','scatter','softness','sharpness') for c in m.get(key,[]) if isinstance(c,dict) and c.get('control') in NEW] if all(isinstance(m.get(k,[]),list) for k in ('size','opacity','flow','roundness','scatter','softness','sharpness')) else []
    for key in ('spacing','mirror'):
        profile=b.get(key)
        if isinstance(profile,dict) and isinstance(profile.get('dynamics'),list):allowed.extend(c for c in profile['dynamics'] if isinstance(c,dict) and c.get('control') in NEW)
    rotation=b.get('rotation');composition=rotation.get('composition') if isinstance(rotation,dict) else None
    if isinstance(composition,dict) and isinstance(composition.get('scaling'),list):allowed.extend(c for c in composition['scaling'] if isinstance(c,dict) and c.get('control') in NEW)
    color=b.get('colorAdjustment')
    if isinstance(color,dict):allowed.extend(c for c in color.values() if isinstance(c,dict) and c.get('control') in NEW)
    found=controls(d,NEW)
    return bool(found) and len(found)==len(allowed) and not controls(d,OLD)

def upgrade_tilt215(d):
    old=controls(d,OLD)
    if not old:return False
    old_version=d['version']
    for c in old:c['control']='kritaTiltX' if c['control']=='tiltX' else 'kritaTiltY'
    d['version']=215
    if scope(d):return True
    d['version']=old_version
    for c in old:c['control']='tiltX' if c['control']=='kritaTiltX' else 'tiltY'
    return False

def validate_tilt215(d,depth):
    found=controls(d,NEW)
    if (found or isinstance(d,dict) and d.get('version')==215) and (depth or not scope(d)):
        raise ValueError('Invalid Krita tilt215 scope')
