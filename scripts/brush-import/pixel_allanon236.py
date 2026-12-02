"""Restricted ordinary Pixel Allanon root profile."""
import math
def pixel_allanon236_scope(d, *, allow_wash=False):
 if not isinstance(d,dict) or d.get('version')!=236 or d.get('model')!='stamp' or type(d.get('paperInteraction')) not in (int,float) or d.get('paperInteraction')!=0:return False
 t=d.get('tip');b=d.get('behavior')
 if not isinstance(t,dict) or not isinstance(b,dict):return False
 p=t.get('profile');r=b.get('rendering')
 def num(v,lo,hi):return type(v) in (int,float) and math.isfinite(v) and lo<=v<=hi
 return (set(t)<= {'kind','hardness','aspect','angle','rotation','profile'} and t.get('rotation')=='fixed' and t.get('kind')=='procedural' and num(t.get('hardness'),0,1) and num(t.get('aspect'),1,100) and num(t.get('angle'),-2*math.pi,2*math.pi) and isinstance(p,dict) and set(p)<= {'kind','shape','horizontalFade','verticalFade','antialias'} and p.get('kind')=='standard' and p.get('shape') in ('ellipse','rectangle') and num(p.get('horizontalFade'),0,1) and num(p.get('verticalFade'),0,1) and type(p.get('antialias')) is bool
  and all(k not in d for k in ('mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal','texture','scatter','wet'))
  and set(b)<= {'version','rendering','spacing','speedInput','precision'} and b.get('version')==2 and isinstance(r,dict) and set(r)<= {'mode','blendMode','accumulation','wetEdges','burntEdges','burntEdgesMode','opacityCeiling'} and r.get('mode')=='buildUp' and r.get('blendMode')=='allanon' and (r.get('accumulation')=='directOver' or allow_wash and r.get('accumulation')=='alphaDarken') and num(r.get('wetEdges'),0,0) and num(r.get('burntEdges'),0,0))
