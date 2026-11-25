"""Bounded legacy DynaDraw circles; reject unknown paint actions explicitly."""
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
    if params.get('PaintOpAction') != '1':raise ValueError('DynaDraw Wash or unrecognized painting mode is unsupported')
    # Krita 3 reads a double into quint8: finite values in [0, 1) truncate
    # to the circle action without relying on out-of-range C++ conversions.
    action=number('Dyna/action',0)
    if not math.isfinite(action) or not 0<=action<1 or _native_bool(params,'Dyna/enableLine'):raise ValueError('DynaDraw supports the circle action only')
    # Legacy Krita reads an absent diameter as zero; zero is outside the
    # supported polygon profile and must not silently become a visible circle.
    mass=number('Dyna/mass',0);drag=number('Dyna/drag',0)
    diameter_node=next((n for n in reversed(root.findall('param')) if n.get('name')=='Dyna/diameter'),None)
    if diameter_node is not None and diameter_node.get('type') not in (None,'bytearray'):
        raise ValueError('Unsupported DynaDraw diameter encoding')
    diameter=qt_text_int(params.get('Dyna/diameter','0'),bytearray=diameter_node is not None and diameter_node.get('type')=='bytearray') & 0xffff
    if not all(math.isfinite(v) for v in (mass,drag,diameter)) or not 0<=mass<=1 or not 0<=drag<=1 or int(diameter)!=diameter or not 3<=diameter<=32:raise ValueError('DynaDraw values outside bounded range')
    # Krita 3 (plugins/paintops/dynadraw/dyna_brush.cpp, drawSegment) draws the
    # circle at the previous filtered position and, with the native second
    # circle flag, a second circle of the same radius at the current position.
    dyna={'version':2 if two_circles else 1,'mass':mass,'drag':drag,'diameter':int(diameter)}
    if two_circles:dyna['twoCircles']=True
    d=descriptor(data,'');d.update(version=210,model='stamp',category='paint',paperInteraction=0,spacing=.2,flow=1,opacity=1,tip={'kind':'round','hardness':1,'aspect':1,'rotation':'fixed','angle':0},dyna=dyna,behavior={'version':2,'rendering':{'mode':'buildUp','blendMode':'normal','accumulation':'directOver','wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'}})
    note=compatibility('dynaDraw','Legacy damped cursor and velocity-sized polygon circles are retained; host input subdivision and edge antialiasing may differ from Krita 3.')
    im=Image.open(io.BytesIO(data));im.load()
    return {'descriptor':finalize_identity(d,data),'name':root.get('name')or PurePosixPath(name).stem,'source':PurePosixPath(name).name,'preview':preset_preview(im),'sourceDefaults':{'sizePx':int(diameter),'opacity':1,'flow':1},'compatibility':[note],'warnings':[note['feature']+': '+note['detail']]}
