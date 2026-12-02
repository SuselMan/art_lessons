"""Fixed-step particle spring population, independent of stamp shapes."""
from native_timing195 import clock_enabled, _native_bool
import io,math
from pathlib import PurePosixPath
from PIL import Image
from brush_contract import descriptor,finalize_identity,compatibility
from color_smudge193 import NATIVE_MODES
from pixel_rgb_modes import PIXEL_RGB_MODES

PARTICLE_MODES = {
    key: value for key, value in NATIVE_MODES.items()
    if key != 'soft_light' and value not in {
        'behind', 'parallel', 'grainMerge', 'grainExtract', 'negation',
        'kritaHardMix', 'hardMixPhotoshop',
    }
}
PARTICLE_MODES.update({key: PIXEL_RGB_MODES[key] for key in ('inverse_subtract', 'equivalence')})
PARTICLE_BLENDS = frozenset(PARTICLE_MODES.values()) - {'erase'}
PARTICLE_COMPOSITE_MODES = {
    key: mode for key, mode in PIXEL_RGB_MODES.items()
    if key not in ('inverse_subtract', 'equivalence')
}
PARTICLE_COMPOSITE_MODES.update({
    'soft_light': 'softLightPhotoshop',
    'hard mix': 'kritaHardMix',
    'hard_mix_photoshop': 'hardMixPhotoshop',
    'behind': 'pixelBehind',
    'greater': 'pixelGreater',
    'alphadarken': 'pixelAlphaDarken',
    'marker': 'pixelMarker',
    'dissolve': 'dissolve',
    'copy': 'pixelCopy',
    'destination-in': 'pixelDestinationIn',
    'destination-atop': 'pixelDestinationAtop',
    'copy_red': 'pixelCopyRed',
    'copy_green': 'pixelCopyGreen',
    'copy_blue': 'pixelCopyBlue',
    'combine_normal': 'pixelCombineNormal',
    'tangent_normalmap': 'pixelTangentNormalMap',
})
PARTICLE_COMPOSITES = frozenset(PARTICLE_COMPOSITE_MODES.values())


def valid_particle_composite(particle, behavior, rendering):
    if 'composite' not in particle:
        return True
    mode = particle['composite']
    return (isinstance(mode, str) and mode in PARTICLE_COMPOSITES
            and isinstance(rendering, dict) and rendering.get('blendMode') == 'normal'
            and not behavior.get('erase'))



