"""Closed Pixel Darken pressure/constant: preserve old records and reject other policies."""
import math

def pixel_darken230_scope(d):
    if not isinstance(d,dict) or d.get('version')!=230 or d.get('model')!='stamp' or d.get('paperInteraction')!=0:return False
    t=d.get('tip');b=d.get('behavior')
    if not isinstance(t,dict) or t.get('kind') not in ('round','procedural','bitmap') or any(k in t for k in ('color','material','animation','autoNoise','autoShape','alphaThreshold')) or not isinstance(b,dict):return False
    if any(k in d for k in ('mixer','wet','texture','scatter','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal')):return False
    r=b.get('rendering');dynamics=b.get('dynamics')
    if set(b)-{'version','rendering','modulations','dynamics','spacing','rotation','speedInput'} or not isinstance(r,dict) or r.get('blendMode')!='normal' or r.get('accumulation') not in ('directOver','alphaDarken') or not isinstance(dynamics,dict) or set(dynamics)!={'brightness'}:return False
    c=dynamics['brightness'];strength=c.get('strength') if isinstance(c,dict) else None
    return isinstance(c,dict) and c.get('control') in ('pressure','speed','distance','off') and type(strength) in (int,float) and math.isfinite(strength) and -1<=strength<=0 and 'combine' not in c and c.get('jitter')==0
