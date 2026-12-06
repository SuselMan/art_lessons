"""Closed Pixel non-plain Krita ColorSource: uniform/total random, gradient, pattern."""

def pixel_color_source290_scope(d):
    if not isinstance(d,dict) or d.get('version')!=290 or d.get('model')!='stamp' or d.get('paperInteraction')!=0:return False
    t=d.get('tip');b=d.get('behavior')
    if not isinstance(t,dict) or t.get('kind') not in ('round','procedural','bitmap') or any(k in t for k in ('animation','autoNoise','autoShape','alphaThreshold')) or not isinstance(b,dict):return False
    if any(k in d for k in ('mixer','wet','texture','scatter','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal')):return False
    r=b.get('rendering');s=b.get('colorSource')
    if 'material' in t:
        material=t['material']
        if (t['kind']!='bitmap' or 'color' in t or not isinstance(material,dict)
                or material.get('kind')!='lightness' or set(material)!={'kind','gray','strength'}):return False
    if 'color' in t:
        color=t['color']
        gradient=color.get('gradient') if isinstance(color,dict) and set(color)=={'gradient'} else None
        if (t['kind']!='bitmap' or not isinstance(gradient,dict) or gradient.get('sampling')!='filteredGray-v1'
                or not isinstance(s,dict) or s.get('kind') not in ('totalRandom','pattern','lockedPattern')):return False
    # A missing canvas pattern uses the plain source, including its color options.
    patterned=isinstance(s,dict) and s.get('kind') in ('pattern','lockedPattern')
    transformable=patterned or isinstance(s,dict) and s.get('kind') in ('uniformRandom','gradient')
    if set(b)-{'version','rendering','modulations','dynamics','spacing','rotation','speedInput','colorSource','precision',*(('colorAdjustment','colorOrder') if transformable else ()),*(('colorMix',) if patterned else ())} or not isinstance(r,dict) or r.get('blendMode')!='normal' or r.get('accumulation') not in ('directOver','alphaDarken'):return False
    for key in ('dynamics','modulations'):
        m=b.get(key)
        if key in b and (not isinstance(m,dict) or any(k in m for k in ('hue','saturation','brightness') if not (transformable and key=='dynamics' and k=='brightness'))):return False
    if 'colorAdjustment' in b and not b['colorAdjustment']:return False
    if transformable and b.get('dynamics',{}).get('brightness') and b['dynamics']['brightness'].get('combine',{}).get('policy')!='native-darken-v1':return False
    if not isinstance(s,dict) or s.get('version')!=1:return False
    if s.get('kind') in ('uniformRandom','totalRandom','pattern','lockedPattern'):return set(s)=={'version','kind'}
    if s.get('kind')!='gradient' or set(s)-{'version','kind','mix'}:return False
    m=s.get('mix')
    return m is None or isinstance(m,dict) and set(m) in ({'value'}, {'value','pressure'}, {'value','dynamic'}) and isinstance(m['value'],(int,float)) and 0<=m['value']<=1
