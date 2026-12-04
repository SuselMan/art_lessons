"""Exact native-unused option groups, stripped only from private adapter XML.

Original captured bytes/resource identities never enter this transformation.
Flow94 API and its meaningful-note classification are preserved. No wildcard.
"""
IGNORED_FLOW_KEYS=frozenset({'FlowValue','PressureFlow','FlowUseCurve','FlowSensor','FlowcurveMode','CurveFlow','CustomFlow','FlowcommonCurve','FlowUseSameCurve','FlowFuzzyStroke'})
IGNORED_SCATTER_KEYS=frozenset({'PressureScatter','ScatterValue','Scattering/Amount','Scattering/AxisX','Scattering/AxisY','ScatterUseCurve','ScatterSensor','ScattercurveMode','CurveScatter','CustomScatter','ScattercommonCurve','ScatterUseSameCurve','ScatterFuzzyStroke'})
IGNORED_MIRROR_KEYS=frozenset({'PressureMirror','HorizontalMirrorEnabled','VerticalMirrorEnabled','MirrorValue','MirrorUseCurve','MirrorSensor','MirrorcurveMode','CurveMirror','CustomMirror','MirrorcommonCurve','MirrorUseSameCurve'})
IGNORED_ROTATION_KEYS=frozenset({'PressureRotation','RotationValue','RotationUseCurve','RotationSensor','RotationcurveMode','CurveRotation','CustomRotation','RotationcommonCurve','RotationUseSameCurve'})
_FALSE=frozenset({'false','0'})
_UNIT=frozenset({'1','1.0'})
_FLOW_BASELINES={'FlowValue':_UNIT,'PressureFlow':_FALSE,'FlowUseCurve':_FALSE,'CustomFlow':_FALSE,'FlowFuzzyStroke':_FALSE}
_MIRROR_BASELINES={'MirrorValue':_UNIT,'PressureMirror':_FALSE,'HorizontalMirrorEnabled':_FALSE,'VerticalMirrorEnabled':_FALSE,'MirrorUseCurve':_FALSE,'CustomMirror':_FALSE}
_ROTATION_BASELINES={'RotationValue':_UNIT,'PressureRotation':_FALSE,'RotationUseCurve':_FALSE,'CustomRotation':_FALSE}

def _strip_unused(root,keys,baselines):
    meaningful=False
    for node in list(root):
        key=node.get('name')
        if node.tag!='param'or key not in keys:continue
        text=(node.text or '').strip().lower()
        meaningful=meaningful or text not in baselines.get(key,())
        root.remove(node)
    return meaningful

def strip_unused_native_scatter(root):
    return _strip_unused(root,IGNORED_SCATTER_KEYS,{'PressureScatter':_FALSE,'ScatterUseCurve':_FALSE,'CustomScatter':_FALSE})

def strip_unused_native_flow(root):
    return _strip_unused(root,IGNORED_FLOW_KEYS,_FLOW_BASELINES)

def strip_unused_native_mirror(root):
    return _strip_unused(root,IGNORED_MIRROR_KEYS,_MIRROR_BASELINES)

def strip_unused_native_rotation(root):
    return _strip_unused(root,IGNORED_ROTATION_KEYS,_ROTATION_BASELINES)

# DuplicateOp calls KisDabShape(scale, 1, rotation), fetchDab(..., 1.0),
# and effectiveSpacing(scale) without a spacing option. Its cache installs
# neither a Sharpness option nor any of these Pixel-only option objects.
_CLONE_UNUSED_OPTIONS=('Ratio','Softness','Sharpness','Spacing')
_CLONE_UNUSED_KEYS=frozenset(
    key for option in _CLONE_UNUSED_OPTIONS
    for key in ('Pressure'+option,option+'Value',option+'UseCurve',option+'Sensor',
                option+'curveMode','Curve'+option,'Custom'+option,option+'commonCurve',
                option+'UseSameCurve',option+'FuzzyStroke')
) | frozenset({'Sharpness/factor','Sharpness/softness','Sharpness/threshold',
               'Sharpness/alignoutline','Spacing/Isotropic'})
def strip_unused_clone_mask_options(root):
    baselines={}
    for option in _CLONE_UNUSED_OPTIONS:
        baselines.update({'Pressure'+option:_FALSE,option+'Value':_UNIT,
                          option+'UseCurve':_FALSE,'Custom'+option:_FALSE})
    baselines.update({'Sharpness/alignoutline':_FALSE,'Spacing/Isotropic':_FALSE})
    return _strip_unused(root,_CLONE_UNUSED_KEYS,baselines)