def particle_preset(data,root,params,name,catalog,external,*,timed_input=False):
    from krita_import import enabled,numeric,preset_preview
    composite=params.get('CompositeOp','normal')
    blend=PARTICLE_MODES.get(composite)
    mode=PARTICLE_COMPOSITE_MODES.get(composite)
    erase=_native_bool(params,'EraserMode') or blend=='erase'
    if not erase and blend is None and mode is None:raise ValueError('Unsupported native Particle composite: '+composite)
    # KisPaintingModeOptionData::read defaults missing PaintOpAction to Wash.
    action=params.get('PaintOpAction','2')
    if action not in ('1','2'):raise ValueError('Unsupported Particle PaintingMode')
    if erase and (_native_bool(params,'Krita/erase') or any(clock_enabled(params,k) for k in ('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'))):
        raise ValueError('Timed Particle erase requires the native host clock')
    flag=params.get('MaskingBrush/Enabled','').strip().lower()
    if flag not in ('','false','0','true','1'):raise ValueError('Unknown Particle masking brush flag')
    # Krita's freehand renderer only instantiates the mask under indirect
    # painting; Particle BuildUp paints directly, so its copied flag is inert.
    ignored_mask=flag in ('true','1') and action=='1'
    if flag in ('true','1') and action=='2':raise ValueError('Particle Wash masking brush is not implemented')
    timer=clock_enabled(params, 'PaintOpSettings/isAirbrushing');rate_controls=[]
    if (timer or clock_enabled(params, 'AirbrushOption/isAirbrushing'))and not timed_input:raise ValueError('Particle timed input requires explicit closed157 opt-in')
    if timed_input and (timer or clock_enabled(params, 'AirbrushOption/isAirbrushing')):
        if not timer or enabled(params.get('PaintOpSettings/ignoreSpacing'))or enabled(params.get('Krita/erase')):raise ValueError('Particle157 requires root directOver static native timer')
        from native_pressure_rate import native_pressure_rate
        timing=native_pressure_rate(params);rate_controls=timing.get('rateDynamics',[])
    def number(key,default,lo,hi,integer=False):
        v=numeric(params.get('Particle/'+key),default)
        if not math.isfinite(v)or not lo<=v<=hi or integer and int(v)!=v:raise ValueError('Particle setting outside bounded range: '+key)
        return int(v)if integer else v
    p={'version':1,'count':number('count',50,1,500,True),'iterations':number('iterations',10,1,300,True),'gravity':number('gravity',.989,-1,1),'weight':number('weight',.2,0,1),'scaleX':number('scaleX',.3,-10,10),'scaleY':number('scaleY',.3,-10,10)}
    signed=min(p['gravity'],p['scaleX'],p['scaleY'])<0
    wide=signed or p['count']*p['iterations']>16384
    if wide and timer:raise ValueError('Wide Particle timer requires native timed scope')
    d=descriptor(data,'');d.update(version=49,model='stamp',category='line',paperInteraction=0)
    d['tip']={'kind':'round','hardness':1,'aspect':1,'rotation':'fixed','angle':0}
    d['behavior']={'version':2,'rendering':{'mode':'buildUp','blendMode':'normal' if erase or mode else blend,'accumulation':'directOver','wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'}};d['particle']=p
    if erase:d['behavior']['erase']=True
    elif mode:p['composite']=mode
    if erase and action=='1':
        from particle_erase232 import particle_erase232_scope
        d['version']=232
        if not wide and not particle_erase232_scope(d):raise ValueError('Invalid Particle Erase232 scope')
    if action=='2':
        if enabled(params.get('Krita/erase')):raise ValueError('Particle Wash134 eraser is not implemented')
        from particle_wash134 import particle_wash134_scope
        d['version']=293 if erase else 134;d['behavior']['rendering']['accumulation']='alphaDarken'
        if not wide and not particle_wash134_scope(d):raise ValueError('Particle Wash134 combination is outside the closed root scope')
    if timer:
        from particle_timer157 import particle_timer157_scope
        d['version']=166 if action=='2'else(163 if rate_controls else 157);d['behavior']['timing']=timing
        if not particle_timer157_scope(d):raise ValueError('Particle157 outside closed scope')
    note=compatibility('particle','Fixed0.00003 integration, initial absolute next-position, per-particle acceleration, gravity, axis force and iterative bilinear additive deposits retained. No native Size option; Grafetto size does not alter solver. GPU U8/bilinear rounding differs. Supports up to 16384 points per ordinary input request.')
    if d['version'] in (134,293):note=compatibility('particleWash','Existing additive bilinear solver output is grouped once per logical request, then creamy Wash at unit request opacity; captured external gesture opacity projects once. Native solver/RNG/U8 identity is not claimed.','approximate')
    if d['version']==157:note=compatibility('particleTimer157','Static root native Particle timer uses existing author F64 clock; moving inputs remain one native solver request, stationary inputs use elapsed81 timing. Replay consumes recorded requests without retiming. Source-time/RNG order is functionally qualified, not native sequence identity.','supported')
    if d['version']==163:note=compatibility('particleRate163','Checked native Rate pressure/constant factors and strength use existing author clock81 interval=(1000/baseRate)/factor; zero factor disables painting until native periodic timing refresh. Moving Particle inputs remain one request and do not refresh/spend/reset stationary timing; recorded F64 requests replay without retiming. No fuzzy/combined sensors or native sequence identity claim.','supported')
    if d['version']==166:note=compatibility('particleWashTimer166','Native Airbrush/checked Rate schedule existing author81 requests independently of indirect Wash. Each complete additive Particle request uses existing134 unit-opacity Wash kernel, captured external opacity once; moving bypass and stationary partial accumulator retained. Recorded sourceTime/RNG requests replay without retiming; no native RNG/U8 identity claim.','supported')
    if d['version']==232:note=compatibility('particleErase232','Each request first accumulates bilinear particle coverage, then erases through the captured brush role. Native particle position, U8 rounding and exact pixels are not claimed.','approximate')
    if wide:
        from particle_wash134 import particle_wide_scope
        d['version']=272 if signed else 271
        if not particle_wide_scope(d):raise ValueError('Invalid wide Particle root scope')
        note=compatibility('particleWide271','Up to 500 × 300 ordered bilinear deposits per input, bounded by available tile memory. GPU rounding can differ from Krita.','approximate')
    if signed:note=compatibility('particleSigned272','Signed forces retain the native solver trajectory. Deposits use the rounded particle centre and finite sheet bounds. GPU rounding can differ from Krita.','approximate')
    if erase and action=='2':note=compatibility('particleWashErase','Each solver request contributes to the indirect Wash layer; its alpha erases the original canvas once at the captured stroke opacity. GPU rounding can differ from Krita.','approximate')
    im=Image.open(io.BytesIO(data));im.load()
    notes=[note]
    if ignored_mask:notes.append(compatibility('nativeIgnored.particleBuildUpMask','Krita freehand applies its masking brush only in indirect painting; BuildUp paints without the copied mask.','supported'))
    return{'descriptor':finalize_identity(d,data),'name':root.get('name')or PurePosixPath(name).stem,'source':PurePosixPath(name).name,'preview':preset_preview(im),'sourceDefaults':{'sizePx':100,'opacity':1,'flow':1},'compatibility':notes,'warnings':[note['feature']+': '+note['detail']]}
