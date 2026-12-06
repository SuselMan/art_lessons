"""Ordinary Curve request-level Wash contract."""
def curve_wash227_scope(d):
 if not isinstance(d,dict) or d.get('version') not in (195,227) or d.get('model')!='stamp' or d.get('paperInteraction')!=0:return False
 t=d.get('tip');c=d.get('curveTrace');b=d.get('behavior')
 if not isinstance(t,dict) or t.get('kind')!='round' or 'profile'in t or not isinstance(c,dict) or c.get('version') not in (2,3) or not isinstance(b,dict) or b.get('version')!=2:return False
 if any(k in d for k in ('spray','sketch','bristle','scatter','mixer','texture','wet','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal')) or any(k in b for k in ('dual','wetMix','taper','grain','edgeBleed','colorAdjustment','colorMix','mirror')):return False
 if d['version']==195 and (not isinstance(b.get('timing'),dict) or b['timing'].get('version')!=2):return False
 if 'timing'in b and d['version']==227:
  from curve_timer167 import curve_host_timer167_scope
  if not curve_host_timer167_scope(d):return False
 from krita_curve import CURVE_BLENDS
 r=b.get('rendering')
 return isinstance(r,dict) and r.get('mode')=='buildUp' and (r.get('blendMode')=='normal' or isinstance(r.get('blendMode'),str) and r['blendMode'] in CURVE_BLENDS and 'erase' not in b) and r.get('accumulation')=='alphaDarken' and r.get('wetEdges',0)==0 and r.get('burntEdges',0)==0
