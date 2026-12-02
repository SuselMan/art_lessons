"""Portable root admission for historical circles and canvas-aware DynaDraw actions."""
import math
from color_smudge193 import NATIVE_MODES

# Dyna uses the shared colour compositor. Special blend operators are
# admitted separately by the corresponding engine scope.
DYNA_BLEND_MODES={key:mode for key,mode in NATIVE_MODES.items()
                  if mode not in {'erase','behind','parallel','grainMerge','grainExtract','negation'}}
DYNA_BLEND_MODES['soft_light']='softLightPhotoshop'
DYNA_BLENDS=frozenset(DYNA_BLEND_MODES.values())

def valid_dyna_timing(value):
    return (isinstance(value,dict) and set(value)=={'version','rate','ignoreDistanceSpacing'}
            and type(value['version']) is int and value['version']==1
            and type(value['rate']) in (int,float) and 1000/2147483647<=value['rate']<=1000
            and value['ignoreDistanceSpacing'] is True)

def dyna210_scope(v):
    obj=lambda x:isinstance(x,dict)
    def n(x,a,b):return type(x)in(int,float) and math.isfinite(x) and a<=x<=b
    def one(x):return isinstance(x,list)and len(x)>=2 and all(isinstance(p,list)and len(p)==2 and n(p[0],0,1)and type(p[1])in(int,float)and p[1]==1 for p in x)
    if not obj(v)or v.get('version') not in (210,278) or not all(obj(v.get(k))for k in ('dyna','tip','behavior')):return False
    d,t,b=v['dyna'],v['tip'],v['behavior'];r=b.get('rendering')
    # version 1 is the single circle; version 2 carries the native second circle
    # flag of Krita 3 (`Dyna/useTwoCirles`).
    if set(d)=={'version','mass','drag','diameter'} and d['version']==1:dyna=True
    elif set(d)=={'version','mass','drag','diameter','twoCircles'} and d['version']==2 and type(d['twoCircles'])is bool:dyna=True
    elif d.get('version')==3:
        dyna=(set(d)=={'version','mass','drag','diameter','action','enableLine','twoCircles','width','widthRange','fixedAngle','angle','lineCount','lineSpacing'}
              and type(d['action']) is int and 0<=d['action']<=3 and all(type(d[k]) is bool for k in ('enableLine','twoCircles','fixedAngle'))
              and n(d['width'],0,15) and n(d['widthRange'],-99,99.99) and n(d['angle'],0,360)
              and type(d['lineCount']) is int and 0<=d['lineCount']<=99 and n(d['lineSpacing'],0,99.99))
    else:dyna=False
    allowed={'version','rendering'}
    if v['version']==278:
        if b.get('erase') is True:allowed.add('erase')
        if valid_dyna_timing(b.get('timing')):allowed.add('timing')
    blend=r.get('blendMode') if obj(r) else None
    valid_blend=blend=='normal' or (v['version']==278 and not b.get('erase')
                                   and isinstance(blend,str) and blend in DYNA_BLENDS)
    return (dyna and (d['version']==3)==(v['version']==278) and n(d['mass'],0,1)and n(d['drag'],0,1)and type(d['diameter'])is int and 0<=d['diameter']<=(1000 if d['version']==3 else 32)
      and v.get('model')=='stamp'and n(v.get('paperInteraction'),0,0) and n(v.get('flow'),1,1) and n(v.get('opacity'),1,1) and all(one(v.get(k))for k in ('sizeByPressure','flowByPressure','opacityByPressure'))
      and not any(k in v for k in ('mixer','wet','texture','scatter','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'))
      and t=={'kind':'round','hardness':1,'aspect':1,'rotation':'fixed','angle':0} and b.get('version')==2 and not set(b)-allowed and valid_blend and obj(r) and r.get('accumulation') in (('directOver','alphaDarken') if v['version']==278 else ('directOver',)) and r=={'mode':'buildUp','blendMode':blend,'accumulation':r['accumulation'],'wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'})
