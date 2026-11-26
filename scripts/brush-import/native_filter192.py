"""Native Filter-only lowering, original KPP remains the identity authority."""
from native_timing195 import clock_enabled
import copy
import hashlib
import re
import xml.etree.ElementTree as ET
from collections import ChainMap
from native_mask190 import png_preset,text_resource
from filter_mask192 import FILTER192,MODES,validate_filter192

def lower_filter192(data,root,params,name,catalog,external):
    from krita_import import _preset_impl,xml,enabled,numeric
    from krita_filter import _legacy_filter_preset
    from independent_mask190 import COMPONENT190
    from texture_combinations191 import COMPONENT191
    from brush_contract import finalize_identity,compatibility
    if root.get('paintopid')!='filter':raise ValueError('Filter192 requires genuine native Filter origin')
    if any(clock_enabled(params, k)for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')):raise ValueError('Expanded Filter192 timers are a separate unsupported scope')
    composite='erase'if enabled(params.get('EraserMode'))or params.get('CompositeOp')=='erase'else 'copy'if params.get('CompositeOp','copy')=='copy'else MODES.get(params.get('CompositeOp'))
    if composite is None:raise ValueError('Unsupported native Filter destination composite')
    # Reuse the exact existing kernel/config parser with a harmless local shape.
    kernel=copy.deepcopy(root)
    values={**params,'brush_definition':'<Brush type="auto_brush" spacing="0.1"><MaskGenerator diameter="16" ratio="1" hfade="1" vfade="1" spikes="2" type="circle" id="default"/></Brush>','Filter/smudgeMode':'false','EraserMode':'false','CompositeOp':'copy','Texture/Pattern/Enabled':'false','MaskingBrush/Enabled':'false'}
    for node in list(kernel):
        if node.tag=='param':kernel.remove(node)
    # Only filter configuration is needed; unrelated active keys cannot affect kernel parsing.
    for key,value in values.items():
        if key.startswith('Filter/')or key in('brush_definition','CompositeOp','EraserMode'):ET.SubElement(kernel,'param',name=key).text=value
    if params.get('Filter/id')=='blur':
        configs=root.findall('filterconfig')
        if len(configs)>1:raise ValueError('Duplicate Filter configuration')
        # KisFilterOpSettings::fromXML overwrites the nested property with a
        # freshly constructed configuration read from the root filterconfig.
        # When the root is absent, Blur reads its own native defaults instead.
        cfg=configs[0] if configs else None
        config={p.get('name'):p.text or '' for p in cfg.iter('param')} if cfg is not None else {}
        if cfg is not None and len(config)!=len(list(cfg.iter('param'))):raise ValueError('Duplicate Filter configuration parameter')
        if set(config)-{'halfWidth','halfHeight','shape','rotate','strength','lockAspect'}:raise ValueError('Unknown Blur setting')
        if config.get('shape','0')!='0' or config.get('rotate','0')!='0' or config.get('strength','0') not in ('0','100'):raise ValueError('Unsupported Blur shape or strength')
        try:radius=int(config.get('halfWidth','5'));height=int(config.get('halfHeight','5'))
        except (ValueError,TypeError):raise ValueError('Invalid Blur radius')from None
        if not 1<=radius<=64 or height!=radius:raise ValueError('Unsupported Blur radius or aspect')
        if config.get('strength','0')=='100' and radius!=10:raise ValueError('Unsupported hard Blur radius')
        f={'version':3,'kind':'hardBlur' if config.get('strength','0')=='100' else 'softBlur','radiusX':radius,'radiusY':radius}
    elif params.get('Filter/id')=='threshold':
        configs=root.findall('filterconfig')
        if len(configs)>1:raise ValueError('Duplicate Filter configuration')
        cfg=configs[0] if configs else None
        config={p.get('name'):p.text or '' for p in cfg.findall('param')} if cfg is not None else {}
        if cfg is not None and len(config)!=len(cfg.findall('param')):raise ValueError('Duplicate Filter configuration parameter')
        if set(config)-{'threshold'}:raise ValueError('Unknown Threshold setting')
        if cfg is not None and any(p.get('name')=='threshold' and p.get('type')=='bytearray' for p in cfg.findall('param')):raise ValueError('Typed Threshold QByteArray is unsupported')
        raw_threshold=config.get('threshold','0').strip()
        if not re.fullmatch(r'[+-]?[0-9]+',raw_threshold):raise ValueError('Invalid Threshold parameter')
        threshold=int(raw_threshold)
        if not -2147483648<=threshold<=2147483647:raise ValueError('Threshold outside int32')
        # intensity8 is 0..255, so values outside this range are equivalent
        # to the two finite endpoints used by the GPU descriptor.
        f={'version':3,'kind':'threshold','threshold':max(-1,min(255,threshold))}
    elif params.get('Filter/id')=='normalize':
        # Native Normalize ignores its filter configuration.
        f={'version':3,'kind':'normalize'}
    elif params.get('Filter/id')=='resettransparent':
        # Krita ignores this filter's configuration.
        f={'version':3,'kind':'resetTransparent'}
    elif params.get('Filter/id') in ('maximize','minimize'):
        # Both native filters ignore the entire filter configuration.
        f={'version':3,'kind':params['Filter/id']}
    elif params.get('Filter/id')=='noise':
        configs=root.findall('filterconfig')
        if len(configs)>1:raise ValueError('Duplicate Filter configuration')
        # Native FilterOp replaces the copied property with factory config
        # loaded from the root. Missing seeds use a stable source-derived
        # replacement, captured in the descriptor for deterministic replay.
        cfg=configs[0] if configs else None
        config={p.get('name'):p.text or '' for p in cfg.iter('param')} if cfg is not None else {}
        if cfg is not None and len(config)!=len(list(cfg.iter('param'))):raise ValueError('Duplicate Filter configuration parameter')
        if set(config)-{'level','opacity','grayscale','seedThreshold','seedRed','seedGreen','seedBlue'}:raise ValueError('Unknown Noise setting')
        def integer(key,default,limit):
            try:value=int(config.get(key,default))
            except (ValueError,TypeError):raise ValueError('Invalid Noise parameter')from None
            if not 0<=value<=limit:raise ValueError('Noise parameter outside native range')
            return value
        keys=('seedThreshold','seedRed','seedGreen','seedBlue')
        missing_noise_seeds=[key for key in keys if key not in config]
        seeds=[integer(key,None,2147483647) if key in config else int.from_bytes(hashlib.sha256(b'grafetto-noise-seed-v1\0'+key.encode()+b'\0'+data).digest()[:4],'big') & 0x7fffffff for key in keys]
        gray=config.get('grayscale','false').lower()
        if gray not in ('true','false','1','0'):raise ValueError('Invalid Noise grayscale')
        f={'version':3,'kind':'noise','level':integer('level',50,100),'opacity':integer('opacity',100,100),'grayscale':gray in ('true','1'),'seeds':seeds}
    elif params.get('Filter/id')=='hsvadjustment':
        configs=root.findall('filterconfig')
        if len(configs)>1:raise ValueError('Duplicate Filter configuration')
        cfg=configs[0] if configs else None
        config={p.get('name'):p.text or '' for p in cfg.iter('param')} if cfg is not None else {}
        if cfg is not None and len(config)!=len(list(cfg.iter('param'))):raise ValueError('Duplicate Filter configuration parameter')
        if set(config)-{'h','s','v','type','colorize','compatibilityMode'}:raise ValueError('Unknown HSV adjustment setting')
        if config.get('type','1')!='0' or config.get('h','0')!='0' or config.get('v','0')!='0' or config.get('colorize','false').lower() not in ('false','0') or config.get('compatibilityMode','true').lower() not in ('false','0'):raise ValueError('Unsupported HSV adjustment mode')
        try:amount=int(config.get('s','0'))
        except (ValueError,TypeError):raise ValueError('Invalid HSV saturation')from None
        if not -100<=amount<=100:raise ValueError('HSV saturation outside native range')
        f={'version':3,'kind':'hsvSaturation','amount':amount/100}
    elif params.get('Filter/id')=='colorbalance':
        configs=root.findall('filterconfig')
        if len(configs)>1:raise ValueError('Duplicate Filter configuration')
        cfg=configs[0] if configs else None
        config={p.get('name'):p.text or '' for p in cfg.iter('param')} if cfg is not None else {}
        if cfg is not None and len(config)!=len(list(cfg.iter('param'))):raise ValueError('Duplicate Filter configuration parameter')
        keys=[axis+'_'+tone for tone in ('shadows','midtones','highlights') for axis in ('cyan_red','magenta_green','yellow_blue')]
        # Krita's defaultConfiguration writes these six names, but its color
        # transformation reads only magenta_green/yellow_blue; they are not aliases.
        ignored_defaults={axis+'_'+tone for tone in ('shadows','midtones','highlights') for axis in ('yellow_green','magenta_blue')}
        if set(config)-set(keys)-ignored_defaults-{'preserve_luminosity'}:raise ValueError('Unknown Color Balance setting')
        def channel(key):
            try:value=int(config.get(key,'0'))
            except (ValueError,TypeError):raise ValueError('Invalid Color Balance channel')from None
            if not -100<=value<=100:raise ValueError('Color Balance channel outside native range')
            return value/100
        raw_preserve=config.get('preserve_luminosity','true').lower()
        if raw_preserve not in ('true','false','1','0'):raise ValueError('Invalid Color Balance luminosity flag')
        f={'version':3,'kind':'colorBalance',**{tone:[channel(axis+'_'+tone)for axis in ('cyan_red','magenta_green','yellow_blue')]for tone in ('shadows','midtones','highlights')},'preserveLuminosity':raw_preserve in ('true','1')}
    else:
        f=_legacy_filter_preset(png_preset(kernel),kernel,values,name,catalog,external)['descriptor']['filter']
    if f['kind']=='unsharp':
        if f['threshold']!=int(f['threshold']):raise ValueError('Filter192 Unsharp threshold must be integral')
        f['threshold']=int(f['threshold']);f['spatialPolicy']='unsharp-lab-halo-v1'
    if f['kind']=='gaussian':f.update(spatialPolicy='gaussian-halo-v1',amount=.5,threshold=0,lightnessOnly=True)
    f.update(maskPolicy='native-dab-v1',sourcePolicy='canonical-begin-v1',smudgeMode=enabled(params.get('Filter/smudgeMode')),composite=composite)
    node=copy.deepcopy(root);node.set('paintopid','paintbrush');resources=ChainMap({},external);ignored=[]
    # FilterOp constructs only Size/Rotation/Mirror/Texture options. These copied
    # Pixel keys are not runtime options, even when saved in a native preset.
    kept={'Size','Rotation','Mirror','Texture/Strength/'}
    for key,value in params.items():
        if key.startswith('Pressure')and key[8:]not in kept and enabled(value):ignored.append(key)
    if enabled(params.get('MaskingBrush/Enabled')):ignored.append('MaskingBrush/Enabled')
    normal={**params,'CompositeOp':'normal','EraserMode':'false','PaintOpAction':'1','MaskingBrush/Enabled':'false','PressureOpacity':'false','PressureFlow':'false','FlowValue':'1','SoftnessValue':'1','PressureSoftness':'false','PressureSharpness':'false','SharpnessValue':'0','PressureScatter':'false','PressureRatio':'false'}
    for key in list(normal):
        if key.startswith('Pressure')and key[8:]not in kept:normal[key]='false'
        if key.startswith(('HSV','PressureHue','PressureSaturation','PressureValue')):normal.pop(key,None)
    if numeric(normal.get('Texture/Pattern/TexturingMode'),0)in(2,3):normal['Texture/Pattern/TexturingMode']='1'
    normal['Texture/Pattern/AutoInvertOnErase']='false'
    definition=xml(normal.get('brush_definition',''))
    warning=None
    if definition.get('type')=='kis_text_brush':
        definition,warning=text_resource(definition,resources);normal['brush_definition']=ET.tostring(definition,encoding='unicode')
    for child in list(node):
        if child.tag=='param':node.remove(child)
    for key,value in normal.items():
        original=next((p for p in root.findall('param') if p.get('name')==key),None)
        attributes=dict(original.attrib) if original is not None else {'name':key}
        ET.SubElement(node,'param',attributes).text=value
    tokens=[(FILTER192,FILTER192.set(True)),(COMPONENT190,COMPONENT190.set(True)),(COMPONENT191,COMPONENT191.set(True))]
    try:result=_preset_impl(png_preset(node),name,catalog,resources,0,stroke_input=False,timed_input=True,_allow_texture_material=True,_default_input_policy=None)
    finally:
        for variable,token in reversed(tokens):variable.reset(token)
    d=result['descriptor'];d.update(version=192,model='mixer',category='wet',paperInteraction=0,flow=1,flowPer='stamp',flowByPressure=[[0,1],[1,1]],opacityByPressure=[[0,1],[1,1]],filter=f,mixer={'load':0,'initialLoad':0,'pickup':1,'strength':1,'source':'previousCanvas'})
    b=d['behavior'];b['rendering']={'mode':'buildUp','blendMode':'normal','accumulation':'directOver','wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'}
    for key in('scatter','wet'):d.pop(key,None)
    for key in list(b):
        if key not in('version','rendering','spacing','rotation','strokeInput','speedInput','sequentialRandom','clockRead','dynamics','modulations','mirror'):b.pop(key)
    for section in('dynamics','modulations'):
        if section in b:
            b[section]={k:v for k,v in b[section].items()if k in('size','angle','grainDepth')}
            if not b[section]:b.pop(section)
    if 'texture'in d:d['texture'].pop('eraseId',None)
    validate_filter192(d)
    from krita_tilt215 import upgrade_filter192
    if upgrade_filter192(d):
        validate_filter192(d)
        result['compatibility'].append(compatibility('filterTilt192','Krita tilt normalization is retained in the native Filter192 mask path; input-device and raster differences require comparison.'))
    bad=[n['feature']for n in result['compatibility']if n['status']=='unsupported']
    if bad:raise ValueError('Unlowered native Filter192 settings: '+', '.join(bad))
    result['compatibility']=[n for n in result['compatibility']if n['feature']!='kritaEngine']
    result['compatibility'].append(compatibility('filterMask192','Native Filter five existing kernels use canonical BEGIN, true OVER/false COPY temporary updates, complete alpha8 dab and destination composite. IMAGE/PIPE_IMAGE bake default-sRGB linear709 then sRGB GrayA times alpha offline; native ICC/Qt/RNG and byte identity are qualified. Pixel-only saved options are ignored by native FilterOp: '+(', '.join(ignored)or'none')+'.'))
    if f['kind']=='normalize':result['compatibility'].append(compatibility('normalizeFilter','RGB U8 normal-vector normalization retained; ICC, hidden RGB, low-alpha rounding and native pixels remain approximate.'))
    if f['kind']=='threshold':result['compatibility'].append(compatibility('thresholdFilter','RGB U8 threshold uses native integer intensity weights and strict comparison; ICC, unpremultiplication, low-alpha rounding and native pixels remain approximate.'))
    if f['kind']=='resetTransparent':result['compatibility'].append(compatibility('resetTransparentFilter','Zero U8-alpha pixels reset to transparent in the captured Filter source; color-space conversions, low-alpha rounding and native pixels remain approximate.'))
    if f['kind'] in ('maximize','minimize'):result['compatibility'].append(compatibility('channelExtremaFilter','Native channel extrema are approximated on unassociated sRGB U8; byte rounding, transparency, other color spaces and GPU pixels require comparison.'))
    if f['kind']=='hardBlur':result['compatibility'].append(compatibility('hardBlurFilter','Native circular radius10 convolution with antialiased edge; color-space conversion and byte rounding remain approximate.'))
    if f['kind']=='softBlur':result['compatibility'].append(compatibility('softBlurFilter','Circular native Blur approximated by a separable Gaussian with matched variance; exact kernel shape and Qt rounding differ.'))
    if f['kind']=='noise':
        result['compatibility'].append(compatibility('noiseFilter','Native threshold, per-channel seeds and opacity retained with deterministic coordinate noise; Krita uses a different random generator, so its exact speckle pattern differs.'))
        if missing_noise_seeds:result['compatibility'].append(compatibility('noiseMissingSeeds','Missing seeds '+', '.join(missing_noise_seeds)+' use deterministic source-derived values captured for replay; Krita selects fresh random defaults during processing.'))
    if warning:result['compatibility'].append(compatibility('filterText192',warning))
    result['warnings']=[n['feature']+': '+n['detail']for n in result['compatibility']if n['status']!='supported']
    finalize_identity(d,data)
    from krita_import import preset_preview
    from PIL import Image
    import io
    image=Image.open(io.BytesIO(data));image.load();result.update(name=root.get('name')or name,preview=preset_preview(image))
    return result
