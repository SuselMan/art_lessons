"""Current-data deformation through the shared canvas sampling contract."""
from native_timing195 import clock_enabled,TIMING195,_native_bool
import io,math
import xml.etree.ElementTree as ET
from PIL import Image,PngImagePlugin
from brush_contract import finalize_identity,compatibility
from color_smudge193 import BLENDS, NATIVE_MODES
from krita_experiment import EXPERIMENT_RGB_MODES

DEFORM_COMPOSITES = frozenset(BLENDS[1:]) | frozenset(
    mode for mode in EXPERIMENT_RGB_MODES.values() if mode not in ('normal', 'pixelCopy')
)


def deform_preset(data,root,params,name,catalog,external,*,timed_input=False,root_brush=True,native_clock=False,source_clock=False):
    from krita_import import preset,enabled,numeric
    def number(key,default,lo,hi):
        value=numeric(params.get(key),default)
        if not math.isfinite(value)or not lo<=value<=hi:raise ValueError('Deform setting outside bounded range: '+key)
        return value
    diameter=number('Brush/diameter',20,1,1000);scale=number('Brush/scale',1,.01,10);aspect=number('Brush/aspect',1,.01,2)
    # Krita bd6e8d0, kis_deform_paintop.cpp: constructor spacing uses
    # unscaled diameter. Grafetto stores diameter * scale as the brush size.
    spacing=number('Brush/spacing',.3,.001,10)/(2*scale)
    wide_spacing=spacing>100
    composite=params.get('CompositeOp','normal' if wide_spacing else 'copy')
    erase=(_native_bool(params,'EraserMode') or composite=='erase')
    if wide_spacing and (spacing>500 or not root_brush or _native_bool(params,'MaskingBrush/Enabled')):
        raise ValueError('Deform wide spacing requires a root brush without an independent mask')
    if wide_spacing and _native_bool(params,'Krita/erase') and not erase:
        raise ValueError('Legacy Krita/erase alone does not establish native Deform erase')
    if erase and (not root_brush or _native_bool(params,'MaskingBrush/Enabled')):
        raise ValueError('Deform erase requires a root brush without an independent mask')
    blend=EXPERIMENT_RGB_MODES.get(composite, NATIVE_MODES.get(composite))
    if not erase and composite not in ('copy','normal') and blend not in DEFORM_COMPOSITES:
        raise ValueError('Unsupported Deform composition: '+composite)
    old_data=_native_bool(params,'Deform/useOldData') if wide_spacing else enabled(params.get('Deform/useOldData'))
    timer=clock_enabled(params, 'PaintOpSettings/isAirbrushing')
    if timer or not native_clock and clock_enabled(params,'AirbrushOption/isAirbrushing'):
        if not timed_input:raise ValueError('Deform timed input requires closed160 opt-in')
        ignore_spacing=(_native_bool(params,'PaintOpSettings/ignoreSpacing') if wide_spacing else enabled(params.get('PaintOpSettings/ignoreSpacing')))
        if not timer or not old_data or ignore_spacing or (not erase and enabled(params.get('Krita/erase'))):raise ValueError('Deform160 requires static canonical checked timer and OLD source')
        from native_pressure_rate import native_pressure_rate
        timing=native_pressure_rate(params)
    mode=number('Deform/deformAction',1,1,8)
    if mode!=int(mode):raise ValueError('Deform mode must be integer')
    angle=number('Brush/rotation',0,-360,360)
    angle_rad=math.radians(angle)
    # Only a single scaling sensor (pressure or the stroke clock) and the checked
    # constant case have a proven mapping from common Pixel angles to Deform's degree-path input.
    # Drawing-angle/absolute and additive sensors differ by a half-turn after
    # normalization; reject them instead of silently using Pixel geometry.
    raw_rotation=params.get('PressureRotation','false')
    if not isinstance(raw_rotation,str) or raw_rotation.lower() not in ('true','false','1','0'):
        raise ValueError('Unsupported noncanonical Deform PressureRotation')
    if enabled(raw_rotation):
        use_curve=params.get('RotationUseCurve','true')
        if not isinstance(use_curve,str) or use_curve.lower() not in ('true','false','1','0'):
            raise ValueError('Unsupported noncanonical Deform RotationUseCurve')
        if enabled(use_curve):
            from krita_import import xml
            sensor=xml(params.get('RotationSensor') or '<params id="pressure"/>')
            # Pen twist is additive in Rotation; only scaling sensors share the proven mapping.
            if sensor.get('id') not in ('pressure','time','pressurein','perspective','tangentialpressure') or list(sensor.findall('ChildSensor')):
                raise ValueError('Deform dynamic Rotation supports only a single scaling sensor')
            if numeric(params.get('RotationcurveMode'),0)!=0:
                raise ValueError('Deform dynamic Rotation supports only product curve mode')
    transformed=ET.fromstring(ET.tostring(root));transformed.set('paintopid','paintbrush')
    for node in list(transformed):
        if erase and node.get('name') in ('EraserMode','Krita/erase'):
            transformed.remove(node)
            continue
        # Host settings were consumed on the original KPP. Pixel has no role
        # in Deform timing and must not decode their source bytes a second time.
        if (node.get('name')=='Deform/useMovementPaint' or
                native_clock and node.get('name')=='AirbrushOption/isAirbrushing' or
                TIMING195.get() and node.get('name')=='PaintOpSettings/isAirbrushing'):
            transformed.remove(node)
            continue
        if node.get('name')=='PressureRate':
            node.attrib.pop('type',None);node.text='false'
        if node.get('name')in('brush_definition','CompositeOp','PaintOpAction','paintop')or(timer and node.get('name')in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')):transformed.remove(node)
    ET.SubElement(transformed,'param',name='CompositeOp').text='normal'
    ET.SubElement(transformed,'param',name='PaintOpAction').text='1'
    ET.SubElement(transformed,'param',name='brush_definition').text=f'<Brush type="auto_brush" spacing="0.1" angle="{angle_rad}"><MaskGenerator type="circle" ratio="1" hfade="1" vfade="1" diameter="{diameter*scale}"/></Brush>'
    im=Image.open(io.BytesIO(data));im.load();meta=PngImagePlugin.PngInfo();meta.add_text('preset',ET.tostring(transformed,encoding='unicode'));out=io.BytesIO();im.save(out,format='PNG',pnginfo=meta,icc_profile=im.info.get('icc_profile') if isinstance(im.info.get('icc_profile'),bytes) else None)
    result=preset(out.getvalue(),name,catalog,external,timed_input=timer or source_clock,_allow_texture_material=False,_adapter_private=True);d=result['descriptor']
    d.update(version=214 if wide_spacing else 51,model='mixer',category='wet',paperInteraction=0,flow=1)
    d['flowByPressure']=[[0,1],[1,1]]
    d['tip'].pop('profile',None);d['tip']['kind']='round'
    for key in ('scatter','texture','wet'):d.pop(key,None)
    d['mixer']={'load':0,'initialLoad':0,'pickup':1,'strength':1,'source':'previousCanvas','smearAlpha':not erase and composite=='copy'}
    b=d['behavior'];b['spacing']={'mode':'diameter','coefficient':spacing,'isotropic':True}
    if erase:b['erase']=True
    if enabled(raw_rotation) and enabled(params.get('RotationUseCurve','true')):
        rotation=b.get('rotation',{});composition=rotation.get('composition',{})
        scaling=composition.get('scaling',[])
        if rotation.get('follow')!=0 or rotation.get('random')!='none' or composition.get('additive')!=[] or len(scaling)!=1 or scaling[0].get('control') not in ('pressure','time','pressureIn','perspective','tangentialPressure') or composition.get('absolute') is not None:
            raise ValueError('Deform pressure Rotation was not captured in the supported scope')
    b['rendering']={'mode':'buildUp','blendMode':'normal','accumulation':'directOver','wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'}
    d['deform']={'version':1,'mode':int(mode),'amount':number('Deform/deformAmount',.2,0,1),'counter':enabled(params.get('Deform/useCounter')),'bilinear':enabled(params.get('Deform/bilinear')),'density':min(1,number('Brush/density',1,0,100)),'jitter':number('Brush/jitterMovement',0,0,10)if enabled(params.get('Brush/jitterMovementEnabled'))else 0,'baseScale':scale}
    if not erase and blend in DEFORM_COMPOSITES:d['deform']['composite']=blend
    if aspect!=1:d['deform']['nativeAspect']=aspect
    # Deform adds RotationOption's normalized radians to the degree-valued
    # static rotation before QTransform interprets the sum as degrees.
    if enabled(params.get('PressureRotation')):
        d['deform']['rotationBase']=-angle_rad
        if not enabled(params.get('RotationUseCurve','true')):d['deform']['rotationConstant']=True
    if old_data:
        d['version']=214 if wide_spacing else 145
        d['deform']['sourcePolicy']='canonical-begin-v1'
    if timer:
        from deform_timer160 import deform_timer160_scope
        d['version']=270 if wide_spacing else 165 if 'rateDynamics'in timing else 160;b['timing']=timing
        if not deform_timer160_scope(d):raise ValueError('Deform160 outside closed root scope')
    if not old_data and not timer and not wide_spacing and not erase and not TIMING195.get():
        from krita_tilt215 import upgrade_tilt215
        if upgrade_tilt215(d):
            result['compatibility'].append(compatibility('deformTilt215','Krita axis tilt normalization is retained for size, opacity and rotation scaling; native device input and rendered strokes require comparison.'))
    result['sourceDefaults']={'sizePx':diameter*scale,'opacity':d['opacity'],'flow':1}
    note=compatibility('deform','Squared elliptical distance, Grow/Shrink, swirl, Move, lenses, colour displacement and COPY transparency retained. Current pre-request source only. Sampling capped at512px and2048 world pixels; singular/oversized requests skipped. Native rounding, density RNG and rotation details differ. Frozen transaction source and timers rejected.')
    if old_data:
        note=compatibility('deform','Frozen canonical stroke-BEGIN source. Current destination COPY/OVER remains per request. Sampling capped at512px and2048 world pixels; singular/oversized requests skipped. Native rounding, density RNG and rotation details remain functionally qualified; timers rejected.')
    if timer:note=compatibility('deformTimer160','Existing canonical-BEGIN OLD source; static native Airbrush uses common81 F64 author distance/time requests and constructor spacing independent of pressure Size. Moving and stationary requests share accumulators; replay never retimes. Native RNG/U8 identity remains qualified.','supported')
    if timer and 'rateDynamics' in timing:note=compatibility('deformRate165','Checked native Rate pressure/off factors and strength modulate existing81 time interval only; native constructor spacing/fixed baseScale and canonical OLD145 source remain. Movement and time share accumulators; factor0 suspends time without disabling distance requests. Recorded F64 events replay without retiming, no fuzzy/combined sensors/native pixel identity.','supported')
    if wide_spacing and not timer:
        from deform_wide214 import deform_wide214_scope
        if not deform_wide214_scope(d):raise ValueError('Deform214 outside closed wide-spacing scope')
        note=compatibility('deformWideSpacing214','Native constructor spacing is retained for bounded large spacing/scale ratios, including the diameter<=2 fallback. Current or canonical-BEGIN source, untimed root only; native pixel/LOD identity remains qualified.')
    if wide_spacing and (timer or TIMING195.get()):
        note=compatibility('deformWideTimedSpacing','Native constructor spacing is independent of scale and pressure Size. The existing timer schedules requests with the retained current or canonical-BEGIN source. Native pixel, RNG and LOD identity remain qualified.')
    result['compatibility']=[n for n in result['compatibility']if n['feature']not in ('kritaEngine','standardMaskProfile','autoSpacing')]+[note]
    if erase:result['compatibility'].append(compatibility('deformErase','Native EraserMode or erase composition uses sampled source alpha, the Deform mask and opacity to erase the current destination. Quantization and RNG remain approximate.'))
    if enabled(raw_rotation):result['compatibility'].append(compatibility('deformRotation','Single pressure, time or constant Rotation uses the native degree path; canvas rotation and mirrored-canvas input have not been matched to Krita.'))
    if not timer and enabled(params.get('PressureRate')):result['compatibility'].append(compatibility('ignoredInactiveRate','Krita uses Rate only when native airbrushing is enabled.','supported'))
    result['warnings']=[n['feature']+': '+n['detail']for n in result['compatibility']if n['status']!='supported']
    result['descriptor']=finalize_identity(d,data)
    return result
