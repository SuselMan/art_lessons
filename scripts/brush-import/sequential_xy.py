"""Offline mirror of shared isBrushSequentialXYCompatible; no activation default.

This checks a validated descriptor's single-source random-consumer family, not
native pixel/input parity. Root's shared/runtime contract remains authoritative.
"""
import math


def truthy(value):
    # JS objects/arrays are truthy even when empty, unlike Python containers.
    if value is None or value is False: return False
    if isinstance(value,(int,float)) and (value==0 or isinstance(value,float) and math.isnan(value)): return False
    return value!=''


def exact_number(value, expected):
    return type(value) in (int,float) and value==expected


def compatible(brush, *, allow_axes=False):
    if not isinstance(brush,dict): return False
    v,s,tip=brush.get('behavior'),brush.get('scatter'),brush.get('tip')
    if not isinstance(v,dict) or not isinstance(s,dict) or not isinstance(tip,dict): return False
    if (not exact_number(brush.get('paperInteraction'),0) or truthy(v.get('erase')) or 'falloff' in v
            or brush.get('model')!='stamp' or any(truthy(brush.get(k)) for k in ('mixer','wet','texture'))
            or any(truthy(v.get(k)) for k in ('dual','wetMix','grain','colorAdjustment','edgeBleed','taper','mirror'))): return False
    p=tip.get('profile',{})
    if (tip.get('kind')!='round' or not isinstance(p,dict) or p.get('kind')!='gaussian' or truthy(p.get('antialias'))
            or not exact_number(tip.get('aspect'),1) or tip.get('rotation')!='fixed'
            or any(truthy(tip.get(k)) for k in ('mask','animation','material','alphaThreshold'))): return False
    if any(not exact_number(s.get(k),value) for k,value in [('count',1),('scale',1),('sizeJitter',0),('angleJitter',0),('flowJitter',0)]): return False
    scatter=v.get('scatter',{})
    if (not isinstance(scatter,dict) or (scatter.get('placement') not in ('xyUniform','pathUniform','normalUniform') or bool(scatter.get('bothAxes'))!=(scatter.get('placement')=='xyUniform') if allow_axes else scatter.get('placement')!='xyUniform' or not truthy(scatter.get('bothAxes')))
            or not exact_number(scatter.get('countJitter'),0) or not exact_number(scatter.get('roundnessJitter') if scatter.get('roundnessJitter') is not None else 0,0)): return False
    rotation=v.get('rotation')
    if truthy(rotation):
        if (not isinstance(rotation,dict) or rotation.get('random')!='none'
                or any(truthy(rotation.get(k)) for k in ('composition','flipX','flipY','azimuth','projection'))): return False
    rendering=v.get('rendering')
    if truthy(rendering) and (not isinstance(rendering,dict) or any(not exact_number(rendering.get(k),0) for k in ('wetEdges','burntEdges'))): return False
    controls=[]
    for field in ('dynamics','modulations'):
        values=v.get(field) or {}
        if not isinstance(values,dict) or any(k not in ('scatter','opacity','flow') for k in values): return False
        for value in values.values():
            if field=='modulations':
                if not isinstance(value,list): return False
                controls.extend(value)
            else: controls.append(value)
    spacing=v.get('spacing') or {}
    if not isinstance(spacing,dict): return False
    spacing_controls=spacing.get('dynamics') or []
    if not isinstance(spacing_controls,list) or any(not isinstance(d,dict) or d.get('control') not in ('pressure','off') for d in spacing_controls): return False
    controls.extend(spacing_controls)
    return all(isinstance(d,dict) and not d.get('combine') and d.get('control') not in ('random','strokeRandom') and exact_number(d.get('jitter'),0) for d in controls)


