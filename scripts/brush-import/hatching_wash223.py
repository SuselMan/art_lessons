"""Closed, ordinary constant-pigment Hatching Wash contract."""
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
 without_background={k:v for k,v in h.items() if k!='opaqueBackground'}
 return hatching_wash223_scope({**d,'version':223,'hatching':without_background})
