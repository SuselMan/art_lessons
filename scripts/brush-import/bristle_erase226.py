"""Fixed-hair ordinary Bristle eraser contract.

Krita blits the finished hair dab with the eraser op, so every AA and
compositing hair variant erases with its own dab coverage."""
def bristle_erase226_scope(d):
 if not isinstance(d,dict) or d.get('version')!=226 or d.get('model')!='stamp' or d.get('paperInteraction')!=0:return False
 t=d.get('tip');h=d.get('bristle');b=d.get('behavior')
 if not isinstance(t,dict) or t.get('kind')!='round' or 'profile'in t or not isinstance(h,dict) or h.get('version')!=1 or type(h.get('antialias'))is not bool or type(h.get('compositing'))is not bool or 'initialization'in h or not isinstance(b,dict) or b.get('version')!=2 or b.get('erase')is not True:return False
 if any(k in d for k in ('spray','sketch','curveTrace','scatter','mixer','texture','wet','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal')) or any(k in b for k in ('dual','timing','wetMix','taper','grain','edgeBleed','colorAdjustment','colorMix','mirror')):return False
 r=b.get('rendering')
 return isinstance(r,dict) and r.get('mode')=='buildUp' and r.get('blendMode')=='normal' and r.get('accumulation')=='directOver' and r.get('wetEdges',0)==0 and r.get('burntEdges',0)==0
