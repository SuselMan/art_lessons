"""MyPaint JSON is retained as native base values and sensor mappings."""
import json,math,io,re,struct
from pathlib import Path
from PIL import Image
from brush_contract import finalize_identity,compatibility
SCHEMA=json.loads(Path(__file__).with_name('mypaint_schema.json').read_text())
SETTINGS={x['name']:x for x in SCHEMA['settings']};INPUTS={name:i for i,name in enumerate(SCHEMA['inputs'])}

def _float32(value):
    return struct.unpack('f',struct.pack('f',value))[0]


def _qt_curve_scalar(value):
    # KisCubicCurve::toString uses QString::number's default six digits.
    return float(format(value,'.6g'))


def _krita_myb_curve_round_trip(points):
    original=[(_float32(x),_float32(y)) for x,y in points]
    first_x,first_y=original[0]
    # accumulateBounds initializes a rectangle at the first point with
    # nonzero dimensions. reshapeCurve then unions it with [0,1] × [-1,1].
    left=min(0,min(x for x,_ in original))
    right=max(1,first_x+1e-10,max(x for x,_ in original))
    limit=max(1,abs(min(y for _,y in original)),abs(max(first_y+1e-10,max(y for _,y in original))))
    width=right-left
    result=[]
    for x,y in original:
        normalized_x=_qt_curve_scalar((_qt_curve_scalar(x)-left)/width)
        normalized_y=_qt_curve_scalar(_qt_curve_scalar(y)/(2*limit)+0.5)
        result.append([_qt_curve_scalar(normalized_x*width+left),_qt_curve_scalar((normalized_y-0.5)*limit*2)])
    return result


_JSON_C_TOKEN = re.compile(
    r'"(?:[^"\\]|\\[\s\S])*"|\'(?:[^\'\\]|\\[\s\S])*\'|//[^\n]*'
    r'|[ \t\r\n]+|[^"\'\/{}\[\], \t\r\n]+|[{}\[\],]'
)
_JSON_C_SINGLE_QUOTED_PART = re.compile(r'\\[\s\S]|"')


def _normalize_native_json(source):
    """Translate json-c comments, trailing commas and single-quoted strings."""
    parts = []
    previous = ''
    removable_comma = None
    depth = 0
    pos = 0
    while pos < len(source):
        if source.startswith('/*', pos):
            close = source.find('*/', pos + 2)
            if close < 0:
                raise ValueError('Unterminated native MyPaint JSON comment')
            pos = close + 2
            parts.append(' ')
            continue
        token = _JSON_C_TOKEN.match(source, pos)
        if token is None:
            raise ValueError('Invalid native MyPaint JSON token')
        pos = token.end()
        value = token[0]
        if value[0] == '/' or value[0] in ' \t\r\n':
            parts.append(' ')
            continue
        if value in ('}', ']') and removable_comma is not None:
            parts[removable_comma] = ''
        removable_comma = len(parts) if value == ',' and previous not in ('', '{', '[', ',', ':') else None
        if value.startswith("'"):
            # Existing escape sequences stay intact. Only unescaped double
            # quotes become escapes when switching to JSON's delimiter.
            inner = _JSON_C_SINGLE_QUOTED_PART.sub(
                lambda part: r'\"' if part[0] == '"' else part[0], value[1:-1]
            )
            value = '"' + inner + '"'
        parts.append(value)
        previous = value
        if value in ('{', '['):
            depth += 1
        elif value in ('}', ']'):
            depth -= 1
            if depth <= 0:
                break
    return ''.join(parts)


def _native_myb_document(payload):
    # json-c reads the first value in a NUL-terminated string and ignores
    # trailing bytes. Keep standard JSON parsing for non-Krita MyPaint.
    source = payload.decode('utf-8', errors='surrogateescape')
    decoder = json.JSONDecoder(strict=False)
    try:
        document, _ = decoder.raw_decode(source)
    except json.JSONDecodeError:
        document, _ = decoder.raw_decode(_normalize_native_json(source).lstrip())
    return document


def _native_myb_payload(data):
    return data.partition(b'\0')[0].lstrip(b' \t\n\r')


def _native_myb_v3(version):
    # json_object_get_int parses the decimal prefix of strings and truncates
    # numbers toward zero. We only need to distinguish the value 3.
    if isinstance(version, str):
        return re.match(r'[ \t\n\r\v\f]*\+?0*3(?![0-9])', version) is not None
    return type(version) in (int, float) and 3 <= version < 4


