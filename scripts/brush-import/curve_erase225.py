"""Curve Erase is limited to an ordinary, untimed root request."""
def curve_erase225_scope(d):
 if not isinstance(d,dict) or d.get('version')!=225 or d.get('model')!='stamp' or d.get('paperInteraction')!=0:return False
 t=d.get('tip');c=d.get('curveTrace');b=d.get('behavior')
 if not isinstance(t,dict) or t.get('kind')!='round' or 'profile'in t or not isinstance(c,dict) or c.get('version')not in (1,2,3) or not isinstance(b,dict) or b.get('version')!=2 or b.get('erase')is not True:return False
 if any(k in d for k in ('spray','sketch','bristle','scatter','mixer','texture','wet','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal')) or any(k in b for k in ('dual','timing','wetMix','taper','grain','edgeBleed','colorAdjustment','colorMix','mirror')):return False
 r=b.get('rendering')
 return isinstance(r,dict) and r.get('mode')=='buildUp' and r.get('blendMode')=='normal' and r.get('accumulation')=='directOver' and r.get('wetEdges',0)==0 and r.get('burntEdges',0)==0
