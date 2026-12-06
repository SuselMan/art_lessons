"""Original KPP190 assembly. Components reuse the existing Pixel parser, while
original KPP bytes (not synthetic bridges) remain the final identity authority.
"""
import base64,io,math,struct,hashlib,copy,subprocess
from collections import ChainMap
from contextvars import ContextVar
from pathlib import Path
from PIL import Image,ImageFont,ImageDraw,PngImagePlugin
from independent_mask190 import COMPONENT190,MASK_RADIAL190,MODES,independent_mask190_scope

def png_preset(root):
    import xml.etree.ElementTree as ET
    meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',ET.tostring(root,encoding='unicode'),zip=True)
    out=io.BytesIO();Image.new('L',(1,1)).save(out,format='PNG',pnginfo=meta);return out.getvalue()

_TEXT_RASTER_BUDGET=64*1024*1024
TEXT_RESOURCE_NAMES=ContextVar('krita_text_resource_names',default=frozenset())

def text_resource(definition,external):
    """Bounded offline text coverage; deliberately not a Qt/font pixel oracle.
    UTF16 sequence positions are retained, including repeated characters.
    """
    text=definition.get('text','The quick brown fox ate your text');font=definition.get('font','');pipe=definition.get('pipe','false')=='true'
    if pipe:
        if not text:raise ValueError('Empty text pipe has no valid glyph brush')
        if len(text)>256:raise ValueError('Text pipe exceeds256 UTF16 positions')
        encoded=text.encode('utf-16-le','surrogatepass')
        if len(encoded)>512:raise ValueError('Text pipe exceeds256 UTF16 positions')
        parts=[encoded[i:i+2].decode('utf-16-le','surrogatepass') for i in range(0,len(encoded),2)]
    else:
        if len(text)>2048:raise ValueError('Static text exceeds2048 characters')
        parts=[text]
    fields=font.split(',');size=fields[2]if len(fields)>2 and fields[2].lstrip('-').isdigit()and int(fields[2])>0 else str(float(fields[1])*96/72)if len(fields)>1 else'16'
    try:px=float(size)
    except ValueError:raise ValueError('Invalid serialized text font size')
    if not math.isfinite(px)or not 1<=px<=512:raise ValueError('Text font size outside1..512')
    family=fields[0]if fields and fields[0]else'DejaVu Sans'
    if len(family)>256 or any(ord(c)<32 for c in family):raise ValueError('Invalid serialized font family')
    try:weight=int(fields[4])if len(fields)>4 else 50;style=int(fields[5])if len(fields)>5 else 0
    except ValueError:raise ValueError('Invalid serialized font weight/style')
    # QFont::fromString reads OpenType weights in the 16/17-field format.
    # Older descriptions carry Qt 5 weights, where 50 is regular.
    bold = weight >= (600 if len(fields) >= 16 else 63)
    light = weight <= 300 if len(fields) >= 16 else weight < 38
    underline=len(fields)>6 and fields[6]=='1';strike=len(fields)>7 and fields[7]=='1'
    pattern=family.replace('\\','\\\\').replace(':','\\:')+(':weight=bold'if bold else':weight=light'if light else':weight=regular')+(':slant=italic'if style==1 else':slant=oblique'if style==2 else':slant=roman')
    # Qt 5 and Qt 6 append a requested style name in their longer formats.
    style_name = fields[-1] if len(fields) in (11, 17) else ''
    if len(style_name) > 256 or any(ord(char) < 32 for char in style_name):
        raise ValueError('Invalid serialized font style name')
    if style_name:
        escaped_style = style_name.replace('\\', '\\\\').replace(':', '\\:').replace('=', '\\=')
        pattern += ':style=' + escaped_style
    try:
        stretch = int(fields[14]) if len(fields) in (16, 17) else 0
    except ValueError:
        stretch = 0
    stretch = stretch if 0 <= stretch <= 4000 else 0
    if stretch:
        pattern += f':width={stretch}'
    suffix='-BoldOblique'if bold and style in(1,2)else'-Bold'if bold else'-Oblique'if style in(1,2)else''
    fallback='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';fallback_family='DejaVu Sans'
    for filename,name in [('DejaVuSans','DejaVu Sans'),('DejaVuSansMono','DejaVu Sans Mono'),('DejaVuSerif','DejaVu Serif')]:
        candidate='/usr/share/fonts/truetype/dejavu/'+filename+suffix+'.ttf'
        if Path(candidate).is_file():fallback=candidate;fallback_family=name;break
    actual_family = fallback_family
    font_path = fallback
    face_index = 0
    face_width = 100
    try:
        matched = subprocess.run(
            ['fc-match', '--format=%{file}\n%{family}\n%{index}\n%{width}\n', pattern],
            check=True, capture_output=True, text=True, timeout=3,
        ).stdout.splitlines()
        if len(matched) >= 2 and Path(matched[0]).is_file():
            font_path, actual_family = matched[:2]
            if len(matched) >= 3 and matched[2].isascii() and matched[2].isdecimal():
                face_index = int(matched[2])
            if len(matched) >= 4 and matched[3].isascii() and matched[3].isdecimal():
                face_width = max(1, int(matched[3]))
    except (OSError, subprocess.SubprocessError):
        pass
    face = ImageFont.truetype(font_path, round(px), index=face_index)
    face_style = face.getname()[1].casefold()
    missing_weight_or_slant = (
        style in (1, 2) and not any(name in face_style for name in ('italic', 'oblique'))
        or bold and 'bold' not in face_style
    )
    if missing_weight_or_slant and face_style != style_name.casefold() and font_path != fallback:
        font_path = fallback
        actual_family = fallback_family
        face_width = 100
        face = ImageFont.truetype(font_path, round(px))
        face_style = face.getname()[1].casefold()
        missing_weight_or_slant = (
            style in (1, 2) and not any(name in face_style for name in ('italic', 'oblique'))
            or bold and 'bold' not in face_style
        )
    missing_style = face_style != style_name.casefold() if style_name else missing_weight_or_slant
    substituted=missing_style or family.casefold()not in [name.strip().casefold()for name in actual_family.split(',')]
    frames=[];glyphs={};total_bytes=0
    for part in parts:
        safe=''.join('\ufffd'if 0xD800<=ord(c)<=0xDFFF else c for c in part)
        if safe in glyphs:
            frame=glyphs[safe];total_bytes+=len(frame)
            if total_bytes>_TEXT_RASTER_BUDGET:raise ValueError('Text frames exceed resource budget')
            frames.append(frame)
            continue
        rect=face.getbbox(safe,anchor='ls')
        # QFontMetrics::boundingRect(QString) preserves the font line height.
        # Use the same baseline for ascenders, descenders and blank advances.
        ascent,descent=face.getmetrics()
        left,top,right,bottom=rect
        if safe:
            top=min(top,-ascent);bottom=max(bottom,descent)
        w=max(1,right-left);h=max(1,bottom-top)
        output_width = max(1, round(w * stretch / face_width)) if stretch and safe else w
        if max(w, output_width, h)>2048:raise ValueError('Text raster exceeds2048 resource bound')
        name=b'Own text190\0';total_bytes+=28+len(name)+output_width*h
        if total_bytes>_TEXT_RASTER_BUDGET:raise ValueError('Text frames exceed resource budget')
        image=Image.new('L',(w,h));draw=ImageDraw.Draw(image);draw.text((-left,-top),safe,font=face,fill=255,anchor='ls')
        if underline and safe:
            y=min(h-1,-top+max(1,round(px/16)));draw.line((0,y,w-1,y),fill=255,width=max(1,round(px/16)))
        if strike and safe:
            y=max(0,-top-round(ascent/3));draw.line((0,y,w-1,y),fill=255,width=max(1,round(px/16)))
        if output_width != w:
            image = image.resize((output_width, h), Image.Resampling.BICUBIC)
        frame=struct.pack('>7I',28+len(name),2,output_width,h,1,0x47494d50,25)+name+image.tobytes()
        frames.append(frame);glyphs[safe]=frame
    if sum(len(f)for f in frames)>_TEXT_RASTER_BUDGET:raise ValueError('Text frames exceed resource budget')
    # One-position pipe is a static resource, preserving its identical sequence.
    raw=(b'Own Text190\n'+(str(len(frames))+' ncells:'+str(len(frames))+' dim:1 rank0:'+str(len(frames))+' sel0:incremental\n').encode()+b''.join(frames))if len(frames)>1 else frames[0]
    stem='own-text190-'+hashlib.sha256(raw).hexdigest()
    suffix='.gih' if len(frames)>1 else '.gbr'
    reserved=TEXT_RESOURCE_NAMES.get() | {Path(key).name for key in external}
    filename=stem+suffix
    index=0
    while filename in reserved:
        index+=1
        filename=f'{stem}-{index}{suffix}'
    external[filename]=raw
    import xml.etree.ElementTree as ET
    # TextBrushFactory only consumes text, font, pipe and spacing. Predefined
    # tip transform fields accidentally serialized on Text have no effect.
    lowered=ET.Element('Brush',{'spacing':definition.get('spacing','1.0'),'BrushVersion':'2','scale':'2' if definition.get('BrushVersion','1')=='1' else '1'});lowered.set('type','gbr_brush');lowered.set('filename',filename);lowered.set('brushApplication','0');lowered.set('ColorAsMask','1')
    return lowered,('TextBrush font substituted: '+family+' -> '+actual_family+'; 'if substituted else'TextBrush font resolved: '+actual_family+'; ')+('requested font style unavailable; available style substituted; 'if missing_style else'available requested weight/style selected; ')+'offline coverage retains underline/strike and UTF16 pipe positions; no native Qt/font pixel identity claim.'

