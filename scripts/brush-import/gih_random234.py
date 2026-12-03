"""Bounded root Pixel random GIH with more than 256 alpha frames."""
from gih_dimensions import valid_pipe_cells
def gih_random234_scope(d):
 if not isinstance(d,dict) or d.get('version')!=234 or d.get('model')!='stamp' or d.get('paperInteraction')!=0:return False
 t=d.get('tip');b=d.get('behavior')
 if not isinstance(t,dict) or not isinstance(b,dict) or t.get('kind')!='bitmap' or set(t)-{'kind','mask','maskBounds','hardness','aspect','angle','rotation','animation'}:return False
 a=t.get('animation')
 if not isinstance(a,dict) or set(a) not in ({'mode','frames'}, {'mode','frames','rank','nativePipeCells'}) or not valid_pipe_cells(a) or 'rank' in a and (type(a['rank']) is not int or not 1<=a['rank']<=2147483647) or a.get('mode')!='random' or not isinstance(a.get('frames'),list) or not 257<=len(a['frames'])<=1024 or a['frames'][0]!=t.get('mask'):return False
 if any(k in d for k in ('mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal','texture','scatter','wet')):return False
 if set(b)-{'version','rendering','spacing','speedInput','precision'} or b.get('version')!=2:return False
 r=b.get('rendering')
 return isinstance(r,dict) and r.get('mode')=='buildUp' and r.get('blendMode')=='normal' and r.get('accumulation')=='directOver' and r.get('wetEdges')==0 and r.get('burntEdges')==0

def validate_random_bank(tip, side_for):
    """Count physical R8 planes once across alpha, RGB, gray and sampling references."""
    animation=tip.get('animation') or {}
    frames=animation.get('frames')
    if animation.get('mode')!='random' or not isinstance(frames,list) or len(frames)<=256:
        return
    if len(frames)>1024:
        raise ValueError('Wide random GIH exceeds 1024 frame references')
    refs=set()
    def collect(value):
        if isinstance(value,str) and value.startswith('asset:'):
            refs.add(value)
        elif isinstance(value,list):
            for item in value:collect(item)
        elif isinstance(value,dict):
            for item in value.values():collect(item)
    collect(frames)
    for section in ('color','material','imageSampling'):
        collect(tip.get(section))
    if sum(side_for(ref)**2 for ref in refs)>16*1024*1024:
        raise ValueError('Wide random GIH exceeds 16 MiPixel unique plane budget')
