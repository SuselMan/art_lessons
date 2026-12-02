"""Mask-derived persistent Bristle hairs; native option names are preserved.

Soaking is staged behind the canonical-BEGIN139 palette contract. No per-frame or per-tile random selection.
"""
from native_timing195 import clock_enabled,TIMING195,_native_bool
import io,math,re
import xml.etree.ElementTree as ET
from PIL import Image,PngImagePlugin
from brush_contract import finalize_identity,compatibility


def _density_draws():
    """KisRandomSource(0), Boost taus88, normalized on both endpoints."""
    a, b, c = 2, 8, 16
    u32 = 0xffffffff
    while True:
        a = (((a & 0xfffffffe) << 12) & u32) ^ ((((a << 13) ^ a) & u32) >> 19)
        b = (((b & 0xfffffff8) << 4) & u32) ^ ((((b << 2) ^ b) & u32) >> 25)
        c = (((c & 0xfffffff0) << 17) & u32) ^ ((((c << 3) ^ c) & u32) >> 11)
        yield (a ^ b ^ c) / u32


def valid_bristle_composite(value):
    from krita_experiment import EXPERIMENT_RGB_MODES, BLENDS
    return isinstance(value,str) and value!='normal' and (value in BLENDS or value in EXPERIMENT_RGB_MODES.values())

