"""Sharpness outline alignment for root Pixel bitmap (static or equal random GIH) and procedural tips."""
import math
def pixel_alignment211_scope(v):
    obj=lambda x:isinstance(x,dict)
    def n(x,a,b):return type(x)in(int,float)and math.isfinite(x)and a<=x<=b
    if not obj(v)or v.get('version')!=211 or v.get('model')!='stamp'or not n(v.get('paperInteraction'),0,0) or not obj(v.get('tip'))or not obj(v.get('behavior')):return False
    b=v['behavior'];r=b.get('rendering')
    if not obj(r):return False
    dyn=b.get('dynamics');mods=b.get('modulations')
    return (pixel_alignment_tip(v['tip'])
      and not any(k in v for k in ('mixer','wet','scatter','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','dyna','deform','filter','clone','mypaint','tangentNormal'))
      and b.get('version')==2 and not set(b)-{'version','speedInput','rendering','spacing','dynamics','modulations','mirror','precision'}and (dyn is None or obj(dyn)and not set(dyn)-{'angle','sharpness'})
      and (mods is None or obj(mods)and not set(mods)-{'sharpness'})
      and r.get('mode')=='buildUp'and r.get('blendMode')=='normal'and r.get('accumulation')in('alphaDarken','directOver')and r.get('wetEdges',0)==0 and r.get('burntEdges',0)==0)


def pixel_alignment_tip(t):
    def n(x,a,b):return type(x)in(int,float)and math.isfinite(x)and a<=x<=b
    q=t.get('alphaThreshold');anim=t.get('animation')
    if t.get('rotation')!='fixed' or not isinstance(q,dict) or not isinstance(q.get('alignment'),dict):return False
    a=q['alignment']
    bitmap=t.get('kind')=='bitmap' and t.get('aspect')==1 and 'profile'not in t and (anim is None or isinstance(anim,dict) and anim.get('mode')=='random' and isinstance(anim.get('frames'),list) and len(anim['frames'])>=2 and 'geometry'not in anim)
    procedural=t.get('kind')=='procedural' and n(t.get('aspect'),1,20) and anim is None and a=={'width':1,'height':1}
    return ((bitmap or procedural) and set(q)=={'value','softness','alignment'} and n(q['value'],0,1) and n(q['softness'],0,1)
        and set(a)=={'width','height'} and n(a['width'],1/2048,1) and n(a['height'],1/2048,1) and max(a['width'],a['height'])==1
        and not any(k in t for k in ('color','material','imageSampling','autoNoise','autoShape')))
