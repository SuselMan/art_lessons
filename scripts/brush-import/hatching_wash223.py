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
 tip=d.get('tip')
 if not isinstance(tip,dict) or set(tip)-{'kind','mask','maskBounds','profile','hardness','aspect','angle','rotation'} or tip.get('kind') not in ('round','bitmap','procedural'):return False
 def n(v,lo,hi):return type(v) in (int,float) and math.isfinite(v) and lo<=v<=hi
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
