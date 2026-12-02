"""Legacy DynaDraw painting actions and their portable numeric bounds."""
import io,math
from pathlib import PurePosixPath
from PIL import Image
from brush_contract import descriptor,finalize_identity,compatibility
from native_timing195 import _native_bool
from brush_numeric import qt_text_int,qt_paintop_action
from dyna_scope import DYNA_BLEND_MODES

def dyna_preset(data,root,params,name,catalog,external):
    from krita_import import enabled,preset_preview
    composite=params.get('CompositeOp','normal')
    erase=_native_bool(params,'EraserMode') or composite=='erase'
    blend='normal' if erase else DYNA_BLEND_MODES.get(composite)
    if blend is None or enabled(params.get('Krita/erase')):
        raise ValueError('Unsupported DynaDraw composition: '+composite)
    timing=None
    # Krita 3's QTimer takes milliseconds directly from the legacy option.
    if _native_bool(params,'AirbrushOption/isAirbrushing'):
        node=next((p for p in reversed(root.findall('param')) if p.get('name')=='AirbrushOption/rate'),None)
        bytearray=node is not None and node.get('type')=='bytearray'
        text=params.get('AirbrushOption/rate','0')
        rate=qt_text_int(text.partition('\x00')[0] if bytearray else text,bytearray=bytearray)
        if rate<0:raise ValueError('Invalid DynaDraw airbrush interval')
        timing={'version':1,'rate':1000/max(1,rate),'ignoreDistanceSpacing':True}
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
    wash=qt_paintop_action(raw,bytearray=bytearray)!='1'
    # Krita 3 reads a double into quint8: finite values in [0, 1) truncate
    # to the circle action. Actions 1..3 use the same truncation.
    action=number('Dyna/action',0)
    if not math.isfinite(action) or not 0<=action<4:raise ValueError('Unknown DynaDraw action')
    action=int(action)
    def uint16(key):
        node=next((n for n in reversed(root.findall('param')) if n.get('name')==key),None)
        if node is not None and node.get('type') not in (None,'string','internal','bytearray'):
            raise ValueError('Unsupported DynaDraw integer encoding')
        bytearray=node is not None and node.get('type')=='bytearray'
        text=params.get(key,'0')
        if bytearray:text=text.partition('\x00')[0]
        return qt_text_int(text,bytearray=bytearray) & 0xffff
    def bounded(key,lo,hi):
        value=number(key,0)
        if not math.isfinite(value) or not lo<=value<=hi:raise ValueError('DynaDraw value outside bounds: '+key)
        return value
    mass=bounded('Dyna/mass',0,1);drag=bounded('Dyna/drag',0,1)
    diameter=uint16('Dyna/diameter') if action==0 else 0
    if diameter>1000:raise ValueError('DynaDraw circle diameter exceeds native UI')
    line=_native_bool(params,'Dyna/enableLine')
    count=uint16('Dyna/lineCount') if action==3 else 0
    if count>99:raise ValueError('DynaDraw line count exceeds native UI')
    fixed_angle=action!=0 and _native_bool(params,'Dyna/useFixedAngle')
    dyna=dict(version=3,mass=mass,drag=drag,diameter=diameter,action=action,
              enableLine=line,twoCircles=two_circles and action==0,
              width=bounded('Dyna/width',0,15) if action in (1,2) else 0,
              widthRange=bounded('Dyna/widthRange',-99,99.99) if action in (1,2) else 0,
              fixedAngle=fixed_angle,angle=bounded('Dyna/angle',0,360) if fixed_angle else 0,
              lineCount=count,lineSpacing=bounded('Dyna/lineSpacing',0,99.99) if action==3 else 0)
    d=descriptor(data,'');d.update(version=278,model='stamp',category='paint',paperInteraction=0,spacing=.2,flow=1,opacity=1,tip={'kind':'round','hardness':1,'aspect':1,'rotation':'fixed','angle':0},dyna=dyna,behavior={'version':2,'rendering':{'mode':'buildUp','blendMode':blend,'accumulation':'alphaDarken' if wash else 'directOver','wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'}})
    if erase:d['behavior']['erase']=True
    if timing:d['behavior']['timing']=timing
    note=compatibility('dynaDraw','Legacy filtered movement and selected drawing action retained. Host callback subdivision and raster rounding may differ from Krita 3.')
    im=Image.open(io.BytesIO(data));im.load()
    return {'descriptor':finalize_identity(d,data),'name':root.get('name')or PurePosixPath(name).stem,'source':PurePosixPath(name).name,'preview':preset_preview(im),'sourceDefaults':{'sizePx':max(.01,int(diameter)),'opacity':1,'flow':1},'compatibility':[note],'warnings':[note['feature']+': '+note['detail']]}
