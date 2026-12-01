"""Bounded untimed root Round Marker 258 scope."""
import math
import re
from filter_mask192 import MODES

def _number(value, low, high):
    return type(value) in (int,float) and math.isfinite(value) and low <= value <= high

def _keys(value, allowed):
    return isinstance(value,dict) and set(value).issubset(allowed)

def _curve(value, maximum=1):
    if isinstance(value,list):
        if not 2 <= len(value) <= 32:return False
        previous=-1
        for point in value:
            if not isinstance(point,list) or len(point)!=2 or not _number(point[0],0,1) or not _number(point[1],0,maximum) or point[0]<previous:return False
            previous=point[0]
        return True
    if not _keys(value,{'kind','samples','endpointEpsilon','preserveInputSign'}) or value.get('kind')!='uniform':return False
    samples=value.get('samples')
    return (isinstance(samples,list) and 2<=len(samples)<=256 and all(_number(v,0,maximum) for v in samples)
            and ('endpointEpsilon' not in value or _number(value['endpointEpsilon'],0,.001))
            and ('preserveInputSign' not in value or type(value['preserveInputSign']) is bool))

def marker_controls(controls):
    # These inputs are available at a marker request, including a pure host refresh.
    names={'pressure','perspective','kritaXTiltDegrees','kritaYTiltDegrees','kritaDeclination'}
    def valid_sensor(c):
        if not isinstance(c,dict):return False
        if c.get('control') in ('distance','dabProgress'):
            maximum=2147483647 if c['control']=='distance' else 1000000
            return (_keys(c,{'control','minimum','jitter','curve','period','periodic'}) and type(c.get('period')) is int
                    and 1<=c['period']<=maximum and type(c.get('periodic')) is bool)
        return _keys(c,{'control','minimum','jitter','curve'}) and c.get('control') in names
    return isinstance(controls,list) and 1<=len(controls)<=4 and all(
        valid_sensor(c)
        and _number(c.get('minimum'),0,0) and _number(c.get('jitter'),0,0)
        and _curve(c.get('curve')) for c in controls)

def has_round_marker258_scope(d, *, timed=False):
    if not _keys(d,{'id','version','model','category','tip','paperInteraction','spacing','flow','flowPer','opacity','pressureSmoothingPx','sizeByPressure','flowByPressure','opacityByPressure','behavior','markerComposite'}):return False
    if (type(d.get('version')) is not int or d['version']!=(195 if timed else 258) or not isinstance(d.get('id'),str) or not re.fullmatch(r'imported-[a-f0-9]{16,64}',d['id'])
        or d.get('model')!='stamp' or d.get('category')!='paint' or type(d.get('paperInteraction')) not in (int,float) or d['paperInteraction']!=0
        or type(d.get('flow')) not in (int,float) or d['flow']!=1 or d.get('flowPer')!='stamp' or not _number(d.get('opacity'),0,1)
        or type(d.get('pressureSmoothingPx')) not in (int,float) or d['pressureSmoothingPx']!=0 or not _number(d.get('spacing'),.000001,2) or not _curve(d.get('sizeByPressure'))):return False
    for name in ('flowByPressure','opacityByPressure'):
        curve=d.get(name)
        if not isinstance(curve,list) or not _curve(curve) or any(p[1]!=1 for p in curve):return False
    tip=d.get('tip')
    if not _keys(tip,{'kind','profile','hardness','aspect','angle','rotation'}) or tip.get('kind')!='procedural' or type(tip.get('hardness')) not in (int,float) or tip['hardness']!=1 or type(tip.get('aspect')) not in (int,float) or tip['aspect']!=1 or type(tip.get('angle')) not in (int,float) or tip['angle']!=0 or tip.get('rotation')!='fixed':return False
    profile=tip.get('profile')
    if not _keys(profile,{'kind','antialias','sizeDynamics'}) or profile.get('kind')!='circleBand' or profile.get('antialias') is not True or 'sizeDynamics' in profile and not marker_controls(profile['sizeDynamics']):return False
    behavior=d.get('behavior')
    if not _keys(behavior,{'version','spacing','rendering','erase'} | ({'timing'} if timed else set())) or type(behavior.get('version')) is not int or behavior['version']!=2 or ('erase' in behavior and behavior['erase'] is not True):return False
    spacing=behavior.get('spacing')
    if not _keys(spacing,{'mode','coefficient','isotropic','dynamics'}) or spacing.get('mode') not in ('kritaAuto','diameter') or not _number(spacing.get('coefficient'),0,100) or spacing.get('isotropic') is not True:return False
    if 'dynamics' in spacing and not marker_controls(spacing['dynamics']):return False
    rendering=behavior.get('rendering')
    if 'markerComposite' in d and (d['markerComposite'] not in ('copy','grainMerge','grainExtract','negation') or behavior.get('erase') or not isinstance(rendering,dict) or rendering.get('blendMode')!='normal'):return False
    return (_keys(rendering,{'mode','accumulation','blendMode','wetEdges','burntEdges','burntEdgesMode'}) and rendering.get('mode')=='buildUp'
            and rendering.get('accumulation')=='maxAlpha' and rendering.get('blendMode') in MODES.values()
            and (not behavior.get('erase') or rendering.get('blendMode')=='normal')
            and type(rendering.get('wetEdges')) in (int,float) and rendering['wetEdges']==0
            and type(rendering.get('burntEdges')) in (int,float) and rendering['burntEdges']==0 and rendering.get('burntEdgesMode')=='multiply')