def bristle_preset(data,root,params,name,catalog,external,*,_allow_initialization=True,source_clock=False):
    from krita_import import preset,enabled,numeric,_qt_guard_text
    if type(_allow_initialization)is not bool:raise ValueError('Private Bristle initialization origin must be boolean')
    from brush_numeric import qt_paintop_action,qt_text_int
    action_node=next((p for p in root.findall('param') if p.get('name')=='PaintOpAction'),None)
    if action_node is not None:
        action=qt_paintop_action(_qt_guard_text(action_node),bytearray=action_node.get('type')=='bytearray')
        params={**params,'PaintOpAction':action}
    ink_enabled=_native_bool(params,'HairyInk/enabled')
    soak=ink_enabled and _native_bool(params,'HairyInk/soak')
    if soak and(enabled(params.get('Krita/erase'))or enabled(params.get('EraserMode'))or any(clock_enabled(params, k)for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'))):raise ValueError('Bristle Soak139 requires non-eraser input and the native host clock for airbrushing')
    if clock_enabled(params, 'PaintOpSettings/isAirbrushing'):raise ValueError('Bristle timed input is not implemented')
    erase_node=next((p for p in root.findall('param') if p.get('name')=='EraserMode'),None)
    erase_text=_qt_guard_text(erase_node)
    if erase_text is not None and erase_text.lower() not in ('','0','false','1','true'):
        raise ValueError('Unsupported Bristle EraserMode encoding')
    erase_flag=enabled(erase_text)
    from krita_experiment import EXPERIMENT_RGB_MODES, NATIVE_MODES
    operation=params.get('CompositeOp','normal')
    erase=erase_flag or NATIVE_MODES.get(operation)=='erase'
    composite=None if erase or operation=='normal' else EXPERIMENT_RGB_MODES.get(operation,NATIVE_MODES.get(operation))
    if not erase and operation!='normal' and not valid_bristle_composite(composite):raise ValueError('Unsupported Bristle composite: '+operation)
    if composite and (not _allow_initialization or enabled(params.get('MaskingBrush/Enabled'))):raise ValueError('Bristle composite requires an unmasked root preset')
    wash=params.get('PaintOpAction','1')=='2'
    # Wash erase merges the hair request with the eraser op; native195 owns the Wash timer.
    timer_keys=('AirbrushOption/isAirbrushing',) if wash and TIMING195.get() else ('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')
    if erase and (params.get('PaintOpAction','1') not in ('1','2') or any(str(params.get(k,'')).lower() not in ('','0','false') for k in ('HairyInk/enabled','MaskingBrush/Enabled','Krita/erase')+timer_keys)):raise ValueError('Bristle Erase226 requires ordinary unmasked root without ink')
    aa=enabled(params.get('HairyBristle/antialias'));compositing=enabled(params.get('HairyBristle/useCompositing'))
    transformed=ET.fromstring(ET.tostring(root));transformed.set('paintopid','paintbrush')
    from native_ignored_options import strip_unused_native_flow,strip_unused_native_mirror
    ignored_flow=strip_unused_native_flow(transformed)
    ignored_mirror=strip_unused_native_mirror(transformed)
    for node in transformed.findall('param'):
        if node.get('name')=='PaintOpAction':node.attrib.pop('type',None);node.text='1'
        if (erase or composite) and node.get('name')=='CompositeOp':node.attrib.pop('type',None);node.text='normal'
        if erase and node.get('name')=='EraserMode':node.attrib.pop('type',None);node.text='false'
    im=Image.open(io.BytesIO(data));im.load();meta=PngImagePlugin.PngInfo();meta.add_text('preset',ET.tostring(transformed,encoding='unicode'));out=io.BytesIO();im.save(out,format='PNG',pnginfo=meta,icc_profile=im.info.get('icc_profile') if isinstance(im.info.get('icc_profile'),bytes) else None)
    original_source={}
    result=preset(out.getvalue(),name,catalog,external,timed_input=source_clock,_allow_texture_material=False,_adapter_private=True,_bristle_source_capture=original_source);d=result['descriptor'];tip=d['tip']
    side=max(1,round(result['sourceDefaults']['sizePx']))
    if side>256:raise ValueError('Bristle initialization mask exceeds256px')
    rgb=None
    if tip['kind']=='bitmap':
        asset=catalog.assets[tip['mask']]
        bounds=tip['maskBounds']
        def source_plane(asset_id):
            plane=catalog.assets[asset_id]
            image=Image.frombytes('L',(plane['size'],plane['size']),(catalog.output/plane['file']).read_bytes())
            x,y,w,h=(bounds[k] for k in ('x','y','width','height'))
            return image.crop((round(x*image.width),round(y*image.height),round((x+w)*image.width),round((y+h)*image.height))).resize((side,side),Image.Resampling.LANCZOS)
        mask=source_plane(tip['mask'])
        color_tip=tip.get('color')
        if color_tip and not soak:
            if 'planes' not in color_tip:raise ValueError('Bristle initialization requires foreground mask or original RGB ImageStamp')
            rgb=Image.merge('RGB',tuple(source_plane(channel) for channel in color_tip['planes']))
    else:
        from bristle_procedural import standard_circle
        definition=ET.fromstring(params.get('brush_definition',''))
        if definition.get('type')!='auto_brush':raise ValueError('Bristle requires a bitmap or supported procedural tip')
        mask=standard_circle(definition,side)
        result['compatibility']=[n for n in result['compatibility'] if n['feature'] not in ('autoBrush','autoMaskNoise','standardMaskProfile','autoSpikes')]
        result['compatibility'].append(compatibility('bristleProceduralSource','Standard circular or rectangular procedural source rasterized at authored size and angle with deterministic per-pixel density and attenuation; Krita random sequence and raster rounding may differ.'))
    density=numeric(params.get('HairyBristle/density'),100)/100
    if not math.isfinite(density) or not 0<=density<=1:raise ValueError('Bristle density outside0..100')
    mask_side=mask.width
    expansion=mask_side/side
    if expansion!=1 and ink_enabled and mask_side>256:raise ValueError('Expanded rotated Bristle ink initialization exceeds256px')
    draws = _density_draws()
    hairs=[]
    hair_rgb=[]
    for yy in range(mask_side):
        for xx in range(mask_side):
            alpha=mask.getpixel((xx,yy))/255
            if alpha > 0 and (density == 1 or next(draws) <= density):
                if rgb is not None:hair_rgb.append(list(rgb.getpixel((xx,yy))))
                hairs.append([(xx-mask_side//2)/mask_side,(yy-mask_side//2)/mask_side,alpha])
    population_limit=4096 if ink_enabled else 8192
    if len(hairs)>population_limit:raise ValueError(f'Bristle population exceeds {population_limit}; reduce source mask/density')
    if not hairs:
        empty_supported = (
            density < 1 and _allow_initialization and not TIMING195.get() and not ink_enabled
            and params.get('PaintOpAction','1') == '1' and not erase
            and not any(clock_enabled(params,k) for k in ('MaskingBrush/Enabled','Krita/erase','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'))
        )
        if not empty_supported:raise ValueError('Empty Bristle population requires sampled ordinary unmasked Build-up without ink, erase or timer')
    if density < 1:
        result['compatibility'].append(compatibility('bristleDensity','The imported alpha grid is scanned in row order with the native seed-zero Taus88 stream and inclusive density comparison. Selected hairs are stored in the descriptor.','supported'))
    def number(key,default,lo,hi):
        v=numeric(params.get('HairyBristle/'+key),default)
        if not math.isfinite(v) or not lo<=v<=hi:raise ValueError('Bristle setting outside bounded range: '+key)
        return v
    d['version']=66 if not aa and not compositing else 45;d['tip']={'kind':'round','hardness':1,'aspect':1,'rotation':'fixed','angle':0}
    for key in ('scatter','texture','wet'):d.pop(key,None)
    for key in ('scatter','spacing'):d['behavior'].pop(key,None)
    d['behavior']['rendering']={'mode':'buildUp','blendMode':'normal','accumulation':'directOver','wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'}
    authored_scale=number('scale',2,-10,10)
    effective_scale=authored_scale*expansion
    # Normalized rotated masks span ceil(side * extent), at most twice side.
    split_expansion=ink_enabled and abs(effective_scale)>10
    if split_expansion:effective_scale=authored_scale
    if not -10<=effective_scale<=10:raise ValueError('Expanded Bristle scale outside bounded range')
    d['bristle']={'version':1,'hairs':hairs,'scale':effective_scale,'shear':number('shear',0,-10,10),'random':number('random',2,-100,100)/expansion,'mousePressure':enabled(params.get('HairyBristle/useMousePressure')),'threshold':enabled(params.get('HairyBristle/threshold')),'connected':enabled(params.get('HairyBristle/isConnected')),'antialias':aa,'compositing':compositing}
    if composite:d['bristle']['composite']=composite
    if rgb is not None:d['bristle']['hairRgb']=hair_rgb
    if d['bristle']['random']:
        d['bristle']['geometryPolicy']='native-jitter-v1'
    if ink_enabled:
        if split_expansion:d['bristle']['maskExpansion']=expansion
        from curve_transfer import native_transfer
        import struct
        amount=numeric(params.get('HairyInk/inkAmount'),1024)
        if not math.isfinite(amount) or amount!=int(amount) or not 2<=amount<=65536:
            raise ValueError('Bristle ink amount outside bounded2..65536')
        amount=int(amount)
        curve=native_transfer(params.get('HairyInk/inkDepletionCurve','0,0;1,1;'),amount)
        samples=curve['samples'] if isinstance(curve,dict) else [i/(amount-1) for i in range(amount)]
        use_weights=_native_bool(params,'HairyInk/useWeights')
        ignored_weights=[]
        def ink_number(key,default,lo,hi):
            node=next((p for p in reversed(root.findall('param')) if p.get('name')=='HairyInk/'+key),None)
            if use_weights and node is not None:
                text=_qt_guard_text(node) or ''
                bytearray=node.get('type')=='bytearray'
                value=qt_text_int(text.split('\0',1)[0] if bytearray else text,bytearray=bytearray)
            else:
                value=numeric(params.get('HairyInk/'+key),default)
            if not math.isfinite(value):raise ValueError('Bristle ink setting outside bounded range: '+key)
            if not lo<=value<=hi:
                if use_weights:raise ValueError('Bristle ink setting outside bounded range: '+key)
                # Native unweighted ink never reads these values. Preserve
                # existing in-range descriptors, normalize only ignored values
                # that the portable contract cannot represent.
                ignored_weights.append(key)
                return default
            return value
        d['version']=72
        d['bristle']['version']=2
        d['bristle']['ink']={'depletion':[struct.unpack('f',struct.pack('f',v))[0] for v in samples],
            'useOpacity':('HairyInk/useOpacity' not in params or _native_bool(params,'HairyInk/useOpacity')),'useSaturation':_native_bool(params,'HairyInk/useSaturation'),
            'useWeights':use_weights,
            'pressureWeight':ink_number('pressureWeights',50,0,100)/100,
            'bristleLengthWeight':ink_number('bristleLengthWeights',50,0,100)/100,
            'bristleInkAmountWeight':ink_number('bristleInkAmountWeight',50,0,100)/100,
            'inkDepletionWeight':ink_number('inkDepletionWeight',50,0,100)}
        if use_weights:
            ink=d['bristle']['ink']
            for key in ('pressureWeight','bristleLengthWeight','bristleInkAmountWeight'):
                ink[key]=math.trunc(ink[key])
            result['compatibility'].append(compatibility('bristleNativeWeightedIntegers','Native weighted Bristle stores the first three integer percentages divided by100 in unsigned integer fields; the retained values are truncated before opacity and saturation.','supported'))
        if ignored_weights:
            result['compatibility'].append(compatibility('nativeIgnored.bristleWeights','Disabled native ink weights outside portable bounds are ignored and normalized: '+', '.join(ignored_weights)+'.','supported'))
    if ink_enabled and d['bristle']['ink']['useSaturation']:
        from captured_bristle import install_bristle
        lookup,_quality=install_bristle(d['bristle']['ink'],catalog)
        d['version']=93;d['bristle']['saturationLookup']=lookup
    if soak:
        from bristle_soak139 import bristle_soak139_scope
        dynamic_angle=d.get('behavior',{}).get('dynamics',{}).get('angle')
        d['version']=205 if dynamic_angle else 139;d['bristle']['soak']={'sourcePolicy':'canonical-begin-v1','initialSide':mask_side}
        if not dynamic_angle and density==1 and side<=64 and expansion==1:
            d['version']=140;d['bristle']['soak']['resizePolicy']='mask-population-v1'
        if not bristle_soak139_scope(d):raise ValueError('Bristle Soak139 requires closed root canonical-BEGIN ink palette scope')
    ignored={'gihSelection','gihFrameCount','kritaEngine','autoSpacing'}
    result['compatibility']=[n for n in result['compatibility']if n['feature']not in ignored]
    result['compatibility'].append(compatibility('bristle','Mask-derived fixed hairs, pressure contact, shear, jitter, mouse pressure and connected paths retained. Initialization uses the first pipe frame and deterministic Grafetto population; GPU capsule coverage/additive AA differs from native per-pixel DDA/Wu. Aliased maximum-alpha preserves the whole winning pigment via batched depth ranking; Opacity depletion uses persistent per-hair counters and a bounded GPU curve; saturation/soaking remain rejected.'))
    if d['bristle']['random']<0:
        result['compatibility'].append(compatibility('bristleSignedRandom','Signed jitter uses two sequential Taus88 samples per selected hair before pressure contact; source-pixel offset scales with the captured Size response.'))
    if ink_enabled and d['bristle']['ink']['useSaturation']:
        result['compatibility']=[dict(n,detail=n['detail'].replace('saturation/soaking remain rejected.','Saturation uses a compiled functional lookup; soaking remains rejected.'))if n['feature']=='bristle'else n for n in result['compatibility']]
        result['compatibility'].append(compatibility('bristleSaturation','Immutable profile compiled once into a trusted bounded CAS lookup. Functional clamped HSL interval transfer; deterministic quality-screen evidence is not a native RGB8/ICC identity or universal error bound. Canvas soaking remains unsupported.'))
    if composite:
        result['compatibility'].append(compatibility('bristleComposite','Selected canvas composite is applied per hair-line request in Build-up or once against the original layer in Wash. Transparent-source operators use an extent aligned to native 64-pixel cells; boundary coverage follows the retained hair raster.','supported'))
    if ignored_flow:result['compatibility'].append(compatibility('ignoredNativeFlow','This native paintop evaluates Opacity, not Flow. Unused captured Flow settings do not affect rendering.','supported'))
    if ignored_mirror:result['compatibility'].append(compatibility('ignoredNativeMirror','This native paintop does not connect the brush Mirror option to its rendering path. Captured unused Brush Mirror settings do not change rendering; canvas symmetry is separate.','supported'))
    result['warnings']=[n['feature']+': '+n['detail']for n in result['compatibility']if n['status']!='supported']
    # Private Pixel conversion still handles initialization only; native Wash is
    # admitted late on the completed genuine Bristle descriptor, never on a child.
    if params.get('PaintOpAction','1')=='2':
        from bristle_wash135 import bristle_wash135_scope
        d['version']=281 if erase or ink_enabled or not aa or effective_scale<0 or len(hairs)>4096 else 203 if compositing else 135;d['behavior']['rendering']['accumulation']='alphaDarken'
        if erase:d['behavior']['erase']=True
        if enabled(params.get('Krita/erase'))or not bristle_wash135_scope(d):raise ValueError('Bristle Wash requires supported root request geometry and controls')
        result['compatibility'].append(compatibility('bristleWash','One hair-line request is transferred through common creamy Wash with the selected per-hair composition; captured external stroke opacity is applied once. Hair geometry/seed and first-anchor policy are unchanged; capsule coverage is a functional approximation to native Wu/DDA.'))
        result['warnings']=[n['feature']+': '+n['detail']for n in result['compatibility']if n['status']!='supported']
    if soak:
        result['compatibility']=[dict(n,detail=n['detail'].replace('saturation/soaking remain rejected.','Saturation requires its trusted compiled lookup. Soaking uses canonical-BEGIN source palette.').replace('soaking remains rejected.','Soaking uses canonical-BEGIN source palette.').replace('Canvas soaking remains unsupported.','Canvas soaking uses canonical-BEGIN source palette.'))if n['feature']in('bristle','bristleSaturation')else n for n in result['compatibility']]
        result['compatibility'].append(compatibility('bristleSoak','All hair colors sampled once before the first line writes, from canonical-BEGIN active-layer old pixels at nearest-integer initialization coordinates. Source alpha is retained unless opacity depletion replaces it; palette is rebuilt by full BEGIN replay. Functional canonical concurrency, color-space and raster behavior are not native pixel identity.'))
        if d['bristle']['soak'].get('resizePolicy')=='mask-population-v1':
            result['compatibility'].append(compatibility('bristleResize','Complete initialization alpha grid retained: captured sourceSize1..64 rebuilds a dense mask population once per gesture using deterministic bilinear pixel-center/clamped-edge/U8 filtering; pressure and Bristle Scale transform this population afterwards. Native Qt filtering bytes are not identical.'))
        else:
            result['compatibility'].append(compatibility('bristleResize','This Soak preset keeps legacy139 fixed imported hairs: density below100% or initialization side above64 is outside the mask-population resize policy. Toolbar resizing stretches existing hairs; native reinitialization population differs.'))
        result['warnings']=[n['feature']+': '+n['detail']for n in result['compatibility']if n['status']!='supported']
    if not ink_enabled:
        if _allow_initialization and rgb is None and not erase and expansion==1 and density==1 and params.get('PaintOpAction','1')=='1':
            from bristle_soak139 import bristle_resize141_scope
            candidate={**d,'version':141,'bristle':{**d['bristle'],'initialization':{'sourceSide':side,'resizePolicy':'mask-population-v1'}}}
            if not enabled(params.get('Krita/erase'))and not enabled(params.get('EraserMode'))and bristle_resize141_scope(candidate):
                # Original CAS alpha is the initialization authority; saved GUI
                # size only controls legacy hairs, never this source domain.
                if original_source and 2<=asset['size']<=1024:
                    width,height=original_source['width'],original_source['height'];angle=-original_source['angle']
                    quarter=round(angle/(math.pi/2))
                    if abs(angle-quarter*math.pi/2)<=1e-5:
                        rotation=([65536,0],[0,65536],[-65536,0],[0,-65536])[quarter%4]
                    else:rotation=[round(math.cos(angle)*65536),round(math.sin(angle)*65536)]
                    candidate['version']=144 if candidate['bristle']['antialias']and candidate['bristle']['compositing']else 143
                    candidate['bristle']['initialization']={'resizePolicy':'source-area143-v1','sourceSide':asset['size'],'sourceMask':tip['mask'],'sourceBounds':{'x':(asset['size']-width)//2,'y':(asset['size']-height)//2,'width':width,'height':height},'rotation':list(rotation)}
                    result['compatibility'].append(compatibility('bristleSource','Original padded alpha CAS and image footprint/angle retained until captured GUI size; area resize preserves aspect before bounded Q16 rotation. '+('Fast capsule raster retained; 'if candidate['version']==143 else'Versioned raster retained; ')+'no alpha boost or native Qt pixel identity claim.'))
                if candidate['version']==144:
                    result['compatibility'].append(compatibility('bristleRaster','Original source mask with native major-axis bilinear U8 point coverage and bounded oriented segment mesh; historical142 keeps its original full-AABB mesh. Request opacity remains applied once.'))
                d=candidate
                result['compatibility'].append(compatibility('bristleInitialization','Original source-area143 initialization is retained when available; otherwise legacy141 saved-size grid is rebuilt. Recorded sourceSize1..64 fixes population at BEGIN; pressure and Bristle Scale act afterwards. Native filtering/raster bytes may differ.'))
            else:
                result['compatibility'].append(compatibility('bristleInitialization','Legacy fixed imported hairs retained: this ordinary preset is outside the closed141 no-ink initialization scope. Toolbar resizing stretches existing hairs.'))
        else:
            result['compatibility'].append(compatibility('bristleInitialization','Legacy fixed imported hairs retained: non-full density, masking/private origin or Wash is outside ordinary141 initialization. Toolbar resizing stretches these hairs rather than rebuilding the native mask population.'))
        result['warnings']=[n['feature']+': '+n['detail']for n in result['compatibility']if n['status']!='supported']
    if d['version'] in (45,66,141,143) and not erase and not TIMING195.get():
        from krita_tilt215 import upgrade_tilt215
        if upgrade_tilt215(d):
            result['compatibility'].append(compatibility('bristleTilt215','Krita axis tilt normalization is retained for size, opacity and rotation on fixed-hair Bristle. Native device input and hair rasterization require comparison.'))
            result['warnings']=[n['feature']+': '+n['detail']for n in result['compatibility']if n['status']!='supported']
    if erase and not wash:
        from bristle_erase226 import bristle_erase226_scope
        d['version']=226;d['behavior']['erase']=True
        if not bristle_erase226_scope(d):raise ValueError('Bristle Erase226 requires fixed ordinary hairs')
    result['descriptor']=finalize_identity(d,data)
    return result
