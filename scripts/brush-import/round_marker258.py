"""Bounded untimed root Round Marker 258 scope."""
import math
import re
from filter_mask192 import MODES
from pixel_rgb_modes import PIXEL_RGB_MODES

MARKER_COMPOSITES = (set(PIXEL_RGB_MODES.values()) - set(MODES.values())) | {'copy','behind','greater','dissolve','softLightPhotoshop'}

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
    from portable_dynamics import validate_portable_dynamics
    try:validate_portable_dynamics(controls)
    except ValueError:return False
    if not controls:return False
    def leaf(c):
        return (c['control'] in {'speed','pressure','pressureIn','barrelRotation','tangentialPressure','perspective','kritaXTiltDegrees','kritaYTiltDegrees','kritaDeclination','time','distance','dabProgress','random','strokeRandom','tiltDirection'}
                and c['minimum']==0 and c['jitter']==0 and _curve(c.get('curve'))
                and set(c)<= {'control','minimum','jitter','curve','period','periodic','randomSource'}
                and (c.get('randomSource',{}).get('kind') in ('qt5Taus88','qt6Taus88') if c['control']=='strokeRandom' else 'randomSource' not in c))
    for control in controls:
        expr=control.get('combine')
        if expr is None:
            if not leaf(control):return False
        elif ('policy' in expr or
              not all(leaf(c) for c in expr['scaling']+expr['additive'])):return False
    return True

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
    if not _keys(behavior,{'version','spacing','rendering','erase','strokeInput','speedInput'} | ({'timing'} if timed else set())) or type(behavior.get('version')) is not int or behavior['version']!=2 or ('erase' in behavior and behavior['erase'] is not True):return False
    spacing=behavior.get('spacing')
    if not _keys(spacing,{'mode','coefficient','isotropic','dynamics'}) or spacing.get('mode') not in ('kritaAuto','diameter') or not _number(spacing.get('coefficient'),0,100) or spacing.get('isotropic') is not True:return False
    if 'dynamics' in spacing and not marker_controls(spacing['dynamics']):return False
    controls=profile.get('sizeDynamics',[])+spacing.get('dynamics',[])
    angle=any(c.get('combine',{}).get('absolute') for c in controls)
    speed=any(leaf['control']=='speed' for c in controls for leaf in [c,*c.get('combine',{}).get('scaling',[])])
    if angle!=('strokeInput' in behavior) or angle and behavior['strokeInput']!={'version':1,'initialDirection':'cursorHistory'}:return False
    if speed!=('speedInput' in behavior) or speed and behavior['speedInput']!={'version':1,'space':'view','maximum':30,'estimator':'grafettoEMA30ms'}:return False
    rendering=behavior.get('rendering')
    if 'markerComposite' in d and (not isinstance(d['markerComposite'],str) or d['markerComposite'] not in MARKER_COMPOSITES or behavior.get('erase') or not isinstance(rendering,dict) or rendering.get('blendMode')!='normal'):return False
    return (_keys(rendering,{'mode','accumulation','blendMode','wetEdges','burntEdges','burntEdgesMode'}) and rendering.get('mode')=='buildUp'
            and rendering.get('accumulation')=='maxAlpha' and rendering.get('blendMode') in MODES.values()
            and (not behavior.get('erase') or rendering.get('blendMode')=='normal')
            and type(rendering.get('wetEdges')) in (int,float) and rendering['wetEdges']==0
            and type(rendering.get('burntEdges')) in (int,float) and rendering['burntEdges']==0 and rendering.get('burntEdgesMode')=='multiply')
