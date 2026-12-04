"""Native host clock delegation; source bytes and older record contracts stay inert.

Native provenance and the family callback matrix live in the195 audit receipt.
This module compiles metadata only, never synthesizes paint or refresh events.
"""
from contextvars import ContextVar
import math,base64
from brush_numeric import qt_base64_bytes, qt_base64_int

TIMING195 = ContextVar('native_timing195', default=False)
CLOCK_FLAGS = frozenset(('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing','PressureRate'))
NATIVE_ENGINES = frozenset(('paintbrush','roundmarker','colorsmudge','spraybrush','sketchbrush','hairybrush','curvebrush','hatchingbrush','gridbrush','particlebrush','experimentbrush','deformbrush','filter','duplicate','mypaintbrush','tangentnormal'))
RATE_ENGINES = frozenset(('paintbrush','colorsmudge','spraybrush','sketchbrush','particlebrush','deformbrush','tangentnormal'))


def clock_enabled(params, key, default=None):
    """Explicit clock owner bypass, used only by older rendering adapters.

    The settings mapping itself is never edited. Nonclock option evaluation is
    identical to the old enabled(get()) call, including mixed guard key lists.
    """
    from krita_import import enabled
    return False if TIMING195.get() and key in CLOCK_FLAGS else enabled(params.get(key,default))


SKETCH_BOOL_FIELDS=frozenset('Sketch/'+field for field in ('simpleMode','makeConnection','magnetify','randomRGB','randomOpacity','distanceDensity','distanceOpacity','antiAliasing'))


def decode_native_property(engine,key,raw):
    if engine=='paintbrush' and key=='EraserMode':
        return raw.decode('latin-1')
    if engine=='paintbrush' and key=='ColorSource/Type':
        # KisPropertiesConfiguration::getString calls QVariant::toString.
        # Qt 5 converts QByteArray through QString::fromUtf8(constData()).
        return raw.partition(b'\0')[0].decode('utf-8',errors='replace')
    # Preserve the C-string bytes consumed by each family's QVariant::toInt.
    if engine in ('hatchingbrush','hairybrush','dynabrush','curvebrush') and key=='PaintOpAction':return raw.decode('latin-1')
    if engine=='dynabrush' and key in ('Dyna/diameter','Dyna/lineCount','AirbrushOption/rate'):return raw.decode('latin-1')
    if engine=='deformbrush' and key in ('PaintOpSettings/isAirbrushing','Deform/useMovementPaint'):
        return 'false' if raw.lower() in (b'',b'0',b'false') else 'true'
    if engine=='sketchbrush':
        if key in SKETCH_BOOL_FIELDS:return 'false' if raw.lower() in (b'',b'0',b'false') else 'true'
        if key=='Sketch/lineWidth':
            from brush_numeric import qt_text_int
            return str(qt_text_int(raw.decode('latin-1'),bytearray=True))
    if engine=='spraybrush' and key in ('ColorOption/sampleInputColor','SprayShape/randomSize','SprayShape/fixedRotation','SprayShape/randomRotation','SprayShape/followCursor','SprayShape/followDrawingAngle'):
        return 'false' if raw.lower() in (b'',b'0',b'false') else 'true'
    # Krita only compares the MD5 text; binary digests must not reject the preset.
    if key=='Texture/Pattern/PatternMD5':return raw.partition(b'\0')[0].decode('utf-8',errors='replace')
    encoding='latin-1' if (engine,key)==('spraybrush','ColorOption/colorPerParticle') else 'utf-8'
    return raw.decode(encoding)


def decode_native_bytearray(engine, node):
    key = node.get('name') or ''
    text = node.text or ''
    if key.endswith('curveMode'):
        return str(qt_base64_int(text))
    if (engine, key) == ('mypaintbrush', 'MyPaint/json'):
        raw = qt_base64_bytes(text)
        if len(raw) > 2 * 1024 * 1024:
            raise ValueError('MyPaint preset too large')
        return raw.partition(b'\0')[0].decode('utf-8')
    raw = base64.b64decode(''.join(text.split()), validate=True)
    return decode_native_property(engine, key, raw)


