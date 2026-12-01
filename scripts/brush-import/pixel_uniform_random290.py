"""Closed Pixel uniform_random color source: one deterministic random RGB per dab."""

def pixel_uniform_random290_scope(d):
    if not isinstance(d,dict) or d.get('version')!=290 or d.get('model')!='stamp' or d.get('paperInteraction')!=0:return False
    t=d.get('tip');b=d.get('behavior')
    if not isinstance(t,dict) or t.get('kind') not in ('round','procedural','bitmap') or any(k in t for k in ('color','material','animation','autoNoise','autoShape','alphaThreshold')) or not isinstance(b,dict):return False
    if any(k in d for k in ('mixer','wet','texture','scatter','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal')):return False
    r=b.get('rendering')
    if set(b)-{'version','rendering','modulations','dynamics','spacing','rotation','speedInput','colorSource'} or not isinstance(r,dict) or r.get('blendMode')!='normal' or r.get('accumulation') not in ('directOver','alphaDarken'):return False
    for key in ('dynamics','modulations'):
        m=b.get(key)
        if key in b and (not isinstance(m,dict) or any(k in m for k in ('hue','saturation','brightness'))):return False
    return b.get('colorSource')=={'version':1,'kind':'uniformRandom'}
