"""LittleCMS input with high precision for captured Krita gradient stops."""

from contextlib import ExitStack
from ctypes import CDLL, c_double, c_float, c_int, c_uint16, c_uint32, c_ubyte, c_void_p, create_string_buffer
from ctypes.util import find_library
from functools import lru_cache
import math


@lru_cache(maxsize=1)
def _lcms():
    name = find_library('lcms2')
    if not name:
        raise ValueError('LittleCMS is required for high precision gradient ICC colors')
    library = CDLL(name)
    signatures = (
        ('cmsOpenProfileFromMem', c_void_p, (c_void_p, c_uint32)),
        ('cmsCloseProfile', c_int, (c_void_p,)),
        ('cmsCreate_sRGBProfile', c_void_p, ()),
        ('cmsFormatterForColorspaceOfProfile', c_uint32, (c_void_p, c_uint32, c_int)),
        ('cmsCreateTransform', c_void_p, (c_void_p, c_uint32, c_void_p, c_uint32, c_uint32, c_uint32)),
        ('cmsDeleteTransform', None, (c_void_p,)),
        ('cmsDoTransform', None, (c_void_p, c_void_p, c_void_p, c_uint32)),
    )
    for function, result_type, parameter_types in signatures:
        entry = getattr(library, function)
        entry.restype = result_type
        entry.argtypes = parameter_types
    return library


def gradient_icc_to_srgb(model, values, profile, bit_depth):
    expected_space = {'RGB': 'RGB', 'Gray': 'GRAY', 'Lab': 'Lab', 'XYZ': 'XYZ',
                      'CMYK': 'CMYK', 'YCbCr': 'YCbr'}
    if profile.profile.xcolor_space.strip() != expected_space[model]:
        raise ValueError(f'Gradient ICC profile incompatible with {model}')
    library = _lcms()
    serialized = profile.tobytes()
    profile_buffer = create_string_buffer(serialized)
    destination = (c_ubyte * 3)()
    with ExitStack() as cleanup:
        input_profile = library.cmsOpenProfileFromMem(profile_buffer, len(serialized))
        if not input_profile:
            raise ValueError('Invalid gradient ICC profile')
        cleanup.callback(library.cmsCloseProfile, input_profile)
        output_profile = library.cmsCreate_sRGBProfile()
        if not output_profile:
            raise ValueError('Could not create gradient destination profile')
        cleanup.callback(library.cmsCloseProfile, output_profile)
        if bit_depth == 'U16':
            source = (c_uint16 * len(values))(*_u16_channels(model, values))
            input_format = library.cmsFormatterForColorspaceOfProfile(input_profile, 2, False)
        else:
            if model == 'CMYK':
                values = _float_cmyk_channels(library, input_profile, values)
            source = (c_float * len(values))(*values)
            if not all(math.isfinite(channel) for channel in source):
                raise ValueError('Gradient ICC channel exceeds the float range')
            input_format = library.cmsFormatterForColorspaceOfProfile(input_profile, 4, True)
        output_format = library.cmsFormatterForColorspaceOfProfile(output_profile, 1, False)
        # KoColor's internal conversion uses perceptual intent and black point compensation.
        transform = library.cmsCreateTransform(input_profile, input_format, output_profile,
                                               output_format, 0, 0x2000)
        if not transform:
            raise ValueError(f'Could not convert {model} gradient ICC color')
        cleanup.callback(library.cmsDeleteTransform, transform)
        library.cmsDoTransform(transform, source, destination, 1)
    return list(destination)


def _u16_channels(model, values):
    def unit(value):
        return min(65535, max(0, round(value * 65535)))

    if model != 'Lab':
        return [unit(value) for value in values]
    lightness, a, b = values
    neutral = 0x8080
    return [unit(lightness * 0.01),
            *(min(65535, max(0, int(neutral + neutral * value / (128 if value < 0 else 127))))
              for value in (a, b))]


def _float_cmyk_channels(library, profile, values):
    # IccColorProfile measures the float range with a 16-bit-to-double
    # round trip through the selected profile, using absolute colorimetry.
    integer_format = library.cmsFormatterForColorspaceOfProfile(profile, 2, False)
    double_format = library.cmsFormatterForColorspaceOfProfile(profile, 0, True)
    transform = library.cmsCreateTransform(profile, integer_format, profile, double_format, 3, 0)
    if not transform:
        return values
    minimum = (c_double * 4)()
    maximum = (c_double * 4)()
    try:
        library.cmsDoTransform(transform, (c_uint16 * 4)(0, 0, 0, 0), minimum, 1)
        library.cmsDoTransform(transform, (c_uint16 * 4)(65535, 65535, 65535, 65535), maximum, 1)
    finally:
        library.cmsDeleteTransform(transform)
    return [lo + value * (hi - lo) if lo < hi else value
            for value, lo, hi in zip(values, minimum, maximum)]