_JSON_C_DECIMAL = re.compile(r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?')
_JSON_C_HEX = re.compile(r'[+-]?0[xX](?:[0-9a-fA-F]+(?:\.[0-9a-fA-F]*)?|\.[0-9a-fA-F]+)(?:[pP][+-]?[0-9]+)?')


def _native_myb_double(value):
    """Match json_object_get_double for a setting or mapping coordinate."""
    if type(value) is bool:
        return int(value)
    if type(value) in (int, float):
        return value
    if not isinstance(value, str):
        return 0
    text = value.partition('\0')[0].lstrip(' \t\r\n\v\f')
    if _JSON_C_DECIMAL.fullmatch(text):
        result = float(text)
        return result if math.isfinite(result) else 0
    if _JSON_C_HEX.fullmatch(text):
        try:
            return float.fromhex(text)
        except OverflowError:
            return 0
    if re.fullmatch(r'[+-]?(?:inf(?:inity)?|nan(?:\([a-z0-9_]*\))?)', text, re.I | re.ASCII):
        return math.nan if 'nan' in text.lower() else float(text)
    return 0


def could_register_raw_myb(data):
    """Reject clear libmypaint load failures during bundle version selection."""
    # Krita passes a C string to json-c. Its parser also accepts extensions
    # to JSON, so an error in Python alone cannot rule out registration.
    payload = _native_myb_payload(data)
    if not payload:
        return False
    try:
        doc = _native_myb_document(payload)
    except (ValueError, RecursionError):
        return True
    if not isinstance(doc, dict):
        return False
    if not _native_myb_v3(doc.get('version')):
        return False
    settings = doc.get('settings')
    if not isinstance(settings, dict):
        return False
    for name, setting in settings.items():
        if name not in SETTINGS or not isinstance(setting, dict):
            continue
        if setting.get('base_value') is None or setting.get('inputs') is None:
            continue
        inputs = setting['inputs']
        if not isinstance(inputs, dict) or all(
                key in INPUTS and isinstance(points, list) for key, points in inputs.items()):
            return True
    return False


def mypaint_preset(data,name,catalog,preview=None,erase=False,*,surface_policy=None,embedded=False,native_host_clock=False):
    if len(data)>2*1024*1024:raise ValueError('MyPaint preset too large')
    if surface_policy not in (None, 'krita-legacy-v1'):
        raise ValueError('Unknown MyPaint surface policy')
    native_krita = surface_policy == 'krita-legacy-v1'
    if type(embedded) is not bool or embedded and not native_krita:
        raise ValueError('Invalid MyPaint source context')
    doc = _native_myb_document(_native_myb_payload(data)) if native_krita else json.loads(data)
    version = doc.get('version') if isinstance(doc, dict) else None
    version_supported = _native_myb_v3(version) if native_krita else version == 3
    settings = doc.get('settings') if isinstance(doc, dict) else None
    # The native PNG resource applies JSON to a default-initialized brush.
    # A missing header field or an unsupported version fails before any write.
    header_defaults = embedded and (not version_supported or settings is None)
    if header_defaults:
        settings = {}
    elif not version_supported or not isinstance(settings, dict):
        raise ValueError('Expected MyPaint version3 settings')
    malformed_settings = 0
    values=[];ignored_paint=False;ignored_lock_alpha=False;ignored_constant_mappings=False;unknown_settings=0;successful_settings=0;partial_inputs=0;rate_inputs=None
    for key,setting in settings.items():
        if key not in SETTINGS:
            unknown_settings+=1
            continue
        if not isinstance(setting,dict) or setting.get('base_value') is None:
            if not native_krita:
                raise ValueError('Invalid MyPaint setting: '+key)
            # libmypaint rejects this setting before writing the base.
            malformed_settings += 1
            continue
        meta=SETTINGS[key];base=setting['base_value'];inputs=setting.get('inputs')
        if native_krita:
            base = _native_myb_double(base)
        if type(base)not in(int,float)or not meta['min']<=base<=meta['max']:
            raise ValueError('Invalid MyPaint setting: '+key)
        mappings=[]
        partial = not isinstance(inputs, dict)
        if partial:
            if not native_krita or inputs is not None:
                raise ValueError('Invalid MyPaint setting: '+key)
            # A missing/null inputs field fails after writing the base.
            malformed_settings += 1
        for control,points in (inputs or {}).items():
            if control not in INPUTS:
                # Earlier mapping writes survive rejection of this setting.
                partial=True;partial_inputs+=1;break
            if native_krita and not isinstance(points, list):
                partial = True
                malformed_settings += 1
                break
            if not isinstance(points,list)or not(len(points)==0 or 2<=len(points)<=64):raise ValueError('Invalid MyPaint sensor: '+control)
            if native_krita:
                points = [
                    [_native_myb_double(point[i] if isinstance(point, list) and i < len(point) else None)
                     for i in range(2)]
                    for point in points
                ]
            previous=-math.inf
            for p in points:
                if not isinstance(p,list)or len(p)!=2 or any(type(v)not in(int,float)or not -1e6<=v<=1e6 for v in p)or p[0]<previous:raise ValueError('Invalid MyPaint mapping')
                previous=p[0]
            mappings.append({'id':INPUTS[control],'points':points})
        if not partial:successful_settings+=1
        if meta['constant'] and mappings:
            # Pinned libmypaint computes all mappings, but the 11 schema
            # constant settings are consumed via BASEVAL (or unused); the
            # bridge never queries their mapping metadata. Validate them before omitting these inert mappings.
            if key not in {'opaque_linearize','speed1_gamma','speed2_gamma','slow_tracking','tracking_noise','color_h','color_s','color_v','restore_color','stroke_threshold','pressure_gain_log'}:
                raise ValueError('Unknown MyPaint constant mapping semantics: '+key)
            ignored_constant_mappings=True
            mappings=[]
        if key=='dabs_per_second':rate_inputs=any(m['points'] for m in mappings)
        if key=='paint_mode'and(base!=0 or mappings):
            if surface_policy!='krita-legacy-v1':raise ValueError('Unsupported MyPaint mode: '+key)
            ignored_paint=True
        # Krita's MyPaint surface ignores lock_alpha, including its mappings.
        # Validate it fully before omitting it; standalone MyPaint keeps it.
        if key=='lock_alpha' and surface_policy=='krita-legacy-v1' and (base!=0 or any(m['points'] for m in mappings)):
            ignored_lock_alpha=True
        else:
            values.append({'id':meta['id'],'base':base,'inputs':mappings})
    # Krita ignores the parser's false result when applying embedded KPP
    # settings to its already-defaulted brush, but rejects standalone MYB.
    if not successful_settings and not embedded:raise ValueError('MyPaint standalone requires a known setting processed completely')
    raw_krita=native_krita and not embedded
    parsed_bases = {setting['id']: setting['base'] for setting in values}
    radius_setting = SETTINGS['radius_logarithmic']
    radius_base = parsed_bases.get(radius_setting['id'], radius_setting['default'])
    if raw_krita:
        recovered={SETTINGS[name]['id'] for name in ('radius_logarithmic','opaque','hardness')}
        for setting in values:
            if setting['id'] not in recovered:
                continue
            setting['base']=_float32(setting['base'])
            for mapping in setting['inputs']:
                if mapping['points']:
                    mapping['points']=_krita_myb_curve_round_trip(mapping['points'])
        radius_base=_float32(radius_base)
    radius=math.exp(radius_base)
    if not .0<radius<=800:raise ValueError('MyPaint base radius outside supported range')
    d={'id':'pending','version':55,'model':'stamp','category':'paint','tip':{'kind':'round','hardness':1,'aspect':1,'rotation':'fixed','angle':0},'paperInteraction':0,'spacing':.1,'flow':1,'flowPer':'stamp','sizeByPressure':[[0,1],[1,1]],'flowByPressure':[[0,1],[1,1]],'opacityByPressure':[[0,1],[1,1]],'pressureSmoothingPx':0,'opacity':1,'behavior':{'version':2,'rendering':{'mode':'buildUp','blendMode':'normal','accumulation':'directOver','wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'}},'mypaint':{'version':1,'kernel':'libmypaint-1.6.1','inputPolicy':'krita-freehand-v2','settings':values,'baseRadius':radius,'erase':erase}}
    opacity=1
    if surface_policy=='krita-legacy-v1':
        d['mypaint']['opacityPolicy']='krita-base-v1'
        opaque=next((setting['base'] for setting in values if setting['id']==SETTINGS['opaque']['id']),SETTINGS['opaque']['default'])
        # Keep the recorded/UI scalar in [0,1] even for authored bases above 1.
        opacity=opaque/(SETTINGS['opaque']['max'] if opaque>1 else 1)
    if ignored_paint:
        d['version']=156;d['mypaint']['surfacePolicy']='krita-legacy-v1'
    from krita_import import preset_preview
    fallback_timer = not native_host_clock and (parsed_bases.get(SETTINGS['dabs_per_second']['id'],0)>0 or rate_inputs)
    if fallback_timer:
        d['behavior']['timing']={'version':1,'rate':60,'ignoreDistanceSpacing':False}
    if preview is not None:
        im=Image.open(io.BytesIO(preview));im.load();thumbnail=preset_preview(im)
    else:thumbnail=preset_preview(Image.new('RGBA',(64,64),(0,0,0,0)))
    note=compatibility('mypaint','Original libmypaint1.6.1 WASM dynamics and64px Q15 tiled renderer. Contact inputs, time, seeds and endpoint recorded; canvas commits quantized per input, not per network packet. No Qt/GLib. Native Krita uses a different surface and colour-space rounding. The legacy stroke call uses normal colour mixing; layer blending uses the tiled renderer.')
    if ignored_paint:note=compatibility('mypaintKritaLegacy156','Krita MyPaint uses the legacy stroke/surface API. Captured paint_mode bases and sensor mappings are preserved but native-ignored; this does not enable spectral pigment blending or standalone MyPaint2 semantics.','approximate')
    notes=[note]
    if fallback_timer:
        notes.append(compatibility('mypaintInternalDwell','This import policy samples internal dwell through a 60 Hz host clock.'))
    if header_defaults:
        notes.append(compatibility('mypaintDefaults', 'The embedded MyPaint header was rejected before settings were applied. The preset uses libmypaint defaults.'))
    if raw_krita:
        notes.append(compatibility('mypaintRawCurveRecovery','Raw MYB radius, opacity and hardness curves follow Krita’s six-digit curve serialization and normalization. Native Qt and float32 rounding require a numerical comparison.','approximate'))
    if ignored_constant_mappings:
        notes.append(compatibility('mypaintConstantMappings','Pinned libmypaint reads these constant settings via their base values; validated sensor mappings are inert in the Grafetto bridge.','supported'))
    if unknown_settings:
        notes.append(compatibility('mypaintUnknownSettings',f'{unknown_settings} unknown settings ignored by the pinned libmypaint 1.6.1 parser; newer engines may interpret them.','approximate'))
    if malformed_settings:
        notes.append(compatibility('mypaintPartialSettings', f'{malformed_settings} malformed settings were skipped or stopped at the first unreadable field. Earlier native writes were retained.', 'approximate'))
    if partial_inputs:
        notes.append(compatibility('mypaintUnknownInput',f'{partial_inputs} settings stopped at an unknown input; their base and earlier mappings were retained, and later inputs were not applied as in pinned libmypaint 1.6.1.','approximate'))
    if ignored_lock_alpha:
        notes.append(compatibility('mypaintLockAlpha','Krita MyPaint surface ignores lock_alpha and its mappings; this does not imply identical surface blending.','supported'))
    if surface_policy=='krita-legacy-v1' and not embedded:
        from mypaint_sampling257 import apply_krita_sampling
        # loadFromDevice derives EraserMode from the libmypaint float base.
        # The KPP path reads its outer EraserMode independently.
        eraser_setting = SETTINGS['eraser']
        eraser_base = parsed_bases.get(eraser_setting['id'], eraser_setting['default'])
        if struct.unpack('f',struct.pack('f',eraser_base))[0]>=0.5:
            d['version']=255
            d['mypaint'].pop('surfacePolicy',None)
            d['mypaint'].update(erase=True,kritaEraseResetBase=True)
            notes.append(compatibility('mypaintExternalErase255','Krita loads the raw eraser as external erase and resets its kernel base. The pressure mappings are retained.','supported'))
        apply_krita_sampling(d,notes)
    return {'source':Path(name).name,'name':Path(name).stem,'sourceDefaults':{'sizePx':radius*2,'opacity':opacity,'flow':1},'descriptor':finalize_identity(d,data),'preview':thumbnail,'compatibility':notes,'warnings':[n['feature']+': '+n['detail'] for n in notes if n['status']!='supported']}
