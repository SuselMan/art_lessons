"""Grid cell geometry and point colour pickup; no stamp-mask fallback."""
from native_timing195 import clock_enabled, _native_bool
import io,math,re
from pathlib import PurePosixPath
from PIL import Image
from brush_contract import descriptor,finalize_identity,compatibility
from krita_particle import PARTICLE_MODES, PARTICLE_COMPOSITE_MODES


def grid_preset(data,root,params,name,catalog,external):
    from krita_import import enabled,numeric,preset_preview
    native_wash=params.get('PaintOpAction','2')=='2'
    if native_wash and any(clock_enabled(params, k)for k in('Krita/erase','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')):raise ValueError('Grid Wash137 eraser/timed input unsupported')
    # EraserMode overrides the configured composite in KisPaintOpSettings.
    composite=params.get('CompositeOp','normal')
    blend=PARTICLE_MODES.get(composite)
    operator=PARTICLE_COMPOSITE_MODES.get(composite)
    erase=_native_bool(params,'EraserMode') or blend=='erase'
    if not erase and blend is None and operator is None:raise ValueError('Unsupported native Grid composite: '+composite)
    if erase and any(clock_enabled(params,k) for k in ('MaskingBrush/Enabled','AirbrushOption/isAirbrushing')):
        raise ValueError('Grid erase with mask or timed input is unsupported')
    if clock_enabled(params, 'PaintOpSettings/isAirbrushing'):raise ValueError('Grid timed input is not implemented')
    # Native getInt() reads these serialized QString/QByteArray values as
    # decimal integers. Python float() also accepts 4.0 and 1e0, but Qt's
    # toInt() converts those to zero. Native read clamps dimensions to one
    # and substitutes width for a zero diameter. Preserve the original bytes
    # as identity input; normalize only this local copy of source settings.
    params=dict(params)
    nodes={node.get('name'):node for node in root.findall('param')}
    for key in ('Grid/gridWidth','Grid/gridHeight','Grid/diameter','Grid/divisionLevel','GridShape/shape'):
        value=params.get(key)
        if value is not None and not isinstance(value,str):raise ValueError('Unsupported Grid integer type: '+key)
        # Qt QString skips Unicode whitespace, while QByteArray numeric
        # conversion only skips ASCII whitespace. QByteArray was already
        # decoded from base64 by the KPP reader; preserve its original type.
        node=nodes.get(key)
        text=(value.strip(' \t\r\n\v\f') if node is not None and node.get('type')=='bytearray' else value.strip()) if value is not None else None
        if text is not None and re.fullmatch(r'[+-]?[0-9]+',text) is None:
            params[key]='1' if key in ('Grid/gridWidth','Grid/gridHeight') else '0'
        elif text is not None:
            # Qt5 QVariant::toInt parses signed 64-bit text first, then narrows
            # to signed 32 bits; outside signed 64-bit it returns zero. Strip
            # leading zeros before int() so long inputs remain bounded.
            digits=text.lstrip('+-').lstrip('0') or '0'
            n=int(digits) if len(digits)<=19 else 9223372036854775808
            if text.startswith('-'):n=-n
            if n < -9223372036854775808 or n > 9223372036854775807:n=0
            else:n=((n+2147483648)%4294967296)-2147483648
            if key in ('Grid/gridWidth','Grid/gridHeight') and n<=0:n=1
            elif key=='Grid/diameter' and n<0:n=1
            params[key]=str(n)
    def number(key,default,lo,hi):
        v=numeric(params.get('Grid/'+key),default)
        if not math.isfinite(v)or not lo<=v<=hi:raise ValueError('Grid setting outside bounded range: '+key)
        return v
    # read() overwrites the UI struct's initial values. Missing dimensions
    # read as zero and qMax to 1; missing division reads as zero. Missing
    # scale also reads zero. Keep the configured toolbar diameter for an
    # empty grid: changing the diameter cannot create a cell at zero scale.
    raw_scale = params.get('Grid/scale', '0').strip()
    try:scale=float(raw_scale or '0')
    except (TypeError,ValueError):raise ValueError('Invalid Grid scale') from None
    if not math.isfinite(scale) or (scale != 0 and not .01<=scale<=10):raise ValueError('Grid scale outside bounded range')
    width=number('gridWidth',1,1,1024);height=number('gridHeight',1,1,1024);division=number('divisionLevel',0,0,25)
    if int(division)!=division:raise ValueError('Grid division must be integer')
    diameter=numeric(params.get('Grid/diameter'),width)or width
    if not math.isfinite(diameter)or not 1<=diameter<=1000:raise ValueError('Grid diameter outside1..1000')
    shape=numeric(params.get('GridShape/shape'),0)
    if not math.isfinite(shape)or shape!=int(shape)or not 0<=shape<=4:raise ValueError('Unknown Grid shape')
    sample=_native_bool(params,'ColorOption/sampleInputColor')
    d=descriptor(data,'');d.update(version=48,model='mixer',category='wet'if sample else'paint',paperInteraction=0)
    d['tip']={'kind':'round','hardness':1,'aspect':1,'rotation':'fixed','angle':0}
    d['mixer']={'load':0 if sample else 1,'initialLoad':0,'pickup':1 if sample else 0,'strength':1}
    if sample:d['mixer']['source']='previousCanvas'
    d['behavior']={'version':2,'rendering':{'mode':'buildUp','blendMode':'normal' if erase or operator else blend,'accumulation':'directOver','wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'}}
    d['grid']={'version':1,'width':width,'height':height,'scale':scale,'offset':[number('horizontalOffset',0,-1e9,1e9),number('verticalOffset',0,-1e9,1e9)],'division':int(division),'pressureDivision':_native_bool(params,'Grid/pressureDivision'),'border':[number('verticalBorder',0,0,1000),number('horizontalBorder',0,0,1000)],'randomBorder':_native_bool(params,'Grid/randomBorder'),'shape':int(shape),'sampleInput':sample,'colorPerCell':_native_bool(params,'ColorOption/colorPerParticle'),'randomOpacity':_native_bool(params,'ColorOption/useRandomOpacity')}
    if not erase and operator:d['grid']['composite']=operator
    for key,native in [('fillBackground','fillBackground'),('mixBackground','mixBgColor')]:
        if _native_bool(params,'ColorOption/'+native):d['grid'][key]=True
    hsv_qt=_native_bool(params,'ColorOption/useRandomHSV')
    if hsv_qt:
        # KisColorOptionData reads these values with getInt for every active
        # HSV flag, not only when its boolean spelling is noncanonical.
        from brush_numeric import qt_text_int
        hsv={}
        for key,divisor in [('hue',180),('saturation',100),('value',100)]:
            field='ColorOption/'+key
            raw=qt_text_int(params.get(field,'0'),bytearray=nodes.get(field) is not None and nodes[field].get('type')=='bytearray')
            if not math.isfinite(raw)or not -divisor<=raw<=divisor:raise ValueError('Grid HSV outside bounded range: '+key)
            hsv[key]=raw/divisor
        d['grid']['hsv']=hsv
    if any(key in d['grid']for key in ('fillBackground','mixBackground','hsv')):d['version']=70
    if erase:
        d['version']=291
        d['behavior']['erase']=True
    note=compatibility('grid','Fixed world grid, pressure subdivision, borders, five shapes and per-cell/per-request point colour retained. Source is gathered once before each request, with512px bounded sampling and explicit rejection above4096 cells per request. Uses current pre-request canvas rather than a native transaction-old image. GPU edge/line rounding and random streams differ. Captured brush background fill/mix and per-request/cell HSV use deterministic Grafetto streams. Timer input requires its own admission.')
    if native_wash:
        from grid_wash137 import grid_wash137_scope
        if not erase:d['version']=208 if not sample and int(shape)==0 else 137
        d['grid']['sourcePolicy']='canonical-begin-v1'
        d['behavior']['rendering']['accumulation']='alphaDarken'
        # Native Grid has no Flow/Opacity option application. Keep its unit
        # response; captured operation opacity belongs to the final Wash only.
        if not grid_wash137_scope(d):raise ValueError('Grid Wash requires root canonical-BEGIN scope')
        note=compatibility('gridWash',('Foreground colour with canonical-BEGIN gesture identity; ' if not sample else 'Canonical-BEGIN source policy with one captured gesture identity; point sampling and ' )+'per-request RGBA accumulation uses native Grid geometry with unit Flow/Opacity response. External captured operation opacity is applied once. Canonical concurrency ordering, GPU cell-edge/point sampling and native pixel identity are qualified; runtime host/source readiness is required before enabling this staged capability.')
    notes=[note]
    if erase:
        notes.append(compatibility('gridErase','The completed Grid request erases by source alpha during Build-up; Wash applies accumulated coverage to the stroke baseline. GPU geometry and alpha rounding may differ.','supported'))
    im=Image.open(io.BytesIO(data));im.load()
    return {'descriptor':finalize_identity(d,data),'name':root.get('name')or PurePosixPath(name).stem,'source':PurePosixPath(name).name,'preview':preset_preview(im),'sourceDefaults':{'sizePx':diameter if scale == 0 else diameter*scale,'opacity':1,'flow':1},'compatibility':notes,'warnings':[n['feature']+': '+n['detail'] for n in notes]}
