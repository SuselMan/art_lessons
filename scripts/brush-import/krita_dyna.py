"""Bounded legacy DynaDraw circles; reject unknown paint actions explicitly."""
import io,math
from pathlib import PurePosixPath
from PIL import Image
from brush_contract import descriptor,finalize_identity,compatibility
from native_timing195 import clock_enabled

def dyna_preset(data,root,params,name,catalog,external):
    from krita_import import enabled,preset_preview
    if params.get('CompositeOp','normal')!='normal' or enabled(params.get('EraserMode')) or enabled(params.get('Krita/erase')) or any(clock_enabled(params,k)for k in ('AirbrushOption/isAirbrushing','PaintOpSettings/isAirbrushing')):raise ValueError('DynaDraw composition or timer is unsupported')
    def number(key,default):
        try:return float(params.get(key,default))
        except (ValueError,TypeError,OverflowError):raise ValueError('Invalid DynaDraw value: '+key)from None
    # Krita 3 serialized the native option with this misspelling. Treat either
    # spelling as enabled when they conflict so the second circle is never lost.
    two_circles=any(enabled(params.get(key)) for key in ('Dyna/useTwoCirles','Dyna/useTwoCircles'))
    if params.get('PaintOpAction') != '1':raise ValueError('DynaDraw Wash or unrecognized painting mode is unsupported')
    if number('Dyna/action',0)!=0 or enabled(params.get('Dyna/enableLine')):raise ValueError('DynaDraw supports the circle action only')
    # Legacy Krita reads an absent diameter as zero; zero is outside the
    # supported polygon profile and must not silently become a visible circle.
    mass=number('Dyna/mass',0);drag=number('Dyna/drag',0);diameter=number('Dyna/diameter',0)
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