def native_master_coefficient(root):
    """Read the numeric QString or QByteArray used by Krita's getDouble."""
    import re
    from krita_import import _qt_guard_text
    key='MaskingBrush/MasterSizeCoeff'
    node=next((p for p in reversed(root.findall('param')) if p.get('name')==key),None)
    if node is None:return 1.0
    value=_qt_guard_text(node)
    if not re.fullmatch(r'[\t\n\r ]*[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?[\t\n\r ]*',value):
        raise ValueError('Invalid native master size coefficient')
    coefficient=float(value)
    if not math.isfinite(coefficient):raise ValueError('Invalid native master size coefficient')
    return coefficient


def lower_pair(data,name,catalog,external,impl,options,*,revision=190,scope=independent_mask190_scope,allow_master260=False,_hatching_candidate=False):
    import xml.etree.ElementTree as ET
    from krita_import import xml,enabled,compatibility,_SOURCE_SCOPE,_child_curve_bytearray_wash,_child_mixed_qt_wash,_pixel_action_wash,_child_notcheckable_string
    from brush_contract import finalize_identity
    from curve_transfer import scaled_curve
    image=Image.open(io.BytesIO(data));image.load();root=xml(image.info.get('preset',''))
    if root.get('paintopid')!=('hatchingbrush' if _hatching_candidate else 'paintbrush'):raise ValueError('Mask190 has unsupported root engine')
    if _hatching_candidate and (revision!=265 or allow_master260):raise ValueError('Invalid private Hatching mask candidate')
    params={p.get('name'):p.text or''for p in root.findall('param')}
    from native_timing195 import native_params,_native_bool
    native_values=native_params(root)
    if enabled(params.get('MaskingBrush/UseMasterSize','true')) != _native_bool({'v':native_values.get('MaskingBrush/UseMasterSize','true')},'v'):
        raise ValueError('Unsupported Qt masking master-size flag')
    prefix='MaskingBrush/Preset/'
    child_params={k[len(prefix):]:v for k,v in params.items()if k.startswith(prefix)}
    if not child_params:raise ValueError('Missing native masking component')
    if _hatching_candidate:
        # Pixel-root Qt normalization is intentionally scoped to Pixel KPPs.
        # Until the child bridge supports the other Qt spellings here, reject
        # differing boolean interpretations instead of silently losing a sensor.
        for key in child_params:
            if key.startswith('Pressure') or key.endswith('UseCurve') or key in ('MaskingBrush/Enabled','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'):
                full=prefix+key
                if _native_bool(native_values,full)!=enabled(native_values[full]):
                    raise ValueError('Unsupported Qt Hatching masking child flag: '+key)
    if enabled(child_params.get('MaskingBrush/Enabled')):raise ValueError('Nested native masks unsupported')
    # The native child receives the full prefixed Pixel properties, including
    # texture Strength saved outside the masking options panel.
    child_options={'Opacity','Flow','Size','Ratio','Rotation','Mirror','Scatter','Sharpness','Softness','LightnessStrength','Spacing','Texture/Strength/'}
    if revision==190:child_options.add('Mix')
    for key,value in child_params.items():
        if key.startswith('Pressure')and enabled(value)and key[8:]not in child_options:raise ValueError('Active option outside supported native masking options: '+key)
    if any(enabled(child_params.get(k))for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')):raise ValueError('Masking UI has no independent child airbrush clock')
    components=[];warnings=[];notes=[];resources=ChainMap({},external)
    for child in (False,True):
        node=ET.Element('Preset',{'paintopid':'hatchingbrush' if _hatching_candidate and not child else 'paintbrush','name':root.get('name','')+(' masking component'if child else'')})
        values=child_params if child else{k:v for k,v in params.items()if not k.startswith('MaskingBrush/')}
        if child:
            # Krita's dedicated GrayA painter always accumulates the mask with Alpha Darken
            # (KisResourcesSnapshot::setupMaskingBrushPainter), whatever the child PaintOpAction.
            values={**values,'PaintOpAction':'2'}
        for key,value in values.items():
            original=next((p for p in root.findall('param') if p.get('name')==(prefix+key if child else key)),None)
            attributes=dict(original.attrib) if original is not None else {}
            attributes['name']=key
            if child and _SOURCE_SCOPE.get()==('paintbrush','2'):
                for role in ('Opacity','Flow'):
                    canonical=_child_notcheckable_string(root,role).get(key)
                    if canonical is not None:value=base64.b64encode(canonical.encode()).decode() if attributes.get('type')=='bytearray' else canonical
                for role in ('Rotation','Ratio','Mirror','Scatter'):
                    if key in ('Pressure'+role,role+'UseCurve'):
                        mixed=_child_mixed_qt_wash(root,role)
                        if mixed is not None:
                            canonical=mixed[0 if key=='Pressure'+role else 1]
                            value=base64.b64encode(canonical.encode()).decode() if attributes.get('type')=='bytearray' else canonical
            # Qt5 converts QByteArray "yes" and "no" to true.  Normalize
            # only these child Wash options in the private bridge; keep
            # the captured KPP and its identity unchanged.
            if (child and _pixel_action_wash(root)
                    and key in ('OpacityUseCurve','FlowUseCurve','SizeUseCurve','RotationUseCurve','RatioUseCurve','MirrorUseCurve','ScatterUseCurve',
                                'PressureMirror','PressureScatter','PressureRotation','PressureRatio')
                    and (key!='SizeUseCurve' or _SOURCE_SCOPE.get()==('paintbrush','2'))
                    and (key not in ('RotationUseCurve','RatioUseCurve','MirrorUseCurve','ScatterUseCurve')
                         or (_SOURCE_SCOPE.get()==('paintbrush','2')
                             and _child_curve_bytearray_wash(root,key[:-8])))
                    and attributes.get('type')=='bytearray'):
                try:
                    decoded=base64.b64decode(''.join(value.split()),validate=True)
                except ValueError:
                    decoded=b''
                if decoded in (b'yes',b'no'):
                    value=base64.b64encode(b'true').decode('ascii')
            ET.SubElement(node,'param',attributes).text=value
        for record in root:
            if record.tag!='param':node.append(copy.deepcopy(record))
        definition=xml(values.get('brush_definition',''))
        if definition.get('type')=='kis_text_brush':
            definition,warning=text_resource(definition,resources)
            feature='masking.pixelTextTip' if child else 'pixelTextTip'
            notes.append(compatibility(feature,warning));warnings.append(feature+': '+warning)
            next(p for p in node.findall('param')if p.get('name')=='brush_definition').text=ET.tostring(definition,encoding='unicode')
        token=COMPONENT190.set(True);radial_token=MASK_RADIAL190.set(True)
        try:
            component_data=png_preset(node)
            component_options={**options,'_masking_painter':child,'stroke_input':False,'timed_input':True,'_allow_texture_material':True,'_native_sampling_candidate':None,'_primary_clock_read':False,'_default_input_policy':None}
            if _hatching_candidate and not child:
                from native_timing195 import lower_timing195
                component_values=native_params(node)
                clock=_native_bool(component_values,'PaintOpSettings/isAirbrushing')
                if clock != enabled(component_values.get('PaintOpSettings/isAirbrushing')):
                    raise ValueError('Unsupported Qt Hatching masking airbrush flag')
                if clock:
                    result=lower_timing195(component_data,node,component_values,name,catalog,resources,impl,component_options,_hatching_mask_candidate=True)
                else:
                    result=impl(component_data,name,catalog,resources,0,**component_options)
            else:
                result=impl(component_data,name,catalog,resources,0,**component_options)
        finally:MASK_RADIAL190.reset(radial_token);COMPONENT190.reset(token)
        bad=[n for n in result['compatibility']if n['status']=='unsupported']
        if bad:
            role='masking.' if child else ''
            details=[role+'colorSource: '+n['detail'] if n['feature']=='colorSource' else n['feature'] for n in bad]
            raise ValueError('Unlowered native190 component options: '+', '.join(details))
        components.append(result);notes.extend({**n,'feature':('masking.'if child else'')+n['feature']}for n in result['compatibility'])
        warnings.extend(('masking.'+warning if child and warning.startswith('colorSource:') else warning)
                        for warning in result.get('warnings',[]))
    parent,child=(c['descriptor']for c in components)
    parent['version']=revision
    child['version']=190 if _hatching_candidate else revision
    dual={'brush':child,'blendMode':MODES.get(params.get('MaskingBrush/MaskingCompositeOp','multiply')),'sampling':'independent'}
    if dual['blendMode']is None:raise ValueError('Unknown native masking composite')
    master260=None
    if enabled(params.get('MaskingBrush/UseMasterSize','true')):
        ratio=native_master_coefficient(root)
        if not .01<=ratio<=8:
            if not allow_master260 or revision!=190:raise ValueError('Native master size coefficient outside existing.01..8 bound')
            from master_size260 import build_master260_candidate
            master260=build_master260_candidate(parent,child,dual['blendMode'],ratio,data)
        elif not child['tip'].get('generatorSize'):
            dual['sizePolicy']={'kind':'master260','coefficient':ratio,'maxDiameter':3000}
            notes.append(compatibility('masking.masterSize','Uses the default Krita masking size limit of 3000px before the child size sensor.','approximate'))
        else:
            child['sizeByPressure']=scaled_curve(child['sizeByPressure'],ratio)
            if child.get('tip',{}).get('generatorSize')=={'version':1,'authoredDiameter':0}:
                child['tip']['generatorSize'].update(masterCoefficient=ratio,maxDiameter=3000)
                notes.append(compatibility('masking.zeroGeneratorMaster','Assumes the default Krita maximum masking size of 3000; native setting and replay need verification.'))
    else:
        size=components[1].get('sourceDefaults',{}).get('sizePx')
        if size==0 and child.get('tip',{}).get('generatorSize')=={'version':1,'authoredDiameter':0}:size=.01
        if type(size)not in(int,float)or not math.isfinite(size)or not .01<=size<=10000:raise ValueError('Missing native configured child diameter')
        dual['sizePolicy']={'kind':'resource','diameter':size}
    if master260 is None:parent['behavior']['dual']=dual
    else:parent=master260;child=parent['behavior']['dual']['brush']
    # Source channel capture belongs to the whole root, not merely to the child.
    if any(c['descriptor'].get('behavior',{}).get('speedInput')for c in components):parent['behavior']['speedInput']={'version':1,'space':'view','maximum':30,'estimator':'grafettoEMA30ms'}
    if not scope(parent):raise ValueError('Native190 whole role scope rejected')
    child_seed=data+b'\0MaskingBrush/Preset/'
    finalize_identity(child,child_seed);finalize_identity(parent,data)
    if _hatching_candidate:
        notes.append(compatibility('masking265','Hatching Wash with independent mask; native pixel identity, GPU and full replay need verification.','approximate'))
    else:
        notes.append(compatibility('masking190','Native Pixel seven masking options retained with independent component cursor/state, accumulated GrayA and ten factory mask operations. Perspective uses native default1 without an external assistant scene. No font/ICC/native random or pixel identity claim.','supported'))
    if master260 is not None:notes.append(compatibility('maskingMasterSize260','The KPP does not capture Krita maximumBrushSize; this profile records the default 3000px mask cap. Non-default Krita settings, native size rounding and GPU/replay remain unverified.','approximate'))
    result={**components[0],'descriptor':parent,'name':root.get('name')or name,'source':Path(name).name,'compatibility':notes,'warnings':list(dict.fromkeys(warnings))}
    # The author's actual PNG preview is preserved, not the bridge thumbnail.
    from krita_import import preset_preview
    result['preview']=preset_preview(image)
    return result
