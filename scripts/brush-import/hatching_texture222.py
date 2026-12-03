"""Extended alpha-texture clip for a root static-mask Hatching paintop."""
MODES=('darken','overlay','linearDodge','linearBurn','colorDodge','colorBurn','hardMixPhotoshop','hardMixSofterPhotoshop','height','linearHeight','heightPhotoshop','linearHeightPhotoshop')
def hatching_texture222_scope(d):
    if not isinstance(d,dict) or d.get('version') not in (222,275) or d.get('model')!='stamp' or d.get('paperInteraction')!=0:return False
    h=d.get('hatching');t=d.get('texture');tip=d.get('tip');b=d.get('behavior')
    if not all(isinstance(x,dict) for x in (h,t,tip,b)):return False
    a=t.get('application');r=b.get('rendering')
    paired=d['version']==275
    if paired and not ('eraseId' in t or b.get('erase') is True):return False
    if not isinstance(a,dict) or a.get('mode') not in (MODES+('multiply','subtract') if paired else MODES) or type(a.get('soft')) is not bool or 'material' in t or not paired and 'eraseId' in t:return False
    if any(k in d for k in ('mixer','wet','scatter','spray','sketch','bristle','curveTrace','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal')) or any(k in tip for k in ('animation','color','material','imageSampling','autoNoise','autoShape')):return False
    return not any(k in b for k in ('dual','timing','wetMix','taper','grain')) and (paired or b.get('erase') is not True) and isinstance(r,dict) and r.get('mode')=='buildUp' and r.get('accumulation')=='directOver' and r.get('blendMode')=='normal' and r.get('wetEdges',0)==0 and r.get('burntEdges',0)==0
