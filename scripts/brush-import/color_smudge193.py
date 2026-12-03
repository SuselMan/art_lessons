"""Closed whole Color Smudge admission; no public component capability."""
from contextvars import ContextVar
import math
COMPONENT193=ContextVar('native_color_smudge193',default=False)
BLENDS=('normal','multiply','screen','overlay','darken','lighten','colorBurn','linearBurn','colorDodge','add','subtract','difference','exclusion','softLight','hardLight','divide','linearLight','vividLight','pinLight','hardMix','darkerColor','lighterColor','hue','saturation','color','luminosity','hardMixPhotoshop','kritaHardMix')
COMPOSITES=(*BLENDS,'dodge','burn','grainMerge','grainExtract','negation','erase','parallel','behind')
# Wash merge ops outside BLENDS; rendering.blendMode stays normal.
WASH_COMPOSITES=('grainMerge','grainExtract','negation','parallel','behind','erase')
NATIVE_MODES={'normal':'normal','multiply':'multiply','screen':'screen','overlay':'overlay','darken':'darken','lighten':'lighten','burn':'colorBurn','dodge':'colorDodge','linear_burn':'linearBurn','linear_dodge':'add','add':'add','subtract':'subtract','diff':'difference','exclusion':'exclusion','soft_light':'softLight','soft_light_svg':'softLight','hard_light':'hardLight','divide':'divide','hue':'hue','saturation':'saturation','color':'color','luminosity':'luminosity','linear light':'linearLight','vivid_light':'vividLight','pin_light':'pinLight','hard mix':'kritaHardMix','hard_mix_photoshop':'hardMixPhotoshop','darker color':'darkerColor','lighter color':'lighterColor','grain_merge':'grainMerge','grain_extract':'grainExtract','negation':'negation','erase':'erase','destination-out':'erase'}
NATIVE_MODES['parallel']='parallel'
NATIVE_MODES['behind']='behind'
# #872 smudge modes: Krita v6 KoColorSpace::compositeOp() (KoColorSpace.cpp:371-386)
# resolves the saved CompositeOp in RGBA8. KoCompositeOps.h addStandardCompositeOps
# registers the GenericSC/GenericHSL/binary ops below for integer spaces, and
# KisColorSmudgeStrategyBase uses that op as the foreground colour-rate op. They reuse
# the existing Pixel kernels (brushBlend codes); NATIVE_MODES stays as other engines use it.
from pixel_rgb_modes import PIXEL_RGB_MODES
from pixel_modulo import MODULO_MODES
# Modulo needs the Pixel lookup table and luminosity_sai is KoCompositeOpGenericSCAlpha:
# neither fits the GenericSC foreground bank, so they are Wash merge ops only.
FOREGROUND_MODES={k:v for k,v in PIXEL_RGB_MODES.items() if k not in NATIVE_MODES and k not in MODULO_MODES and k!='luminosity_sai'}
WASH_ONLY_MODES={**{m:m for m in MODULO_MODES},'luminosity_sai':'luminositySAI','greater':'greater','dissolve':'dissolve'}
# Not registered for RGBA8 (HDR ops are float-only; the rest are never registered):
# KoColorSpace::compositeOp() warns and returns COMPOSITE_OVER.
OVER_FALLBACK=('hard_mix_hdr','hard_overlay_hdr','dodge_hdr','vivid_light_hdr','plus','minus','clear','displace','colorize','nocomposition','pass through','undefined')
REJECTED_MODES={
 **{k:'non-GenericSC alpha op as Color Smudge composite' for k in('alphadarken','destination-in','destination-atop','marker','in','out','bumpmap')},
 'copy':'Copy Wash merges whole 64px temporary cells and Copy foreground replaces alpha; no smudge kernel',
 **{k:'channel copy op has no Color Smudge kernel' for k in('copy_red','copy_green','copy_blue')},
 **{k:'normal-map op has no Color Smudge kernel' for k in('tangent_normalmap','combine_normal')},
}
SMUDGE_MODES={**NATIVE_MODES,**FOREGROUND_MODES,**WASH_ONLY_MODES,**{k:'normal' for k in OVER_FALLBACK}}
EXTENDED_FOREGROUND=tuple(dict.fromkeys(v for v in FOREGROUND_MODES.values() if v not in BLENDS and v not in COMPOSITES))
COMPOSITES=(*COMPOSITES,*EXTENDED_FOREGROUND)
WASH_COMPOSITES=(*WASH_COMPOSITES,*EXTENDED_FOREGROUND,*WASH_ONLY_MODES.values())
WASH_ONLY=tuple(WASH_ONLY_MODES.values())
def scope193(d,*,clock195=False):
    obj=lambda v:isinstance(v,dict)
    unit=lambda v:type(v)in(int,float)and math.isfinite(v)and 0<=v<=1
    if not obj(d)or type(d.get('version'))is not int or d['version']!=(195 if clock195 else 193) or d.get('model')!='mixer'or d.get('paperInteraction')!=0 or not all(obj(d.get(k))for k in('mixer','tip','behavior')):return False
    if any(k in d for k in('wet','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal')):return False
    t=d['tip'];m=d['mixer'];b=d['behavior'];r=b.get('rendering')
    if t.get('kind')not in('round','procedural','bitmap')or'alphaThreshold'in t or any(k in b for k in('dual','wetMix','taper','edgeBleed','grain','softness'))or not clock195 and 'timing'in b:return False
    # Saved Wash: alpha-darken stroke scratch merged with the preset composite.
    wash=obj(r)and r.get('accumulation')=='alphaDarken'
    if not obj(r)or r.get('mode')!='buildUp'or r.get('blendMode')not in(BLENDS if wash else('normal',))or r.get('wetEdges',0)!=0 or r.get('burntEdges',0)!=0 or r.get('accumulation')not in('directOver','alphaDarken')or r.get('gammaCorrect')is True or r.get('luminance')is True:return False
    if set(m)-{'load','pickup','strength','initialLoad','smearAlpha','source','pickupDynamics','sampling','foreground','colorRateComposite','algorithm','paintThickness','washComposite'}or m.get('load')!=0 or m.get('initialLoad')!=0 or not unit(m.get('pickup'))or m.get('strength')!=1 or m.get('source')not in('previousCanvas','projectionCanvas')or type(m.get('smearAlpha'))is not bool or m.get('colorRateComposite')not in(('alphaDarken',)if wash else COMPOSITES):return False
    # Lightness stays out: Krita drops interstroke data for indirect strokes.
    if wash and('material'in t or'paintThickness'in m or b.get('erase')is True):return False
    if 'washComposite'in m and(not wash or m['washComposite']not in WASH_COMPOSITES or r.get('blendMode')!='normal'):return False
    if 'algorithm'in m and m['algorithm']not in('krita-mask','krita-stamp'):return False
    if m.get('algorithm')=='krita-stamp'and'color'not in t or'color'in t and m.get('algorithm')!='krita-stamp':return False
    if 'material'in t and(not obj(t['material'])or t['material'].get('kind')!='lightness'or t['material'].get('strength')!=1 or m.get('algorithm')!='krita-mask'or m.get('source')!='previousCanvas'or'paintThickness'not in m):return False
    if 'paintThickness'in m and 'material'not in t:return False
    if 'sampling'in m:
        q=m['sampling'];modern='algorithm'in m
        dynamics=q.get('radiusDynamics') if obj(q) else None
        maximum=1 if modern and not (isinstance(dynamics,list) and dynamics) else 3
        if not obj(q)or q.get('mode')!=('maskMean'if modern else'adaptiveMean')or type(q.get('radius'))not in(int,float)or not math.isfinite(q['radius'])or not 0<=q['radius']<=maximum:return False
    if m.get('colorRateComposite')=='erase'and b.get('erase')is not True or b.get('erase')is True and m.get('colorRateComposite')!='erase':return False
    if 'sourceGeometry'in t:
        g=t['sourceGeometry']
        if t.get('kind')!='bitmap'or 'animation'in t or'imageSampling'in t or not obj(g)or set(g)!={'version','width','height'}or type(g.get('version'))is not int or g['version']!=1 or any(type(g.get(k))is not int or not 1<=g[k]<=2048 for k in('width','height')):return False
    if 'texture'in d:
        from texture_combinations191 import APPLICATIONS
        x=d['texture'];a=x.get('application')if obj(x)else None
        if not obj(x)or'material'in x or not obj(a)or a.get('mode')not in APPLICATIONS or type(a.get('soft'))is not bool:return False
    if d.get('flow')!=1 or d.get('flowPer')!='stamp':return False
    flat=d.get('flowByPressure')
    if not isinstance(flat,list)or len(flat)<2 or any(not isinstance(p,list)or len(p)!=2 or not unit(p[0])or type(p[1])not in(int,float)or p[1]!=1 for p in flat):return False
    if any(obj(b.get(k))and any(target in b[k]for target in('flow','softness','sharpness'))for k in('dynamics','modulations')):return False
    def scatter_policies(v):
        if isinstance(v,dict):return ([v] if isinstance(v.get('combine'),dict) and v['combine'].get('policy')=='native-scatter-v1' else [])+[c for x in v.values() for c in scatter_policies(x)]
        return [c for x in v for c in scatter_policies(x)] if isinstance(v,list) else []
    policies=scatter_policies(d)
    if policies:
        controls=b.get('modulations',{}).get('scatter',[]) if obj(b.get('modulations')) else []
        scatter=d.get('scatter')
        if len(policies)!=1 or not isinstance(controls,list) or len(controls)!=1 or controls[0] is not policies[0] or not obj(scatter) or type(scatter.get('radius')) not in(int,float) or not 0<=scatter['radius']<=5 or policies[0]['combine'].get('constant')!=scatter['radius']:return False
    return True

def validate_smudge193(d,parent=None):
    if parent is not None or not scope193(d):raise ValueError('Color Smudge193 requires closed whole native canvas strategy')

def validate_smudge193_portable(d,sizes,profile,dynamics,parent=None):
    validate_smudge193(d,parent)
    from independent_mask190 import validate_mask190_portable
    validate_mask190_portable(d,sizes,lambda node,**kw:profile(node,parent=parent,smudge193=True),dynamics,parent,role_validator=lambda node,p:node is d and p is None)
    from convert import validate_portable_mixer
    validate_portable_mixer(d,smudge193=True)
