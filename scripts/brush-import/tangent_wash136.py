"""Native ordinary-mask Tangent Wash; no new source, shader or owner."""
import math
from portable_dynamics import validate_portable_dynamics

def tangent_wash136_scope(d):
    obj=lambda v:isinstance(v,dict)
    num=lambda v,a,z:type(v)in(int,float)and math.isfinite(v)and a<=v<=z
    def one(v):return isinstance(v,list)and len(v)>=2 and all(isinstance(p,list)and len(p)==2 and num(p[0],0,1)and type(p[1])in(int,float)and p[1]==1 for p in v)
    if not obj(d):return False
    t=d.get('tip');b=d.get('behavior');v=d.get('tangentNormal')
    if not all(obj(x)for x in(t,b,v)):return False
    if d.get('version')==273 or v.get('version')==274:
        timed=d.get('version')==195 and v.get('version')==274
        if not (timed or d.get('version')==273 and v.get('version')==1):return False
        if v.get('alphaDarken') not in ('creamy','hard') or not num(d.get('flow'),0,1):return False
        curve=d.get('flowByPressure')
        try:
            validate_portable_dynamics([{'control':'pressure','minimum':0,'jitter':0,'curve':curve}])
        except ValueError:
            return False
        textured='texture' in d
        if textured:
            from krita_tangent_normal import is_tangent_scalar_texture
            if not is_tangent_scalar_texture(d['texture']):return False
        tip=dict(t)
        if 'material' in tip or 'color' in tip:
            material=tip.pop('material',None)
            color=tip.pop('color',None)
            signal_ok=(obj(material) and material.get('kind')=='lightness' and material.get('strength')==1
                       if 'color' not in t else 'material' not in t and obj(color)
                       and (isinstance(color.get('planes'),list) or obj(color.get('gradient'))
                            and color['gradient'].get('sampling')=='filteredGray-v1')
                       and 'adjustmentPolicy' not in color)
            animation=tip.pop('animation',None)
            if (timed or textured or any(k in tip for k in ('alphaThreshold','imageSampling'))
                    or not signal_ok
                    or animation is not None and (not obj(animation)
                        or animation.get('mode') not in ('incremental','random','pressure','velocity','angular','xtilt','ytilt','dimensions'))):
                return False
            tip['imageSampling']={'kind':'integer-pyramid','signal':'inverse-gray'}
        projected=dict(b)
        if 'erase' in projected and projected.pop('erase') is not True:return False
        for key in ('modulations','dynamics'):
            if key in b:
                if not obj(b[key]):return False
                projected[key]={k:x for k,x in b[key].items() if k not in ('flow','sharpness') and not(textured and k=='grainDepth')}
        if timed:projected.pop('timing',None)
        options={k:x for k,x in v.items() if k not in ('alphaDarken','sharpnessChecked')}
        options['version']=1
        if (timed or 'sharpnessChecked' in v) and type(v.get('sharpnessChecked')) is not bool:return False
        threshold=tip.pop('alphaThreshold',None)
        if 'alphaThreshold' in t and (v.get('sharpnessChecked') is not True or not obj(threshold)
                or set(threshold)-{'value','softness'}
                or not num(threshold.get('value'),0,1) or not num(threshold.get('softness'),0,1)):return False
        geometry=207 if t.get('kind')=='bitmap' else 206 if t.get('aspect')!=1 else 136
        if options.get('direction')=='rotation':options['direction']='tilt'
        geometry_descriptor={**d,'tip':tip,'version':geometry,'behavior':projected,'tangentNormal':options,'flow':1,'flowByPressure':[[0,1],[1,1]]}
        geometry_descriptor.pop('texture',None)
        return tangent_wash136_scope(geometry_descriptor)
    g=t.get('profile');r=b.get('rendering')
    bitmap=d.get('version')==207;point=d.get('version')==209
    mask_ok=(bitmap and not set(t)-{'kind','aspect','hardness','rotation','angle','mask','maskBounds','imageSampling'} and t.get('kind')=='bitmap' and isinstance(t.get('mask'),str) and isinstance(t.get('maskBounds'),dict) and isinstance(t.get('imageSampling'),dict) and t['imageSampling'].get('kind')=='integer-pyramid' and t['imageSampling'].get('signal') in ('inverse-gray','inverse-gray-qt')) or (not bitmap and not set(t)-({'kind','aspect','hardness','rotation','angle','profile','alphaThreshold'} if point else {'kind','aspect','hardness','rotation','angle','profile'}) and (not point or t.get('alphaThreshold')=={'value':1,'softness':0} and v.get('sharpnessChecked')is True) and t.get('kind')=='procedural' and obj(g) and not set(g)-{'kind','shape','horizontalFade','verticalFade','antialias'} and g.get('kind')=='standard' and g.get('shape')=='ellipse' and num(g.get('horizontalFade'),0,1) and num(g.get('verticalFade'),0,1) and type(g.get('antialias'))is bool)
    return(type(d.get('version'))is int and d['version']>=136 and d.get('model')=='stamp'and num(d.get('paperInteraction'),0,0)and num(d.get('flow'),1,1)and one(d.get('flowByPressure'))
      and (not point or one(d.get('sizeByPressure'))) and set(v)==({'version','direction','channels','elevationSensitivity','mix','sharpnessChecked'} if point else {'version','direction','channels','elevationSensitivity','mix'})and type(v.get('version'))is int and v['version']==1 and v.get('direction')in(('rotation',)if d.get('version')==217 else ('tilt','direction','mix'))and isinstance(v.get('channels'),list)and len(v['channels'])==3 and all(type(c)is int and 0<=c<=5 for c in v['channels'])and num(v.get('elevationSensitivity'),0,1)and num(v.get('mix'),0,1)
      and not any(k in d for k in('mypaint','clone','filter','deform','experiment','particle','grid','hatching','sketch','spray','bristle','curveTrace','mixer','wet','texture','scatter'))
      and mask_ok and num(t.get('aspect'),1,100 if d.get('version')==206 else 16 if d.get('version')==207 else 1)and num(t.get('hardness'),0,1)and t.get('rotation')=='fixed'and type(t.get('angle'))in(int,float)and math.isfinite(t['angle'])
      and b.get('version')==2 and not set(b)-{'version','speedInput','rendering','spacing','rotation','modulations','dynamics','strokeInput','precision'}
      and all(k not in b or obj(b[k])and not set(b[k])-{'size','opacity','angle'}for k in('modulations','dynamics'))and('strokeInput'not in b or obj(b['strokeInput'])and'fanCorners'not in b['strokeInput'])
      and obj(r)and r.get('mode')=='buildUp'and r.get('blendMode')=='normal'and r.get('accumulation')=='alphaDarken'and num(r.get('wetEdges',0),0,0)and num(r.get('burntEdges',0),0,0)and not r.get('gammaCorrect')and not r.get('luminance'))

def validate_tangent_wash136(d,parent=None):
    if isinstance(d,dict)and'tangentNormal'in d:
        b=d.get('behavior');r=b.get('rendering')if isinstance(b,dict)else None
        if isinstance(r,dict)and r.get('accumulation')=='alphaDarken'and(parent is not None or not tangent_wash136_scope(d)):raise ValueError('Tangent Wash136 requires closed root static standard mask')
