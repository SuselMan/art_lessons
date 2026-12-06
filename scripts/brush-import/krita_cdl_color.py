"""Convert serialized Krita KoColor controls for the RGBA8 Filter canvas."""

from functools import lru_cache
from hashlib import md5
import os
from pathlib import Path

from PIL import Image, ImageCms


def _installed_profiles(search_path):
    locations = [Path(p).expanduser() for p in search_path.split(os.pathsep) if p]
    locations.extend((Path.home() / '.local/share/krita/profiles',
                      Path('/usr/share/krita/profiles'), Path('/usr/share/color/icc')))
    for location in locations:
        files = [location] if location.is_file() else location.rglob('*')
        for path in files:
            if path.suffix.lower() not in ('.icc', '.icm') or not path.is_file():
                continue
            try:
                profile = ImageCms.getOpenProfile(str(path))
            except (OSError, ValueError, ImageCms.PyCMSError):
                continue
            yield path, profile


class MissingColorProfile(ValueError):
    pass


@lru_cache(maxsize=32)
def _profile_by_name(name, search_path):
    for path, profile in _installed_profiles(search_path):
        try:
            description = ImageCms.getProfileDescription(profile).strip()
        except (OSError, ValueError, ImageCms.PyCMSError):
            continue
        if name in (description, path.name):
            return profile
    return None


@lru_cache(maxsize=32)
def _profile_by_id(profile_id, search_path):
    for _, profile in _installed_profiles(search_path):
        header_id = profile.profile.profile_id
        if not any(header_id):
            # KoColorProfile asks LittleCMS to compute the ID if absent.
            # The ICC digest excludes flags, rendering intent and ID itself.
            try:
                serialized = bytearray(profile.tobytes())
            except (OSError, ValueError, ImageCms.PyCMSError):
                continue
            serialized[44:48] = bytes(4)
            serialized[64:68] = bytes(4)
            serialized[84:100] = bytes(16)
            header_id = md5(serialized, usedforsecurity=False).digest()
        if header_id == profile_id:
            return profile
    return None


@lru_cache(maxsize=32)
def _profile_by_file_reference(reference, search_path):
    # Match the reference against configured resources without opening it.
    for path, profile in _installed_profiles(search_path):
        if reference in (path.name, str(path)):
            return profile
    return None


def svg_profile_to_srgb(profile_id, reference, values):
    search_path = os.environ.get('GRAFETTO_KRITA_ICC_PATH', '')
    profile = _profile_by_id(profile_id, search_path) if profile_id else None
    if profile is None and reference:
        profile = _profile_by_file_reference(reference, search_path)
    if profile is None:
        return None
    # KoColor::fromSVG11 chooses U16 for Lab/CMYK and F32 for the
    # other registered models. XYZ expressly falls back to the SVG color.
    formats = {'Lab': ('Lab', 3, 'U16'), 'CMYK': ('CMYK', 4, 'U16'),
               'RGB': ('RGB', 3, 'F32'), 'GRAY': ('Gray', 1, 'F32'),
               'YCbr': ('YCbCr', 3, 'F32')}
    color_format = formats.get(profile.profile.xcolor_space.strip())
    if color_format is None:
        return None
    model, channels, depth = color_format
    if len(values) != channels:
        return None
    from krita_gradient_icc import gradient_icc_to_srgb

    try:
        return gradient_icc_to_srgb(model, values, profile, depth)
    except (ValueError, OSError, ImageCms.PyCMSError):
        return None


def _values(model, channels, bounds):
    values = [float(model.get(channel, '0')) for channel in channels]
    if not all(lo <= value <= hi for value, (lo, hi) in zip(values, bounds)):
        raise ValueError('ASC CDL color outside supported channel range')
    return values


def _byte(normalized):
    return int(255 * min(1., max(0., normalized)) + .5)


def _srgb_from_linear(value):
    return _byte(12.92 * value if value <= .0031308 else 1.055 * value**(1 / 2.4) - .055)


