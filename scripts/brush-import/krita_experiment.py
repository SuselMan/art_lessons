"""Nonincremental closed shape with optional native-inspired deformation."""
from native_timing195 import clock_enabled, _native_bool
from color_smudge193 import BLENDS, NATIVE_MODES
from pixel_rgb_modes import PIXEL_RGB_MODES
import io,math
from pathlib import PurePosixPath
from PIL import Image
from brush_contract import descriptor,finalize_identity,compatibility


EXPERIMENT_BLENDS = frozenset(BLENDS) - {'hardMix', 'hardMixPhotoshop', 'kritaHardMix'}

EXPERIMENT_RGB_MODES = {
    **PIXEL_RGB_MODES,
    'soft_light': 'softLightPhotoshop',
    'behind': 'behind',
    'greater': 'greater',
    'alphadarken': 'pixelAlphaDarken',
    'marker': 'pixelMarker',
    'dissolve': 'dissolve',
    'hard mix': 'kritaHardMix',
    'hard_mix_photoshop': 'hardMixPhotoshop',
    'copy': 'pixelCopy',
    'destination-in': 'pixelDestinationIn',
    'destination-atop': 'pixelDestinationAtop',
    'copy_red': 'pixelCopyRed',
    'copy_green': 'pixelCopyGreen',
    'copy_blue': 'pixelCopyBlue',
    'combine_normal': 'pixelCombineNormal',
    'tangent_normalmap': 'pixelTangentNormalMap',
}
EXPERIMENT_CELL_COMPOSITES = frozenset({'pixelCopy', 'pixelDestinationIn', 'pixelDestinationAtop'})
EXPERIMENT_COMPOSITES = frozenset(EXPERIMENT_RGB_MODES.values()) - EXPERIMENT_BLENDS

def experiment_preset(data,root,params,name,catalog,external):
    from krita_import import enabled,numeric,preset_preview
    composite=params.get('CompositeOp','normal')
    erase=_native_bool(params,'EraserMode') or NATIVE_MODES.get(composite)=='erase'
    blend = 'normal' if erase else NATIVE_MODES.get(composite)
    wash_composite = None if erase else EXPERIMENT_RGB_MODES.get(composite)
    if wash_composite in EXPERIMENT_COMPOSITES:
        blend = 'normal'
    elif wash_composite in EXPERIMENT_BLENDS:
        blend = wash_composite
        wash_composite = None
    if blend not in EXPERIMENT_BLENDS:raise ValueError('Unsupported Experiment Wash composite: '+composite)
    fill=numeric(params.get('Experiment/fillType'),0)
    if fill not in (0,1):raise ValueError('Unsupported Experiment fill type')
    if clock_enabled(params, 'PaintOpSettings/isAirbrushing'):raise ValueError('Experiment timed input is not implemented')
    def number(key,default,lo,hi):
        v=numeric(params.get('Experiment/'+key),default)
        if not math.isfinite(v)or not lo<=v<=hi:raise ValueError('Experiment setting outside bounded range: '+key)
        return v
    d=descriptor(data,'');d.update(version=292 if erase else 158 if fill==1 else 50,model='stamp',category='paint',paperInteraction=0);d['tip']={'kind':'round','hardness':1,'aspect':1,'rotation':'fixed','angle':0}
    d['behavior']={'version':2,'rendering':{'mode':'buildUp','blendMode':blend,'accumulation':'directOver','wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'}}
    if erase:d['behavior']['erase']=True
    d['experiment']={'version':1,'displaceEnabled':enabled(params.get('Experiment/displacementEnabled')),'displace':number('displacement',50,0,100),'speedEnabled':enabled(params.get('Experiment/speedEnabled')),'speed':number('speed',50,0,100),'smoothingEnabled':enabled(params.get('Experiment/smoothing')),'smoothing':number('smoothingValue',20,0,1000),'winding':enabled(params.get('Experiment/windingFill')),'hardEdge':enabled(params.get('Experiment/hardEdge'))}
    if wash_composite in EXPERIMENT_CELL_COMPOSITES and d['experiment']['displaceEnabled']:
        raise ValueError('Experiment Wash cell composite with displacement is not supported')
    if wash_composite is not None:d['experiment']['composite']=wash_composite
    if fill==1:d['experiment'].update(fill='canvasPattern',patternPolicy='captured-world-repeat-v1')
    detail='Evolving closed shape replaces stroke coverage. Soft edges use four subpixel samples; curve flattening and bounded simplification can differ from Qt. Native NoSize leaves the shape unchanged.'
    if fill==1:detail+=' Captures the selected canvas pattern with identity world-repeat phase; absent pattern emits no ink.'
    if blend!='normal' or wash_composite is not None:detail+=' Applies the selected composite to the completed shape against the original canvas.'
    if erase:detail+=' The current shape erases against the original canvas using its coverage, fill alpha and stroke opacity.'
    note=compatibility('experiment',detail)
    im=Image.open(io.BytesIO(data));im.load()
    return{'descriptor':finalize_identity(d,data),'name':root.get('name')or PurePosixPath(name).stem,'source':PurePosixPath(name).name,'preview':preset_preview(im),'sourceDefaults':{'sizePx':100,'opacity':1,'flow':1},'compatibility':[note],'warnings':[note['feature']+': '+note['detail']]}
