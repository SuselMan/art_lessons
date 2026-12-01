"""Narrow round-marker settings adapter; no Krita implementation is copied.

Reference: Krita bd6e8d0 roundmarker/KisRoundMarkerOpOptionData.cpp defaults,
kis_roundmarkerop.cpp Size/Spacing and indirect max-alpha marker deposition.
Unsupported active settings fail instead of becoming ordinary OVER stamps.
"""
import math
from pathlib import PurePosixPath
from brush_contract import descriptor, finalize_identity, compatibility


def roundmarker_preset(data, root, params, name):
    allowed = {
        'CompositeOp', 'EraserMode', 'Krita/erase', 'FlowValue', 'OpacityValue',
        'PaintOpSettings/updateSpacingBetweenDabs', 'PressureSize', 'PressureSpacing',
        'PressureOpacity', 'PressureFlow', 'SizeSensor', 'SizeUseCurve',
        'SizeUseSameCurve', 'SizeValue', 'SizecurveMode', 'Spacing/Isotropic',
        'SpacingSensor', 'SpacingUseCurve', 'SpacingUseSameCurve', 'SpacingValue',
        'SpacingcurveMode', 'autoSpacingCoeff', 'diameter', 'paintop', 'spacing',
        'CustomSize', 'CurveSize', 'CustomSpacing', 'CurveSpacing',
        'useAutoSpacing', 'SizecommonCurve', 'SpacingcommonCurve', 'lodUserAllowed',
        'runtimeCanvasMirroredX', 'runtimeCanvasMirroredY', 'runtimeCanvasRotation',
        # Copied Flow option is not constructed by KisRoundMarkerOp.
        'FlowSensor', 'FlowUseCurve', 'FlowUseSameCurve', 'FlowcommonCurve',
        'FlowcurveMode', 'CustomFlow', 'CurveFlow',
        # Copied Opacity option is not constructed by KisRoundMarkerOp.
        'OpacitySensor', 'OpacityUseCurve', 'OpacityUseSameCurve', 'OpacitycommonCurve',
        'OpacitycurveMode', 'CustomOpacity', 'CurveOpacity',
        # Round Marker fixes native rotation to zero and constructs no rotation option.
        'PressureRotation', 'RotationSensor', 'RotationUseCurve', 'RotationUseSameCurve',
        'RotationValue', 'RotationcommonCurve', 'RotationcurveMode', 'CustomRotation', 'CurveRotation',
        # Brush Mirror option is absent; painter symmetry remains a separate path.
        'PressureMirror', 'MirrorSensor', 'MirrorUseCurve', 'MirrorUseSameCurve',
        'MirrorValue', 'MirrorcommonCurve', 'MirrorcurveMode', 'CustomMirror', 'CurveMirror',
        'HorizontalMirrorEnabled', 'VerticalMirrorEnabled',
        # Round Marker never constructs or applies the Scatter option.
        'PressureScatter', 'ScatterSensor', 'ScatterUseCurve', 'ScatterUseSameCurve',
        'ScatterValue', 'ScattercommonCurve', 'ScattercurveMode', 'CustomScatter', 'CurveScatter',
        'Scattering/Amount', 'Scattering/AxisX', 'Scattering/AxisY',
        # Transient brush/eraser UI state in Krita, not paint-op input.
        'SavedBrushOpacity', 'SavedBrushSize', 'SavedEraserOpacity', 'SavedEraserSize',
    }
    # Round Marker has no brush mask generator and does not construct these
    # Pixel tip options; preserve only the known copied option vocabulary.
    ignored_tip_options=('Ratio','Softness','Sharpness')
    for option in ignored_tip_options:
        allowed.update(('Pressure'+option,option+'Sensor',option+'UseCurve',option+'UseSameCurve',option+'Value',option+'commonCurve',option+'curveMode','Custom'+option,'Curve'+option))
    allowed.update(('Sharpness/alignoutline','Sharpness/strength','Sharpness/softness'))
    # No texture/mask option is constructed for this direct circle painter.
    # This only admits copied settings; actual embedded resources are still
    # handled by the normal KPP resource validation boundary.
    ignored_texture_keys={
        'Texture/Pattern/'+field for field in (
            'Enabled','Scale','Brightness','Contrast','NeutralPoint','OffsetX','OffsetY',
            'isRandomOffsetX','isRandomOffsetY','TexturingMode','UseSoftTexturing',
            'CutoffPolicy','CutoffLeft','CutoffRight','Invert','AutoInvertOnErase',
            'Pattern','PatternFileName','PatternMD5','PatternMD5Sum')
    } | {'PressureTexture/Strength/','Texture/Strength/Sensor','Texture/Strength/UseCurve',
         'Texture/Strength/Value','Texture/Strength/curveMode'}
    allowed.update(ignored_texture_keys)
    # h/s/v options belong to other paintops, not the direct marker painter.
    ignored_color_keys={prefix+key for prefix in ('h','s','v') for key in ('Sensor','UseCurve','UseSameCurve','Value','commonCurve','curveMode')} | {'Pressureh','Pressures','Pressurev','Customh','Customs','Customv','Curveh','Curves','Curvev'}
    allowed.update(ignored_color_keys)
    # Darken is a separate paintop option; Round Marker reads painter color.
    ignored_darken_keys={'PressureDarken','DarkenSensor','DarkenUseCurve','DarkenUseSameCurve','DarkenValue','DarkencommonCurve','DarkencurveMode','CustomDarken','CurveDarken'}
    allowed.update(ignored_darken_keys)
    from native_timing195 import TIMING195, _native_bool
    if TIMING195.get():allowed.update(('PaintOpSettings/isAirbrushing','PaintOpSettings/rate','PaintOpSettings/ignoreSpacing','AirbrushOption/isAirbrushing','AirbrushOption/rate','PressureRate','RateSensor','RateValue','RateUseCurve'))
    unknown = sorted(set(params) - allowed)
    if unknown:
        raise ValueError('Unsupported round-marker parameters: ' + ', '.join(unknown))
    if not TIMING195.get() and _native_bool(params,'PaintOpSettings/updateSpacingBetweenDabs'):
        raise ValueError('Round-marker spacing refresh between dabs is unsupported')
    is_enabled = lambda value: str(value).lower() in ('true', '1')
    # Native Size is checkable and its flags are QVariant booleans. Work on a
    # local decoded copy; the original KPP bytes still determine identity.
    params=dict(params)
    for key in ('PressureSize','SizeUseCurve','SizeUseSameCurve','PressureSpacing','SpacingUseCurve','SpacingUseSameCurve'):
        if key in params:params[key]='true' if _native_bool(params,key) else 'false'
    active = sorted(key for key in params if key.startswith('Pressure') and _native_bool(params,key) and key not in ('PressureSize','PressureSpacing','PressureFlow','PressureOpacity','PressureScatter','PressureRotation','PressureMirror','PressureRatio','PressureSoftness','PressureSharpness','PressureTexture/Strength/','Pressureh','Pressures','Pressurev','PressureDarken') and not(TIMING195.get()and key=='PressureRate'))
    if active:
        raise ValueError('Unsupported active round-marker sensors: ' + ', '.join(active))
    if params.get('paintop', 'roundmarker') != 'roundmarker':
        raise ValueError('Conflicting round-marker engine parameter')
    eraser_mode=_native_bool(params,'EraserMode')
    composite=params.get('CompositeOp','normal')
    eraser=eraser_mode or composite=='erase'
    # The marker builds its max-alpha coverage before the painter composites
    # the complete stroke onto the destination. Erase overrides the stored ID.
    from filter_mask192 import MODES
    from pixel_rgb_modes import PIXEL_RGB_MODES
    extended=PIXEL_RGB_MODES.get(composite)
    special=composite if composite in ('copy','behind','greater','dissolve') else extended
    if composite=='soft_light':special='softLightPhotoshop'
    if eraser or special in MODES.values():special=None
    blend_mode='normal' if eraser or special else MODES.get(composite,extended)
    if composite=='soft_light_svg' and not eraser:blend_mode='softLight'
    if blend_mode is None or _native_bool(params,'Krita/erase'):
        raise ValueError('Unsupported round-marker compositing: '+str(composite))

    def value(key, default, low, high):
        try:
            result = float(params.get(key, default))
        except (TypeError, ValueError):
            raise ValueError('Invalid round-marker ' + key) from None
        if not math.isfinite(result) or not low <= result <= high:
            raise ValueError('Round-marker ' + key + ' outside bounded range')
        return result

    diameter = value('diameter', 30, .01, 10000)
    spacing = value('spacing', .02, 0, 100)
    opacity = value('OpacityValue', 1, 0, 1)
    auto = _native_bool(params,'useAutoSpacing')
    coefficient = value('autoSpacingCoeff', 1, 0, 100) if auto else spacing
    from round_marker258 import marker_controls
    def request_controls(option,notes):
        from krita_import import sensor_controls
        controls=sensor_controls(params,option,notes,allow_time=True,allow_pressure_in=True,allow_recorded_pen=True,native_angle_fields=True)
        for c in [leaf for control in controls for leaf in [control,*control.get('combine',{}).get('scaling',[]),*control.get('combine',{}).get('additive',[])]]:
            c['control']={'tiltX':'kritaXTiltDegrees','tiltY':'kritaYTiltDegrees','tiltElevation':'kritaDeclination'}.get(c['control'],c['control'])
        return controls
    spacing_controls=[]
    size_controls=[]
    if is_enabled(params.get('PressureSpacing')):
        from krita_import import _SOURCE_SCOPE
        if _SOURCE_SCOPE.get() is not None and _SOURCE_SCOPE.get()[0]!='roundmarker':
            raise ValueError('Round-marker spacing dynamics requires native root')
        notes=[]
        spacing_controls=request_controls('Spacing',notes) if is_enabled(params.get('SpacingUseCurve','true')) else []
        if is_enabled(params.get('SpacingUseCurve','true')) and (not marker_controls(spacing_controls) or any(n['status']=='unsupported' for n in notes)):
            raise ValueError('Unsupported round-marker Spacing sensors')
        coefficient*=value('SpacingValue',1,0,1)
    # Native effectiveSpacing forces isotropic axes; a zero auto law is
    # equivalent to zero diameter law before its common .5px minimum step.
    profile = {'mode': 'kritaAuto' if auto and coefficient else 'diameter',
               'coefficient': coefficient, 'isotropic': True}
    if spacing_controls:profile['dynamics']=spacing_controls
    d = descriptor(data, '')
    d.update(version=28, opacity=opacity, spacing=max(.000001, min(2, spacing)))
    if is_enabled(params.get('PressureSize')):
        from curve_transfer import scaled_curve
        size_value=value('SizeValue',1,0,1)
        size_notes=[]
        controls=request_controls('Size',size_notes) if is_enabled(params.get('SizeUseCurve','true')) else []
        if is_enabled(params.get('SizeUseCurve','true')) and (not marker_controls(controls) or any(n['status']=='unsupported' for n in size_notes)):
            raise ValueError('Unsupported round-marker Size sensors')
        pressure_only=len(controls)==1 and controls[0]['control']=='pressure'
        d['sizeByPressure']=scaled_curve(controls[0]['curve'] if pressure_only else [[0,1],[1,1]],size_value)
        if controls and not pressure_only:size_controls=controls
    d['tip'] = {'kind': 'procedural', 'profile': {'kind': 'circleBand', 'antialias': True},
                'hardness': 1, 'aspect': 1, 'angle': 0, 'rotation': 'fixed'}
    if size_controls:d['tip']['profile']['sizeDynamics']=size_controls
    d['behavior'] = {'version': 2, 'spacing': profile,
                     'rendering': {'mode': 'buildUp', 'accumulation': 'maxAlpha',
                                   'blendMode': blend_mode, 'wetEdges': 0, 'burntEdges': 0,
                                   'burntEdgesMode': 'multiply'}}
    controls=size_controls+spacing_controls
    if any(c.get('combine',{}).get('absolute') for c in controls):
        d['behavior']['strokeInput']={'version':1,'initialDirection':'cursorHistory'}
    if any(leaf['control']=='speed' for c in controls for leaf in [c,*c.get('combine',{}).get('scaling',[])]):
        d['behavior']['speedInput']={'version':1,'space':'view','maximum':30,'estimator':'grafettoEMA30ms'}
    if special:d['markerComposite']=special
    if eraser:d['behavior']['erase']=True
    # The scoped marker profile records native size/scale in double precision.
    # Keep every unhandled/timed marker on its previous rendering version.
    if not TIMING195.get():
        from round_marker258 import has_round_marker258_scope
        candidate={**d,'version':258}
        if has_round_marker258_scope(candidate):d=candidate
        elif size_controls or spacing_controls:raise ValueError("Unsupported Round Marker request dynamics")
    notes = [compatibility('roundMarker', 'Native circular band and max-alpha stroke primitive selected; diameter, base spacing and OpacityValue retained in the descriptor. Host opacity, direct fallback and device/source pixel equivalence still require comparison.')]
    if special=='dissolve':notes.append(compatibility('roundMarkerDissolve','Binary opacity uses the recorded stroke seed and world coordinates. Krita uses a thread-local generator, so the exact speckle pattern differs.','approximate'))
    if 'speedInput' in d['behavior']:notes.append(compatibility('roundMarkerSpeed','Captured view-space speed uses the Grafetto 30 ms EMA and the Krita default maximum of 30. The native speed estimator uses different history.','approximate'))
    if special=='copy':notes.append(compatibility('roundMarkerCopy','Copies premultiplied stroke RGBA over the allocated 64px temporary-device tiles, including transparent source pixels. The write region follows each aligned native marker iterator.'))
    if d['version']==258:notes.append(compatibility('roundMarkerSmallSize','Captured double source size and response control small-diameter admission before marker state changes. The next request uses the native minimum spacing after rejection; pressure-curve sampling, full spacing cadence, host LOD and native/GPU pixels remain unverified.','approximate'))
    if eraser:notes.append(compatibility('roundMarkerEraser','EraserMode or CompositeOp=erase uses max-alpha marker coverage with the existing erase composite; EraserMode overrides the stored CompositeOp. Host opacity, canvas symmetry, direct fallback and native result remain unverified.','approximate'))
    if eraser and TIMING195.get():notes.append(compatibility('roundMarkerEraserTimer','The existing native195 host timer is refresh-only for Round Marker and adds no stationary erase dab; cursor, host opacity and actual native/GPU replay remain unverified.','approximate'))
    if any(k in params for k in ('PressureFlow','FlowSensor','FlowUseCurve','FlowUseSameCurve','FlowcommonCurve','FlowcurveMode','CustomFlow','CurveFlow')):
        notes.append(compatibility('nativeIgnored.roundMarkerFlow','Round Marker does not construct a Flow sensor option; copied Flow dynamics do not affect this paintop. The circle painter writes max-alpha coverage independently of FlowValue.','supported'))
    if any(k in params for k in ('PressureOpacity','OpacitySensor','OpacityUseCurve','OpacityUseSameCurve','OpacitycommonCurve','OpacitycurveMode','CustomOpacity','CurveOpacity')):
        notes.append(compatibility('nativeIgnored.roundMarkerOpacity','Round Marker does not construct an Opacity sensor option; copied opacity dynamics are ignored in the ordinary indirect path. Global OpacityValue host behavior and direct fallback remain unverified.','approximate'))
    if any(k in params for k in ('PressureRotation','RotationSensor','RotationUseCurve','RotationUseSameCurve','RotationValue','RotationcommonCurve','RotationcurveMode','CustomRotation','CurveRotation')):
        notes.append(compatibility('nativeIgnored.roundMarkerRotation','Round Marker constructs no Rotation sensor option and uses zero dab rotation in the ordinary indirect path. Canvas transforms, cursor outline, direct fallback and native result are not verified.','approximate'))
    if any(k in params for k in ('PressureMirror','MirrorSensor','MirrorUseCurve','MirrorUseSameCurve','MirrorValue','MirrorcommonCurve','MirrorcurveMode','CustomMirror','CurveMirror','HorizontalMirrorEnabled','VerticalMirrorEnabled')):
        notes.append(compatibility('nativeIgnored.roundMarkerBrushMirror','Round Marker constructs no Brush Mirror option in the ordinary indirect path; copied sensor and axis flags are ignored. Painter symmetry configured by canvas resources remains unsupported; preset canvas flags do not prove it is disabled. Canvas transforms, cursor outline, direct fallback and native result remain unverified.','approximate'))
    if any(k in params for k in ('PressureScatter','ScatterSensor','ScatterUseCurve','ScatterUseSameCurve','ScatterValue','ScattercommonCurve','ScattercurveMode','CustomScatter','CurveScatter','Scattering/Amount','Scattering/AxisX','Scattering/AxisY')):
        notes.append(compatibility('nativeIgnored.roundMarkerScatter','Round Marker constructs no Scatter option; its scatter call is commented out in the indirect paint path; native195 host refresh remains nonpainting. Painter symmetry, canvas transforms, direct fallback and native result remain unverified.','approximate'))
    if (any(any(k in params for k in ('Pressure'+option,option+'Sensor',option+'UseCurve',option+'UseSameCurve',option+'Value',option+'commonCurve',option+'curveMode','Custom'+option,'Curve'+option)) for option in ignored_tip_options) or any(k in params for k in ('Sharpness/alignoutline','Sharpness/strength','Sharpness/softness'))):
        notes.append(compatibility('nativeIgnored.roundMarkerTipOptions','Round Marker draws circles directly and constructs no Ratio, Softness or Sharpness brush option in the ordinary indirect path. Canvas symmetry, outline, direct fallback and native result remain unverified.','approximate'))
    if any(k in params for k in ignored_texture_keys):
        notes.append(compatibility('nativeIgnored.roundMarkerTexture','Round Marker draws directly using KisMarkerPainter and constructs no Texture option in the ordinary indirect path; copied settings do not texture the dab. Painter symmetry from canvas resources remains unsupported; outline, host/direct fallback and native result remain unverified.','approximate'))
    if any(k in params for k in ignored_color_keys):
        notes.append(compatibility('nativeIgnored.roundMarkerHSV','Round Marker applies no h/s/v sensor option to its circle painter in the ordinary indirect path. Host paint-color selection, canvas symmetry, direct fallback and native result remain unverified.','approximate'))
    if any(k in params for k in ignored_darken_keys):
        notes.append(compatibility('nativeIgnored.roundMarkerDarken','Round Marker constructs no Darken sensor option for its circle painter in the ordinary indirect path. Host paint-color selection, canvas symmetry, direct fallback and native result remain unverified.','approximate'))
    if is_enabled(params.get('PressureSpacing')):
        notes.append(compatibility('roundMarkerSpacing','Authored spacing factor is applied to the native diameter/auto law; spacing update cadence and native pixels require comparison.','approximate'))
    return {'descriptor': finalize_identity(d, data),
            'name': root.get('name') or PurePosixPath(name).stem,
            'source': PurePosixPath(name).name,
            'sourceDefaults': {'sizePx': diameter, 'opacity': opacity, 'flow': 1},
            'warnings': [note['feature'] + ': ' + note['detail'] for note in notes],
            'compatibility': notes}