def _xyz_to_srgb(x, y, z):
    # Inverse of the D50-adapted sRGB matrix used by Color to Alpha.
    linear = (3.1338561*x - 1.6168667*y - .4906146*z,
              -.9787684*x + 1.9161415*y + .0334540*z,
              .0719453*x - .2289914*y + 1.4052427*z)
    return [_srgb_from_linear(channel) for channel in linear]


def cdl_channels_to_srgb(model, profiles=None, *, linear_rgb_default=False, gradient_bit_depth=None):
    name = model.get('space', '')
    unit = (0, 1)
    if model.tag == 'RGB' and (name in ('sRGB-elle-V2-g10.icc', 'sRGB-elle-V4-g10.icc')
                               or not name and linear_rgb_default):
        return [_srgb_from_linear(c) for c in _values(model, 'rgb', (unit,)*3)]
    if model.tag == 'sRGB' or model.tag == 'RGB' and name in (
            '', 'sRGB IEC61966-2.1', 'sRGB-elle-V2-srgbtrc.icc', 'sRGB-elle-V4-srgbtrc.icc'):
        return [_byte(c) for c in _values(model, 'rgb', (unit,)*3)]
    if model.tag == 'XYZ':
        values = _values(model, 'xyz', (unit,)*3)
        if not name or name.startswith('XYZ-D50-Identity-elle-'):
            return _xyz_to_srgb(*values)
        if gradient_bit_depth in (None, 'U8'):
            raise ValueError(f'ASC CDL XYZ profile unavailable: {name}')
    elif model.tag == 'Lab':
        lightness, a, b = _values(model, 'Lab', ((0, 100), (-128, 127), (-128, 127)))
        if not name or name.startswith('Lab-D50-Identity-elle-'):
            fy = (lightness + 16) / 116
            fx, fz = fy + a / 500, fy - b / 200

            def inverse(t):
                return t**3 if t > 6/29 else 3*(6/29)**2 * (t - 4/29)

            return _xyz_to_srgb(.96422 * inverse(fx), inverse(fy), .82521 * inverse(fz))
        mode, values = 'LAB', [lightness, a, b]
    elif model.tag == 'Gray':
        gray, = _values(model, 'g', (unit,))
        if not name or name.startswith('Gray-D50-elle-') and name.endswith('-g10.icc'):
            return _xyz_to_srgb(.96422 * gray, gray, .82521 * gray)
        mode, values = 'L', [gray]
    elif model.tag == 'CMYK':
        mode, values = 'CMYK', _values(model, 'cmyk', (unit,)*4)
        name = name or 'Chemical proof'
    elif model.tag == 'YCbCr':
        mode = 'YCbCr'
        values = _values(model, ('Y', 'Cb', 'Cr'), (unit,)*3)
        name = name or 'ITU-R BT.709-6 YCbCr ICC V4 profile'
    elif model.tag == 'RGB':
        mode, values = 'RGB', _values(model, 'rgb', (unit,)*3)
    else:
        raise ValueError(f'ASC CDL color model is unavailable on RGBA8: {model.tag}')
    profile = (profiles or {}).get(name)
    if profile is None:
        profile = _profile_by_name(name, os.environ.get('GRAFETTO_KRITA_ICC_PATH', ''))
    if profile is None:
        raise MissingColorProfile(f'ASC CDL color profile unavailable: {name}')
    if gradient_bit_depth not in (None, 'U8'):
        from krita_gradient_icc import gradient_icc_to_srgb
        return gradient_icc_to_srgb(model.tag, values, profile, gradient_bit_depth)
    if mode == 'LAB':
        values = [lightness/100, (a+128)/255, (b+128)/255]
    try:
        return _icc_to_srgb(mode, [_byte(value) for value in values], profile)
    except ImageCms.PyCMSError as exc:
        raise ValueError(f'ASC CDL color profile incompatible with {model.tag}: {name}') from exc


def _icc_to_srgb(mode, values, profile):
    control = Image.frombytes(mode, (1, 1), bytes(values))
    converted = ImageCms.profileToProfile(
        control, profile, ImageCms.createProfile('sRGB'),
        renderingIntent=ImageCms.Intent.RELATIVE_COLORIMETRIC, outputMode='RGB')
    return list(converted.getpixel((0, 0)))
