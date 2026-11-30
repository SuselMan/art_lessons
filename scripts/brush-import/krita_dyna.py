"""Legacy DynaDraw painting actions and their portable numeric bounds."""
import io,math
from pathlib import PurePosixPath
from PIL import Image
from brush_contract import descriptor,finalize_identity,compatibility
from native_timing195 import clock_enabled, _native_bool
from brush_numeric import qt_text_int

def dyna_preset(data,root,params,name,catalog,external):
    from krita_import import enabled,preset_preview
    if params.get('CompositeOp','normal')!='normal' or _native_bool(params,'EraserMode') or enabled(params.get('Krita/erase')) or any(clock_enabled(params,k)for k in ('AirbrushOption/isAirbrushing','PaintOpSettings/isAirbrushing')):raise ValueError('DynaDraw composition or timer is unsupported')
    def number(key,default):
        try:return float(params.get(key,default))
        except (ValueError,TypeError,OverflowError):raise ValueError('Invalid DynaDraw value: '+key)from None
    # Krita 3 reads only the historically misspelled key; the correctly
    # spelled property does not activate the second circle.
    two_circles=_native_bool(params,'Dyna/useTwoCirles')
    # paintIncremental compares getInt("PaintOpAction", WASH) to BUILDUP.
    action_node=next((p for p in reversed(root.findall('param')) if p.get('name')=='PaintOpAction'),None)
    bytearray=action_node is not None and action_node.get('type')=='bytearray'
    raw=params.get('PaintOpAction','2')
    if bytearray:raw=raw.split('\x00',1)[0]
    # Python strips these four ASCII separators; QChar::isSpace does not.
    wash=any(c in raw for c in '\x1c\x1d\x1e\x1f') or qt_text_int(raw,bytearray=bytearray)!=1
    # Krita 3 reads a double into quint8: finite values in [0, 1) truncate
    # to the circle action. Actions 1..3 use the same truncation.
    action=number('Dyna/action',0)
    if not math.isfinite(action) or not 0<=action<4:raise ValueError('Unknown DynaDraw action')
    action=int(action)
    def uint16(key):
        node=next((n for n in reversed(root.findall('param')) if n.get('name')==key),None)
        if node is not None and node.get('type') not in (None,'bytearray'):
            raise ValueError('Unsupported DynaDraw integer encoding')
        return qt_text_int(params.get(key,'0'),bytearray=node is not None and node.get('type')=='bytearray') & 0xffff
    def bounded(key,lo,hi):
        value=number(key,0)
        if not math.isfinite(value) or not lo<=value<=hi:raise ValueError('DynaDraw value outside bounds: '+key)
        return value
    mass=bounded('Dyna/mass',0,1);drag=bounded('Dyna/drag',0,1)
    diameter=uint16('Dyna/diameter') if action==0 else 0
    if diameter>1000:raise ValueError('DynaDraw circle diameter exceeds native UI')
    line=_native_bool(params,'Dyna/enableLine')
    dyna={'version':2 if two_circles else 1,'mass':mass,'drag':drag,'diameter':diameter}
    if two_circles:dyna['twoCircles']=True
    if wash or action or line or diameter>32:
        count=uint16('Dyna/lineCount') if action==3 else 0
        if count>99:raise ValueError('DynaDraw line count exceeds native UI')
        dyna.update(version=3,action=action,enableLine=line,twoCircles=two_circles and action==0,
                    width=bounded('Dyna/width',0,15) if action in (1,2) else 0,
                    widthRange=bounded('Dyna/widthRange',-99,99.99) if action in (1,2) else 0,
                    fixedAngle=_native_bool(params,'Dyna/useFixedAngle') and action!=0,
                    angle=bounded('Dyna/angle',0,360) if action!=0 and _native_bool(params,'Dyna/useFixedAngle') else 0,
                    lineCount=count,lineSpacing=bounded('Dyna/lineSpacing',0,99.99) if action==3 else 0)
    d=descriptor(data,'');d.update(version=278 if dyna['version']==3 else 210,model='stamp',category='paint',paperInteraction=0,spacing=.2,flow=1,opacity=1,tip={'kind':'round','hardness':1,'aspect':1,'rotation':'fixed','angle':0},dyna=dyna,behavior={'version':2,'rendering':{'mode':'buildUp','blendMode':'normal','accumulation':'alphaDarken' if wash else 'directOver','wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'}})
    note=compatibility('dynaDraw','Legacy filtered movement and selected drawing action retained. Host callback subdivision and raster rounding may differ from Krita 3.')
    im=Image.open(io.BytesIO(data));im.load()
    return {'descriptor':finalize_identity(d,data),'name':root.get('name')or PurePosixPath(name).stem,'source':PurePosixPath(name).name,'preview':preset_preview(im),'sourceDefaults':{'sizePx':max(.01,int(diameter)),'opacity':1,'flow':1},'compatibility':[note],'warnings':[note['feature']+': '+note['detail']]}