def opacity_flow_compatible(brush):
    """Only Size, Scatter, Opacity and Flow can draw from the per-dab stream in this scope."""
    behavior, tip = brush.get('behavior', {}), brush.get('tip', {})
    if not isinstance(tip, dict) or not isinstance(behavior, dict):
        return False
    profile = tip.get('profile')
    if not isinstance(profile, dict):
        return False
    procedural = tip.get('kind') == 'procedural' and (
        profile.get('kind') == 'standard' and profile.get('shape') in ('ellipse', 'rectangle')
        or profile.get('kind') in ('radialCurveSoftness', 'curveRectangleSoftness', 'radialCurve', 'curveRectangle'))
    gaussian = (tip.get('kind') == 'round' and profile.get('kind') == 'gaussian'
                or tip.get('kind') == 'procedural' and profile.get('kind') == 'gaussian2D')
    if (type(brush.get('version')) is not int or brush['version'] < 33 or brush.get('model') != 'stamp' or not exact_number(brush.get('paperInteraction'), 0)
            or not (procedural or gaussian) or not exact_number(tip.get('aspect'), 1) or tip.get('rotation') != 'fixed'):
        return False
    if any(key in brush for key in ('mixer','wet','texture','spray','sketch','bristle','curveTrace','hatching','grid',
                                      'particle','experiment','dyna','deform','filter','clone','mypaint','tangentNormal','markerComposite')):
        return False
    if any(key in tip for key in ('mask','animation','color','material','alphaThreshold','autoNoise','autoShape','generatorSize','imageSampling','sourceGeometry')):
        return False
    if set(behavior) - {'version','rendering','spacing','modulations','precision','sequentialRandom','speedInput','scatter','strokeInput','rotation'} - ({'softness'} if procedural else set()):
        return False
    rendering, spacing = behavior.get('rendering'), behavior.get('spacing', {})
    if not isinstance(rendering, dict) or rendering.get('blendMode') != 'normal' or not isinstance(spacing, dict):
        return False
    spacing = spacing.get('dynamics', [])
    if not isinstance(spacing, list):
        return False
    stroke_input = behavior.get('strokeInput')
    if 'strokeInput' in behavior and (brush['version'] < 34 or not isinstance(stroke_input, dict)
            or set(stroke_input) != {'version', 'initialDirection'} or type(stroke_input['version']) is not int
            or stroke_input['version'] != 1 or stroke_input['initialDirection'] != 'cursorHistory'):
        return False
    scatter = brush.get('scatter')
    if 'scatter' in brush or 'scatter' in behavior:
        placement = behavior.get('scatter')
        if (not isinstance(scatter, dict) or not isinstance(placement, dict)
                or any(not exact_number(scatter.get(key), value) for key, value in
                       [('count', 1), ('scale', 1), ('sizeJitter', 0), ('angleJitter', 0), ('flowJitter', 0)])
                or placement.get('placement') not in ('xyUniform', 'pathUniform', 'normalUniform')
                or placement.get('bothAxes') is not (placement['placement'] == 'xyUniform')
                or (placement['placement'] != 'xyUniform' and stroke_input is None)
                or not exact_number(placement.get('countJitter'), 0)
                or not exact_number(placement.get('roundnessJitter', 0), 0)):
            return False
    modulation = behavior.get('modulations', {})
    if not isinstance(modulation, dict) or 'spacing' in modulation:
        return False
    draws = 0
    rotation = behavior.get('rotation')
    if 'rotation' in behavior:
        if (not isinstance(rotation, dict) or not exact_number(rotation.get('follow'), 0)
                or rotation.get('random') != 'none'
                or any(rotation.get(key) for key in ('azimuth', 'projection', 'flipX', 'flipY'))):
            return False
        composition = rotation.get('composition')
        if (not isinstance(composition, dict) or composition.get('absolute') is not None and stroke_input is None
                or not isinstance(composition.get('additive'), list)
                or not isinstance(composition.get('scaling', []), list)):
            return False
        leaves = composition['additive'] + composition.get('scaling', [])
        if any(not isinstance(leaf, dict) or 'combine' in leaf or not exact_number(leaf.get('jitter'), 0)
               or leaf.get('control') == 'random' and 'randomSource' in leaf for leaf in leaves):
            return False
        draws = sum(leaf.get('control') == 'random' for leaf in leaves)
        if draws > 1:
            return False
    options = list(modulation.items())
    if spacing:
        options.append(('spacing', spacing))
    for target, controls in options:
        if target not in ('spacing', 'size', 'roundness', 'opacity', 'flow') and target != 'softness' and not (target == 'scatter' and scatter is not None):
            return False
        if not isinstance(controls, list) or not controls or not isinstance(controls[0], dict):
            return False
        control = controls[0]
        if 'combine' in control:
            combine = control['combine']
            trailing = controls[1:]
            if (not exact_number(control.get('jitter'), 0) or not isinstance(combine, dict)
                    or trailing and (target != 'roundness' or len(trailing) != 1
                                     or not isinstance(trailing[0], dict) or trailing[0].get('control') != 'off')
                    or ('policy' in combine and not (target == 'scatter' and combine['policy'] == 'native-scatter-v1'))
                    or not all(isinstance(combine.get(group), list) for group in ('scaling', 'additive'))):
                return False
            leaves = combine['scaling'] + combine['additive'] + trailing
        else:
            leaves = controls
        if any(not isinstance(leaf, dict) or 'combine' in leaf or not exact_number(leaf.get('jitter'), 0)
               or leaf.get('control') == 'random' and 'randomSource' in leaf for leaf in leaves):
            return False
        option_draws = sum(leaf.get('control') == 'random' for leaf in leaves)
        if option_draws > 1:
            return False
        draws += option_draws
    return draws > 0


def validate_policy(brush, depth=0):
    behavior=brush.get('behavior',{})
    if not isinstance(behavior,dict) or 'sequentialRandom' not in behavior: return
    policy=behavior['sequentialRandom']
    if (type(behavior.get('version')) is not int or behavior['version']!=2
            or not isinstance(policy,dict) or set(policy)-{'version','kind','policy','updateSpacingBetweenDabs'}
            or 'updateSpacingBetweenDabs' in policy and (policy['updateSpacingBetweenDabs'] is not True or policy.get('policy') != 'opacityFlow')
            or type(policy.get('version')) is not int or policy['version']!=1
            or policy.get('kind')!='qt5Taus88'
            or depth != 0
            or not (policy.get('policy') == 'scatterXY' and compatible(brush)
                    or policy.get('policy') == 'opacityFlow' and opacity_flow_compatible(brush))):
        raise ValueError('Invalid or incompatible portable sequential random policy')
