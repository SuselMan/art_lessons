"""Krita bd6e8d0 composite-ID resolution on the RGBA8 canvas.

KoColorSpace::compositeOp(id) warns and returns COMPOSITE_OVER for an ID the
colour space never registered (libs/pigment/KoColorSpace.cpp), and
KisPaintopBox::updateCompositeOp swaps such an ID for the default op too.
RgbU8ColorSpace registers addStandardCompositeOps<KoBgrU8Traits> plus In, Out
and Bumpmap; the four *_hdr operators are added only `if constexpr
(!IsIntegerSpace)` (libs/pigment/compositeops/KoCompositeOps.h), and nothing
registers plus, minus, clear, displace, colorize, nocomposition, pass through
or undefined. Those registry IDs are therefore painted exactly with Normal
(OVER) by every paintop. In, Out and Bumpmap are real RGBA8 operators and are
not fallbacks. IDs absent from the registry would also reach OVER in Krita;
the importer keeps its explicit per-engine handling of those (legacy aliases
and rejections) rather than guessing intent.
"""

# libs/pigment/KoCompositeOpRegistry.h, in declaration order.
KRITA_COMPOSITE_IDS=frozenset((
    'normal','erase','in','out','alphadarken','destination-in','destination-atop','xor','or',
    'and','nand','nor','xnor','implication','not_implication','converse','not_converse','plus',
    'minus','add','subtract','inverse_subtract','diff','multiply','divide','arc_tangent',
    'geometric_mean','additive_subtractive','negation','modulo','modulo_continuous',
    'divisive_modulo','divisive_modulo_continuous','modulo_shift','modulo_shift_continuous',
    'equivalence','allanon','parallel','grain_merge','grain_extract','exclusion','hard mix',
    'hard_mix_hdr','hard_mix_photoshop','hard_mix_softer_photoshop','overlay','behind',
    'greater','hard overlay','hard_overlay_hdr','interpolation','interpolation 2x','penumbra a',
    'penumbra b','penumbra c','penumbra d','marker','darken','burn','linear_burn','gamma_dark',
    'shade_ifs_illusions','fog_darken_ifs_illusions','easy burn','lighten','dodge','dodge_hdr',
    'linear_dodge','screen','hard_light','soft_light_ifs_illusions','soft_light_pegtop_delphi',
    'soft_light','soft_light_svg','gamma_light','gamma_illumination','vivid_light',
    'vivid_light_hdr','flat_light','linear light','pin_light','pnorm_a','pnorm_b','super_light',
    'tint_ifs_illusions','fog_lighten_ifs_illusions','easy dodge','luminosity_sai','hue',
    'color','tint','saturation','inc_saturation','dec_saturation','luminize','inc_luminosity',
    'dec_luminosity','hue_hsv','color_hsv','saturation_hsv','inc_saturation_hsv',
    'dec_saturation_hsv','value','inc_value','dec_value','hue_hsl','color_hsl','saturation_hsl',
    'inc_saturation_hsl','dec_saturation_hsl','lightness','inc_lightness','dec_lightness',
    'hue_hsi','color_hsi','saturation_hsi','inc_saturation_hsi','dec_saturation_hsi',
    'intensity','inc_intensity','dec_intensity','copy','copy_red','copy_green','copy_blue',
    'tangent_normalmap','colorize','bumpmap','combine_normal','clear','dissolve','displace',
    'nocomposition','pass through','darker color','lighter color','undefined','reflect','glow',
    'freeze','heat','glow_heat','heat_glow','reflect_freeze','freeze_reflect',
    'heat_glow_freeze_reflect_hybrid','lambert_lighting','lambert_lighting_gamma2.2',
))
OVER_FALLBACK=('hard_mix_hdr','hard_overlay_hdr','dodge_hdr','vivid_light_hdr','plus','minus','clear','displace','colorize','nocomposition','pass through','undefined')


def rgba8_over_fallback(mode):
    """True for registry IDs that Krita resolves to OVER on RGBA8."""
    return mode in OVER_FALLBACK


def over_fallback_detail(mode):
    return ('Krita RGBA8 registers no '+repr(mode)+' operator; KoColorSpace::compositeOp() '
            'falls back to Normal (OVER), which is painted here.')
