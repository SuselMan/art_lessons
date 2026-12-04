"""Native Clone with static scalar alpha texture, no new canvas source owner."""
from clone_projection149 import uses_native_clone_erase
from texture_combinations191 import APPLICATIONS

def reset_source_fields(c):
    return (set(c)-{'localSourcePolicy'} == {'version','moveSourcePoint','resetSourcePoint'}
            and c.get('localSourcePolicy','canonical-begin-v1') == 'canonical-begin-v1')

def clone_texture218_scope(d):
    if not isinstance(d,dict) or d.get('version') not in (195,218,219,220,221) or d.get('model')!='stamp' or d.get('paperInteraction')!=0:return False
    c=d.get('clone');t=d.get('texture');b=d.get('behavior');tip=d.get('tip')
    if not all(isinstance(v,dict) for v in (c,t,b,tip)):return False
    if c.get('version')!=1 or type(c.get('moveSourcePoint')) is not bool:return False
    variant=d['version']
    if variant==195:
        timing=b.get('timing')
        if not isinstance(timing,dict) or timing.get('version')!=2 or any(k in timing for k in ('rateDynamics','hostOnly')):return False
        variant=221 if 'healing' in c else 219 if 'source' in c else 218
    elif 'timing' in b:return False
    if variant==218 and set(c)!={'version','moveSourcePoint'}:return False
    if variant==220 and (not reset_source_fields(c) or c.get('moveSourcePoint') is not True or c.get('resetSourcePoint') is not True):return False
    if variant==221 and (set(c)!=({'version','moveSourcePoint','sourcePolicy','healing'} | ({'source'} if 'source' in c else set())) or c.get('healing')!='lab-ratio-v1' or c.get('sourcePolicy')!='canonical-begin-v1' or ('source' in c and c.get('source')!='projectionCanvas')):return False
    if variant==219 and (set(c)!={'version','moveSourcePoint','source','sourcePolicy'} or c.get('source')!='projectionCanvas' or c.get('sourcePolicy')!='canonical-begin-v1'):return False
    app=t.get('application');r=b.get('rendering')
    if not isinstance(app,dict) or set(app)!={'mode','soft'} or app.get('mode') not in APPLICATIONS or type(app.get('soft')) is not bool:return False
    erase=uses_native_clone_erase(d)
    if 'material' in t or ('eraseId' in t and not erase) or any(k in d for k in ('mixer','scatter','wet','filter','deform','experiment','particle','grid','hatching','sketch','spray','bristle','curveTrace','mypaint','tangentNormal')):return False
    if tip.get('kind') not in ('round','bitmap','procedural') or isinstance(tip.get('profile'),dict) and tip['profile'].get('kind')!='standard':return False
    if any(k in tip for k in ('color','material','animation','autoNoise','autoShape','imageSampling')):return False
    if any(k in b for k in ('dual','wetMix','taper','grain')) or (b.get('erase') is True and not erase):return False
    return isinstance(r,dict) and r.get('accumulation')=='directOver' and r.get('blendMode')=='normal' and r.get('wetEdges',0)==0 and r.get('burntEdges',0)==0