def native_params(node):
    values={p.get('name'):p.text or''for p in node.findall('param')}
    if len(values)!=len(node.findall('param')):raise ValueError('Duplicate Krita parameter')
    for p in node.findall('param'):
        if p.get('type')=='bytearray':
            values[p.get('name')]=decode_native_bytearray(node.get('paintopid'),p)
    return values


def _number(params,key,default):
    raw=params.get(key,default)
    # Python float() accepts digit separators; Qt toDouble does not.
    if isinstance(raw,str) and '_' in raw:raise ValueError('Invalid native195 '+key)
    try:value=float(raw)
    except (ValueError,TypeError,OverflowError):raise ValueError('Invalid native195 '+key)from None
    if not math.isfinite(value) or not 0<=value<=1000:raise ValueError('Native195 '+key+' outside finite0..1000')
    return value


def validate_native_intervals(timing):
    # Engine interval is1000/rate; keep exact finite int32 conversion bounds,
    # including fractional endpoints. hostRate never becomes an interval:
    # KisResourcesSnapshot::airbrushingInterval() is a bool, so the host tick
    # is always qMax(1,qFloor(.5))=1 ms.
    for key,factor in(('rate',1000),):
        value=timing[key]
        if value:
            interval=factor/value
            if not math.isfinite(interval)or math.floor(interval)>2147483647:
                raise ValueError('Native195 '+key+' interval exceeds signed32 milliseconds')


def _native_bool(params,key):
    value=params.get(key,'false')
    if type(value)is bool:return value
    # Krita stores KPP values as QString or QByteArray and getBool() uses
    # QVariant::toBool: only empty, "0" and case-insensitive "false" are
    # false. In particular, whitespace is significant (" false " is true).
    if not isinstance(value,str):raise ValueError('Invalid native195 boolean '+key)
    return value.lower() not in ('','0','false')


def native_timing(params,engine,*,host_only=False):
    from krita_import import enabled,sensor_controls
    from independent_mask190 import COMPONENT190
    timing={'version':2,'rate':0 if host_only else _number(params,'PaintOpSettings/rate',20),
            'hostRate':_number(params,'PaintOpSettings/rate',1),
            'ignoreDistanceSpacing':_native_bool(params,'PaintOpSettings/ignoreSpacing'),
            'updateSpacingBetweenDabs':_native_bool(params,'PaintOpSettings/updateSpacingBetweenDabs')}
    validate_native_intervals(timing)
    notes=[]
    # Krita's checkable Rate sensor uses QVariant::toBool. In the public
    # 195 path bytearray values have already been decoded by native_params.
    # Normalize only these two controls; other noncanonical controls retain
    # their existing guards. An absent UseCurve must retain its true default.
    if engine in RATE_ENGINES:
        params=dict(params)
        for key in ('PressureRate','RateUseCurve'):
            if key in params:params[key]='true' if _native_bool(params,key) else 'false'
    # MyPaint and refresh-only consumers do not instantiate a Rate option.
    if not host_only and engine in RATE_ENGINES and enabled(params.get('PressureRate')):
        token=COMPONENT190.set(True)
        try:controls=sensor_controls(params,'Rate',notes,allow_time=True)
        finally:COMPONENT190.reset(token)
        try:strength=float(params.get('RateValue','1'))
        except(ValueError,TypeError):raise ValueError('Invalid native195 Rate strength')from None
        if not math.isfinite(strength)or not 0<=strength<=1:raise ValueError('Native195 Rate strength outside0..1')
        if any(n['status']=='unsupported'for n in notes)or enabled(params.get('RateUseCurve','true'))and not controls:raise ValueError('Unsupported native195 Rate expression')
        # Native compound expressions already own strength before clamping.
        if strength!=1 and not any('combine'in c for c in controls):
            controls.append({'control':'off','minimum':0,'jitter':0,'curve':[[0,strength],[1,strength]]})
        if controls:timing['rateDynamics']=controls
    return timing,notes


