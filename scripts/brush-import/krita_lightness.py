"""Compile Krita lightness and source alpha planes at import time.

Behavior references, Krita bd6e8d061d2f0388c5b10278786cf0fe62e3135f:
https://invent.kde.org/graphics/krita/-/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/brush/KisColorfulBrush.cpp
https://invent.kde.org/graphics/krita/-/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/brush/kis_predefined_brush_factory.cpp
KoColorSpaceMaths.h: U8 half is127 (integer255/2), not128.

Uses double tone arithmetic and Qt-style nearest integer rounding; no float32
texture arithmetic and no alpha multiplication of the lightness plane. Native
QImage conversion/ICC and later GPU HSL material are outside this helper.
"""
import math
from PIL import Image
from brush_contract import MAX_PIXELS


def _round(value):
    return math.floor(value+.5) if value>=0 else math.ceil(value-.5)


def adjustment_settings(*, midpoint=127, brightness=0.0, contrast=0.0,
                        adjustment_version=1, auto_midpoint=None):
    """Resolve native migration. None means AutoAdjustMidPoint attr ABSENT.

    Explicit false suppresses legacy migration, just like explicit true.
    Modern settings may contain values already doubled by native migration.
    """
    if type(midpoint) is not int or not 0<=midpoint<=255:
        raise ValueError('Midpoint must be an unsigned8-bit integer')
    if type(adjustment_version) is not int or not -2147483648<=adjustment_version<=2147483647:
        raise ValueError('Unknown lightness adjustment version')
    if auto_midpoint is not None and type(auto_midpoint) is not bool:
        raise ValueError('Auto midpoint must be absent or boolean')
    migrate=adjustment_version<2 and auto_midpoint is None
    for value,lower in ((brightness,-2),(contrast,-1)):
        minimum,maximum=(-1,1) if migrate else (lower,2)
        if not isinstance(value,(int,float)) or not minimum<=value<=maximum:
            raise ValueError('Invalid lightness adjustment')
    if migrate:
        midpoint=min(255,max(0,127+2*(midpoint-127)))
        brightness*=2;contrast*=2
        if contrast<0:
            contrast=1/(1-contrast)-1
    return dict(midpoint=midpoint,brightness=brightness,contrast=contrast,
                auto_midpoint=bool(auto_midpoint))


def compile_lightness_planes(image, *, max_pixels=MAX_PIXELS, **settings):
    """Return (adjustedGray:L, sourceAlpha:L), both native dimensions.

    Auto midpoint uses alpha-weighted, per-pixel rounded Qt gray.
    A zero midpoint uses only the finite upper branch for all pixels. A 255
    midpoint with active nonsaturated transfer still reaches an undefined native
    division, so it remains rejected. Contrast1 has a defined step.
    """
    if not isinstance(image,Image.Image):raise ValueError('Expected decoded PIL image')
    if type(max_pixels) is not int or not 0<max_pixels<=MAX_PIXELS:
        raise ValueError('Invalid lightness pixel budget')
    if min(image.size)<=0 or image.width*image.height>max_pixels:
        raise ValueError('Lightness image exceeds pixel budget')
    resolved=adjustment_settings(**settings)
    rgba=image.convert('RGBA')
    grays=bytearray((11*r+16*g+5*b)//32 for r,g,b,a in rgba.get_flattened_data())
    alpha_plane=rgba.getchannel('A')
    alphas=alpha_plane.tobytes()
    midpoint=resolved['midpoint'];brightness=resolved['brightness'];contrast=resolved['contrast']
    if resolved['auto_midpoint']:
        total_alpha=sum(alphas)
        midpoint=255*sum(_round(gray*alpha/255) for gray,alpha in zip(grays,alphas))/total_alpha if total_alpha else 0
    active=abs(midpoint-127)>.1 or abs(brightness)>1e-12 or abs(contrast)>1e-12
    step=abs(contrast-1)*1e12<=min(abs(contrast),1)
    if active and not step and midpoint==255:
        raise ValueError('Singular native lightness midpoint transfer')
    if active:
        mid_y=127+(128*brightness if brightness>0 else 127*brightness)
        if step:
            grays=bytes(255 if gray>=midpoint else 0 for gray in grays)
        else:
            if contrast>0:
                low=mid_y/(1-contrast)/midpoint if midpoint else 0
                high=(255-mid_y)/(1-contrast)/(255-midpoint)
            else:
                low=mid_y*(1+contrast)/midpoint if midpoint else 0
                high=(255-mid_y)*(1+contrast)/(255-midpoint)
            low_intercept=mid_y-midpoint*low
            high_intercept=mid_y-midpoint*high
            # Krita clamps only one side of each branch before qRgba packs
            # the low eight bits. Migration can produce an inverted slope.
            gray_lookup=bytes(
                (min(255,math.floor(high*gray+high_intercept+.5)) if gray>=midpoint
                 else max(0,math.floor(low*gray+low_intercept+.5)))&255
                for gray in range(256)
            )
            grays=bytes(grays).translate(gray_lookup)
    return Image.frombytes('L',image.size,bytes(grays)),alpha_plane
