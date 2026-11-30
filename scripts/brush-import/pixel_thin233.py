"""Closed root Pixel scope for Krita's thin standard auto-mask aspect."""
import math

def pixel_thin233_scope(d):
 if not isinstance(d,dict) or type(d.get('version')) is not int or d['version'] not in (233,277) or d.get('model')!='stamp' or d.get('paperInteraction')!=0:return False
 tip=d.get('tip');b=d.get('behavior')
 if not isinstance(tip,dict) or not isinstance(b,dict):return False
 ratio=tip.get('generatorRatio')
 if d['version']==277 and (type(ratio) not in (int,float) or not .01<=ratio<.0625 or 1/ratio!=tip.get('aspect')):return False
 if set(tip)-({'kind','hardness','aspect','angle','rotation','profile'}|({'generatorRatio'} if d['version']==277 else set())) or tip.get('kind')!='procedural' or tip.get('rotation')!='fixed':return False
 aspect=tip.get('aspect');p=tip.get('profile')
 if type(aspect) not in (int,float) or not math.isfinite(aspect) or not 16<aspect<=100 or not isinstance(p,dict) or p.get('kind')!='standard' or p.get('shape') not in ('ellipse','rectangle'):return False
 if any(k in d for k in ('mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal','texture','scatter','wet')):return False
 if set(b)-{'version','rendering','spacing','speedInput'} or b.get('version')!=2:return False
 r=b.get('rendering')
 return isinstance(r,dict) and r.get('mode')=='buildUp' and r.get('blendMode')=='normal' and r.get('accumulation')=='directOver' and r.get('wetEdges')==0 and r.get('burntEdges')==0