def lower_timing195(data,node,params,name,catalog,external,impl,options,*,host_only=False,_hatching_mask_candidate=False):
    from brush_contract import compatibility,finalize_identity
    engine=node.get('paintopid')
    if engine not in NATIVE_ENGINES:raise ValueError('Unsupported native195 host consumer')
    timing,notes=native_timing(params,engine,host_only=host_only)
    if host_only:
        if engine!='deformbrush':raise ValueError('Host-only timer requires Deform')
        timing['hostOnly']=True
    token=TIMING195.set(True)
    try:result=impl(data,name,catalog,external,0,**options)
    finally:TIMING195.reset(token)
    d=result['descriptor']
    if engine=='tangentnormal' and d['version']==273:d['tangentNormal']['version']=274
    masked_particle = engine == 'particlebrush' and d['version'] == 212
    if not masked_particle:d['version']=195
    b=d.setdefault('behavior',{});b['timing']=timing
    if engine=='tangentnormal':
        from krita_import import enabled
        d['tangentNormal']['sharpnessChecked']=enabled(params.get('PressureSharpness'))
    from krita_tilt215 import upgrade_stationary_rate
    upgrade_stationary_rate(d)
    # Functional refresh randomness follows81: canonical sourceTime and sensor
    # role, not vendor stream order. Child dabs remain their own retained data.
    def bind(value,path):
        if isinstance(value,dict):
            if value.get('control')=='random':value['randomSource']={'kind':'grafettoSourceTime-v1','key':path}
            for key,item in value.items():
                if key not in('brush','randomSource'):bind(item,path+'/'+key)
        elif isinstance(value,list):
            for index,item in enumerate(value):bind(item,path+'/'+str(index))
    bind(b,'behavior')
    for field in ('mixer','sketch','spray','hatching','curveTrace'):
        if field in d:bind(d[field],field)
    result['compatibility'].extend(notes)
    if engine not in RATE_ENGINES:
        from krita_import import enabled
        if enabled(params.get('PressureRate')):result['compatibility'].append(compatibility('nativeIgnored.Rate','This native consumer does not instantiate a Rate option. Copied Rate controls remain in source identity and do not alter the host cadence.','supported'))
    result['compatibility'].append(compatibility('nativeHost195','Canonical native host clock and independent engine timing retained. Refresh-only, line callback, moving bypass and ordinary distance/time roles derive from the retained family payload. Host default1 differs from engine default20; host rate0 suspends callbacks. Recorded sourceTime requests replay without retiming; author-only nonpainting refresh and keyed functional randomness do not claim native RNG order or pixel identity.','supported'))
    result['warnings']=[n['feature']+': '+n['detail']for n in result['compatibility']if n['status']!='supported']
    finalize_identity(d,data)
    bad=[n['feature']for n in result['compatibility']if n['status']=='unsupported']
    if bad:raise ValueError('Unlowered active native195 settings: '+', '.join(bad))
    from stationary195 import validate_portable195
    from convert import validate_portable_profile,validate_portable_dynamics
    # The private masked Hatching bridge validates the complete root after its
    # independent child is attached. Validate the unchanged scheduler here with
    # a material-free projection; never grant this exception to public 195.
    validation=d
    if masked_particle:
        validation={**d,'version':195,'behavior':{k:v for k,v in b.items() if k!='dual'}}
    if _hatching_mask_candidate:
        if engine!='hatchingbrush':raise ValueError('Invalid Hatching mask timer authority')
        validation={k:v for k,v in d.items() if k!='texture'}
        validation['tip']={k:v for k,v in d['tip'].items() if k!='autoNoise'}
        validation['behavior']={k:v for k,v in d['behavior'].items() if k!='erase'}
    validate_portable195(validation,{key:value['size']for key,value in catalog.assets.items()},validate_portable_profile,validate_portable_dynamics,raw_assets={key:(catalog.output/value['file']).read_bytes()for key,value in catalog.assets.items()})
    return result
