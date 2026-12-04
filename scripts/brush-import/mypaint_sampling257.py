"""Krita's rectangular colour sampler for newly imported root MyPaint brushes."""
from brush_contract import compatibility
from mypaint_import import SETTINGS


def active_setting(settings, name):
    setting_id = SETTINGS[name]['id']
    return any(isinstance(s, dict) and s.get('id') == setting_id and
               (s.get('base') != 0 or isinstance(s.get('inputs'), list) and any(i.get('points') for i in s['inputs'] if isinstance(i, dict)))
               for s in settings)


def apply_krita_sampling(descriptor, notes):
    surface = descriptor['mypaint']
    if active_setting(surface['settings'], 'smudge'):
        if descriptor['version'] == 244:
            descriptor['version'] = 257
        surface['kritaSampling'] = 'rectangle-v1'
        notes.append(compatibility('mypaintSampling', 'Krita rectangular smudge weights and alpha-weighted colour are evaluated on the Grafetto premultiplied surface. Colour-space conversion and pixel rounding remain approximate.', 'approximate'))


def sampling_profile(descriptor, parent):
    """Validate the surface extension, then reuse the underlying profile checks."""
    surface = descriptor.get('mypaint')
    version = descriptor.get('version')
    if not isinstance(surface, dict) or 'kritaSampling' not in surface:
        if version == 257:
            raise ValueError('Missing MyPaint sampling257 policy')
        return descriptor
    if (parent is not None or version not in (55, 156, 177, 195, 255, 256, 257)
            or surface['kritaSampling'] != 'rectangle-v1'
            or not isinstance(surface.get('settings'), list)
            or not active_setting(surface['settings'], 'smudge')
            or active_setting(surface['settings'], 'lock_alpha')):
        raise ValueError('Invalid MyPaint sampling257 scope')
    base = dict(surface)
    del base['kritaSampling']
    if version == 257:
        behavior = descriptor.get('behavior')
        tip = descriptor.get('tip')
        if (surface.get('erase') is not False or 'surfacePolicy' in base
                or not isinstance(behavior, dict) or set(behavior) != {'version', 'rendering'}
                or behavior.get('rendering') != {'mode':'buildUp','blendMode':'normal','accumulation':'directOver','wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'}
                or tip != {'kind':'round','hardness':1,'aspect':1,'rotation':'fixed','angle':0}
                or any(type(behavior['rendering'][key]) not in (int, float) for key in ('wetEdges','burntEdges'))
                or any(type(tip[key]) not in (int, float) for key in ('hardness','aspect','angle'))):
            raise ValueError('Invalid MyPaint sampling257 contact profile')
    if version in (55, 257):
        from mypaint_legacy156 import validate_mypaint_legacy156
        validate_mypaint_legacy156({**descriptor, 'version': 156, 'mypaint': {**base, 'surfacePolicy': 'krita-legacy-v1'}})
        if active_setting(base['settings'], 'paint_mode'):
            raise ValueError('Invalid MyPaint sampling paint mode')
    return {**descriptor, 'version': 244 if version == 257 else version, 'mypaint': base}
