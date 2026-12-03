"""Native-only whole Color Smudge lowering, original bytes own final identity."""
from native_timing195 import clock_enabled
import copy,io
import xml.etree.ElementTree as ET
from collections import ChainMap
from PIL import Image
from native_mask190 import png_preset,text_resource
from color_smudge193 import BLENDS,COMPONENT193,SMUDGE_MODES,REJECTED_MODES,OVER_FALLBACK,WASH_ONLY,validate_smudge193

def lower_smudge193(data,name,catalog,external,impl,options):
    from krita_import import xml,enabled,numeric,preset_preview,_qt_guard_text
    from independent_mask190 import COMPONENT190
    from texture_combinations191 import COMPONENT191
    from brush_contract import compatibility,finalize_identity
    image=Image.open(io.BytesIO(data));image.load();root=xml(image.info['preset']);params={p.get('name'):p.text or''for p in root.findall('param')}
    if root.get('paintopid')!='colorsmudge':raise ValueError('Smudge193 requires genuine native Color Smudge root')
    if clock_enabled(params,'MaskingBrush/Enabled'):raise ValueError('Smudge193 excludes new timer families and non-native dual')
    airbrush=any(clock_enabled(params, k)for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'))
    if numeric(params.get('SmudgeRateMode'),0)not in(0,1):raise ValueError('Unknown native Color Smudge strategy')
    raw_mode=params.get('CompositeOp','normal');composite=SMUDGE_MODES.get(raw_mode)
    erase_node=next((p for p in root.findall('param') if p.get('name')=='EraserMode'),None)
    erase_text=_qt_guard_text(erase_node)
    if erase_text is not None and erase_text.lower() not in ('','0','false','1','true'):raise ValueError('Unsupported Color Smudge EraserMode encoding')
    if enabled(erase_text)or enabled(params.get('Krita/erase')):composite='erase'
    if composite is None and raw_mode in REJECTED_MODES:raise ValueError('Unsupported native Color Smudge composite '+raw_mode+': '+REJECTED_MODES[raw_mode])
    if composite is None:raise ValueError('Unknown native Color Smudge composite: '+raw_mode)
    # KisBrushBasedPaintOpSettings::paintIncremental(): any present non-BUILDUP action is Wash.
    action_node=next((p for p in root.findall('param') if p.get('name')=='PaintOpAction'),None)
    from brush_numeric import qt_paintop_action
    wash=action_node is not None and qt_paintop_action(_qt_guard_text(action_node) or '',bytearray=action_node.get('type')=='bytearray')=='2'
    # Timed Wash has no legacy pigment form; the host timer wraps this whole role (lower_timing195).
    from native_timing195 import TIMING195
    if airbrush and not(wash and TIMING195.get()):raise ValueError('Smudge193 excludes new timer families and non-native dual')
    # Only the private bridge substitutes foreground composite with normal. It
    # is restored as FOREGROUND ONLY after the existing native strategy parser.
    values={**params,'CompositeOp':'normal','EraserMode':'false','Krita/erase':'false','FlowValue':'1','PressureFlow':'false','PressureSoftness':'false','PressureSharpness':'false','SoftnessValue':'1'}
    curve_node=next((p for p in root.findall('param') if p.get('name')=='SizeUseCurve'),None)
    size_curve=_qt_guard_text(curve_node)
    if size_curve is not None and size_curve.lower() in ('yes','no'):values['SizeUseCurve']='true'
    values.pop('PaintOpAction',None)
    resources=ChainMap({},external);definition=xml(values.get('brush_definition',''));text_warning=None
    if definition.get('type')=='kis_text_brush':
        definition,text_warning=text_resource(definition,resources);values['brush_definition']=ET.tostring(definition,encoding='unicode')
    node=copy.deepcopy(root)
    for p in list(node):
        if p.tag=='param':node.remove(p)
    for key,value in values.items():
        original=next((p for p in root.findall('param') if p.get('name')==key),None)
        attributes=dict(original.attrib) if original is not None else {'name':key}
        if key in ('CompositeOp','EraserMode','Krita/erase'):attributes.pop('type',None)
        if key=='SizeUseCurve' and size_curve is not None and size_curve.lower() in ('yes','no'):
            attributes.pop('type',None)
        if key=='brush_definition' and text_warning is not None:attributes.pop('type',None)
        ET.SubElement(node,'param',attributes).text=value
    preview=preset_preview(image);preset_name=root.get('name')or name;bridge=png_preset(node)
    del image,root,node,params,values,definition
    tokens=[(COMPONENT193,COMPONENT193.set(True)),(COMPONENT190,COMPONENT190.set(True)),(COMPONENT191,COMPONENT191.set(True))]
    try:result=impl(bridge,name,catalog,resources,0,**{**options,'timed_input':True,'_default_input_policy':None,'_allow_texture_material':True})
    finally:
        for variable,token in reversed(tokens):variable.reset(token)
    d=result['descriptor'];d['version']=193;m=d.get('mixer',{});b=d['behavior']
    if m.get('source')not in('previousCanvas','projectionCanvas'):raise ValueError('Smudge193 missing actual canvas strategy')
    m['colorRateComposite']=composite;b['rendering']['blendMode']='normal';b['rendering']['accumulation']='directOver'
    if composite in WASH_ONLY and not wash:raise ValueError('Unsupported native Color Smudge Build-up composite '+raw_mode+': modulo/SAI/greater/dissolve are not GenericSC foreground ops')
    if wash:
        # KisPainterBasedStrokeStrategy drops the interstroke factory for indirect strokes,
        # so KisColorSmudgeStrategyLightness has no overlay device to read (null in Krita).
        if'material'in d['tip']or'paintThickness'in m:raise ValueError('Saved Color Smudge Wash with Lightness has no interstroke data in Krita')
        # Colour rate uses the indirect painter op; the preset op (eraser included) merges the stroke.
        m['colorRateComposite']='alphaDarken';b['rendering']['accumulation']='alphaDarken'
        if composite in BLENDS:b['rendering']['blendMode']=composite
        else:m['washComposite']=composite
    if composite=='erase'and not wash:b['erase']=True
    b.setdefault('strokeInput',{'version':1,'initialDirection':'cursorHistory'})
    d['flow']=1;d['flowPer']='stamp';d['flowByPressure']=[[0,1],[1,1]]
    for field in('dynamics','modulations'):
        if field in b:
            for target in('flow','softness','sharpness'):b[field].pop(target,None)
            if not b[field]:b.pop(field)
    for ignored in('softness','falloff'):b.pop(ignored,None)
    validate_smudge193(d)
    from krita_tilt215 import upgrade_smudge193
    if upgrade_smudge193(d):
        validate_smudge193(d)
        result['compatibility'].append(compatibility('smudgeTilt193','Krita tilt normalization is retained in the native Color Smudge193 renderer; input-device and raster differences require comparison.'))
    bad=[n['feature']for n in result['compatibility']if n['status']=='unsupported']
    if bad:raise ValueError('Unlowered native Smudge193 settings: '+', '.join(bad))
    result['compatibility'].append(compatibility('colorSmudge193','Whole native Color Smudge keeps existing legacy/modern/unshaded-height feedback. Captured composite applies only to foreground Color Rate; final transfer is unchanged. Native Pixel Flow/Softness/Sharpness are ignored. Original tip geometry, per-request selectors and captured source inputs remain independent. Qt/ICC/U8/native RNG identity is not claimed.','supported'))
    if wash:
        result['compatibility'].append(compatibility('colorSmudgePaintingMode','Saved Wash: dabs smudge an empty stroke-local scratch with alpha-darken colour rate and unit dab opacity; the scratch is merged once with the preset composite and opacity, as Krita does.','supported'))
    if raw_mode in OVER_FALLBACK and composite=='normal':
        result['compatibility'].append(compatibility('smudgeOverFallback','Krita does not register '+raw_mode+' for RGBA8; KoColorSpace::compositeOp() falls back to Normal (OVER), as here.','supported'))
    if composite in WASH_ONLY:
        result['compatibility'].append(compatibility('smudgeWashMerge','Wash merges the smudge scratch with the existing '+composite+' Pixel composite; native integer rounding'+(' and dissolve RNG' if composite=='dissolve' else '')+' identity is not claimed.'))
    if composite=='parallel':
        result['compatibility'].append(compatibility('smudgeParallel','Parallel foreground uses the harmonic-mean blend in the existing shader; native integer rounding and colour-space identity are not claimed.'))
    if 'sourceGeometry'in d['tip']:
        result['compatibility'].append(compatibility('smudgeStaticGeometry193','Original static bitmap width/height and native square padding are retained as explicit geometry; no animation or descriptor proxy.','supported'))
        result['compatibility'].append(compatibility('smudgeStaticResampling193','Static raw coverage/pigment uses the common native-geometry sampler. Native Qt integer pyramid/filter/subpixel pixel identity is not claimed.'))
    if text_warning:result['compatibility'].append(compatibility('smudgeText193',text_warning))
    result['warnings']=[n['feature']+': '+n['detail']for n in result['compatibility']if n['status']!='supported']
    result.update(preview=preview,name=preset_name);finalize_identity(d,data);return result
