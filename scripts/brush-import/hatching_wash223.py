"""Closed, ordinary constant-pigment Hatching Wash contract."""
import math,re
def hatching_wash223_scope(d):
 if not isinstance(d,dict) or d.get('version')!=223 or d.get('model')!='stamp' or d.get('paperInteraction')!=0:return False
 h=d.get('hatching');tip=d.get('tip');b=d.get('behavior')
 if not isinstance(h,dict) or 'opaqueBackground'in h or not isinstance(tip,dict) or not isinstance(b,dict):return False
 if any(k in d for k in ('texture','mixer','wet','scatter','spray','sketch','bristle','curveTrace','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal')) or any(k in tip for k in ('animation','color','material','imageSampling','autoNoise','autoShape')):return False
 if any(k in b for k in ('dual','timing','wetMix','taper','grain','mirror','colorAdjustment','colorMix')) or b.get('erase')is True:return False
 r=b.get('rendering')
 return isinstance(r,dict) and r.get('mode')=='buildUp' and r.get('accumulation')=='alphaDarken' and r.get('blendMode')=='normal' and r.get('wetEdges',0)==0 and r.get('burntEdges',0)==0

def hatching_opaque_wash263_scope(d):
 if not isinstance(d,dict) or d.get('version')!=263:return False
 h=d.get('hatching')
 if not isinstance(h,dict) or h.get('opaqueBackground') is not True:return False
 if set(h)-{'version','angle','separation','thickness','origin','style','intervals','antialias','subpixel','dynamics','opaqueBackground'} or type(h.get('version')) is not int or h['version']!=1:return False
 def n(v,lo,hi):return type(v) in (int,float) and math.isfinite(v) and lo<=v<=hi
 origin=h.get('origin')
 if not n(h.get('angle'),-360,360) or not n(h.get('separation'),.1,10000) or not n(h.get('thickness'),0,1000) or not isinstance(origin,list) or len(origin)!=2 or any(not n(v,-1e9,1e9) for v in origin) or h.get('style') not in ('none','perpendicular','minusPlus','plusMinus','moire') or type(h.get('intervals')) is not int or not 2<=h['intervals']<=7 or type(h.get('antialias')) is not bool or type(h.get('subpixel')) is not bool:return False
 dynamics=h.get('dynamics',{})
 if not isinstance(dynamics,dict) or set(dynamics)-{'angle','cross','separation','thickness'} or any(not isinstance(v,list) or len(v)>4 for v in dynamics.values()):return False
 behavior=d.get('behavior')
 if not isinstance(behavior,dict) or set(behavior)-{'version','speedInput','rendering','spacing','dynamics','modulations'} or type(behavior.get('version')) is not int or behavior['version']!=2:return False
 render=behavior.get('rendering')
 if not isinstance(render,dict) or set(render)-{'mode','blendMode','accumulation','wetEdges','burntEdges','burntEdgesMode'} or render.get('burntEdgesMode')!='multiply':return False
 if any(k in behavior and not isinstance(behavior[k],dict) for k in ('dynamics','modulations')):return False
 speed=behavior.get('speedInput')
 if speed is not None and (not isinstance(speed,dict) or set(speed)!={'version','space','maximum','estimator'} or type(speed.get('version')) is not int or speed['version']!=1 or speed.get('space')!='view' or speed.get('estimator')!='grafettoEMA30ms' or not n(speed.get('maximum'),.001,1000)):return False
 spacing=behavior.get('spacing')
 if spacing is not None:
  if not isinstance(spacing,dict) or set(spacing)-{'mode','coefficient','dynamics','isotropic','axisScale','angleOffset'} or spacing.get('mode') not in ('kritaAuto','diameter') or not n(spacing.get('coefficient'),0 if spacing.get('mode')=='diameter' else .001,100):return False
  if 'isotropic' in spacing and type(spacing['isotropic']) is not bool:return False
  if 'angleOffset' in spacing and not n(spacing['angleOffset'],-math.pi,math.pi):return False
  if 'axisScale' in spacing:
   axis=spacing['axisScale']
   if not isinstance(axis,dict) or set(axis)!={'x','y'} or any(not n(axis[k],5e-324,2) for k in axis):return False
  if 'dynamics' in spacing and (not isinstance(spacing['dynamics'],list) or len(spacing['dynamics'])>4):return False
 tip=d.get('tip')
 if not isinstance(tip,dict) or set(tip)-{'kind','mask','maskBounds','profile','hardness','aspect','angle','rotation'} or tip.get('kind') not in ('round','bitmap','procedural'):return False
 if not n(tip.get('hardness'),0,1) or not n(tip.get('aspect'),1,16) or not n(tip.get('angle'),-2*math.pi,2*math.pi) or tip.get('rotation') not in ('fixed','path','travel'):return False
 if (tip['kind']=='bitmap' or 'mask' in tip) and (not isinstance(tip.get('mask'),str) or re.fullmatch(r'asset:[a-f0-9]{64}',tip['mask']) is None):return False
 if 'maskBounds' in tip:
  bounds=tip['maskBounds']
  if tip['kind']!='bitmap' or not isinstance(bounds,dict) or set(bounds)!={'x','y','width','height'} or not n(bounds['x'],0,1) or not n(bounds['y'],0,1) or not n(bounds['width'],1/2048,1) or not n(bounds['height'],1/2048,1) or bounds['x']+bounds['width']>1 or bounds['y']+bounds['height']>1:return False
 if 'profile' in tip:
  p=tip['profile']
  if not isinstance(p,dict) or set(p)!={'kind','shape','horizontalFade','verticalFade','antialias'} or p['kind']!='standard' or p['shape'] not in ('ellipse','rectangle') or not n(p['horizontalFade'],0,1) or not n(p['verticalFade'],0,1) or type(p['antialias']) is not bool:return False
 elif tip['kind']=='procedural':return False
 without_background={k:v for k,v in h.items() if k!='opaqueBackground'}
 return hatching_wash223_scope({**d,'version':223,'hatching':without_background})
