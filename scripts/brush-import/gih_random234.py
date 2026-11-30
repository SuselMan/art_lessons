"""Bounded root Pixel random GIH with more than 256 alpha frames."""
def gih_random234_scope(d):
 if not isinstance(d,dict) or d.get('version')!=234 or d.get('model')!='stamp' or d.get('paperInteraction')!=0:return False
 t=d.get('tip');b=d.get('behavior')
 if not isinstance(t,dict) or not isinstance(b,dict) or t.get('kind')!='bitmap' or set(t)-{'kind','mask','maskBounds','hardness','aspect','angle','rotation','animation'}:return False
 a=t.get('animation')
 if not isinstance(a,dict) or set(a)!={'mode','frames'} or a.get('mode')!='random' or not isinstance(a.get('frames'),list) or not 257<=len(a['frames'])<=1024 or a['frames'][0]!=t.get('mask'):return False
 if any(k in d for k in ('mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal','texture','scatter','wet')):return False
 if set(b)-{'version','rendering','spacing','speedInput'} or b.get('version')!=2:return False
 r=b.get('rendering')
 return isinstance(r,dict) and r.get('mode')=='buildUp' and r.get('blendMode')=='normal' and r.get('accumulation')=='directOver' and r.get('wetEdges')==0 and r.get('burntEdges')==0
