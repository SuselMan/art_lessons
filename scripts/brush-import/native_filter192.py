"""Native Filter-only lowering, original KPP remains the identity authority."""
from native_timing195 import clock_enabled
from brush_numeric import qt_base64_bytes, qt_base64_int, qt_text_int
import codecs
import copy
import hashlib
import math
from PIL import ImageColor
import re
import struct
import xml.etree.ElementTree as ET
from collections import ChainMap
from native_mask190 import png_preset,text_resource
from filter_mask192 import FILTER192,FILTER_RGB_MODES,FILTER_EXTENDED_MODES,validate_filter192
from krita_filter import read_root_filter_config, root_filter_properties

def _qt_int_strict(value):
    if not isinstance(value,str):raise ValueError('Invalid Filter integer')
    text=value.strip()
    if not re.fullmatch(r'[+-]?[0-9]+',text):raise ValueError('Invalid Filter integer')
    number=int(text)
    if not -2147483648<=number<=2147483647:raise ValueError('Filter integer outside int32')
    return number

def _blur_property_text(node):
    if node is None:
        return '', False
    value = ''.join(node.itertext())
    if node.get('type') == 'bytearray':
        return qt_base64_bytes(value).decode('latin-1'), True
    return value, False


def _blur_property_int(node, default=0, *, unsigned=False):
    if node is None:
        return default
    value, bytearray = _blur_property_text(node)
    if bytearray:
        value = value.partition('\0')[0]
    if not unsigned:
        return qt_text_int(value, bytearray=bytearray)
    value = value.strip(' \t\n\v\f\r') if bytearray else value.strip()
    if not re.fullmatch(r'\+?[0-9]+', value):
        return 0
    digits = value.lstrip('+').lstrip('0')
    number = int(digits or '0') if len(digits) <= 20 else 2**64
    return number % 2**32 if number < 2**64 else 0


def _levels_filter(root):
    config = read_root_filter_config(root)
    node = root.find('filterconfig')
    version = node.get('version') if node is not None else None
    identity = [0, 1, 1, 0, 1]
    curves = [identity] * 8

    def parse_curve(text):
        try:
            values = [float(value) for value in text.split(';')]
        except ValueError:
            return identity
        return values if len(values) == 5 else identity

    channels = version == '2' and config.get('mode') == 'channels'
    if version == '1':
        names = ('blackvalue', 'whitevalue', 'gammavalue', 'outblackvalue', 'outwhitevalue')
        curves[7] = [float(config[name]) / (1 if index == 2 else 255) if name in config else identity[index]
                     for index, name in enumerate(names)]
    elif channels:
        count = _qt_int_strict(config.get('number_of_channels', '0'))
        layout = (1, 2, 3, 4) if count == 4 else (0, 1, 2, 3, 4, 7) if count == 6 else range(8)
        for index, channel in enumerate(layout):
            if index < count:
                curves[channel] = parse_curve(config.get(f'channel_{index}', ''))
    elif version == '2':
        curves[7] = parse_curve(config.get('lightness', ''))

    return dict(version=3, kind='levels', curves=curves,
                logarithmic=version == '2' and config.get('histogram_mode') == 'logarithmic')


def _qcolor_rgb(value):
    name = value.strip().lower()
    if name == 'transparent':
        return [0, 0, 0], False
    if re.fullmatch(r'#[0-9a-f]{8}', name):
        return list(bytes.fromhex(name[3:])), name[1:3] != '00'
    if re.fullmatch(r'#[0-9a-f]{9}|#[0-9a-f]{12}', name):
        digits = (len(name) - 1) // 3
        return [round(255 * int(name[i:i+digits], 16) / (16**digits - 1))
                for i in range(1, len(name), digits)], True
    if re.fullmatch(r'#[0-9a-f]{3}|#[0-9a-f]{6}|[a-z]+', name):
        try:
            return list(ImageColor.getrgb(name)), True
        except ValueError:
            pass
    return None


def _cdl_rgb(value, fallback):
    if value is None:
        return [fallback] * 3
    if len(value) > 4096 or re.search(r'<!ENTITY|<!DOCTYPE[^>]*\[', value, re.I):
        raise ValueError('Unsupported KoColor declaration')
    try:
        color = ET.fromstring(value)
    except ET.ParseError:
        rgb = _qcolor_rgb(value)
        return rgb[0] if rgb is not None else [fallback] * 3
    if color.tag != 'color' or len(color) != 1:
        return [fallback] * 3
    from krita_cdl_color import cdl_channels_to_srgb
    return cdl_channels_to_srgb(color[0])


def _gradient_mix(left_rgb, left_alpha, right_rgb, right_alpha, fraction):
    # KoStopGradient and RGB segments use complementary qint16 weights.
    weight_scale = 32767
    left_weight = math.floor((1 - fraction) * weight_scale + .5)
    first = left_weight * math.floor(left_alpha * 255 + .5)
    second = (weight_scale - left_weight) * math.floor(right_alpha * 255 + .5)
    alpha = first + second
    if not alpha:
        return [0, 0, 0, 0]
    rgb = [(a * first + b * second + alpha // 2) // alpha for a, b in zip(left_rgb, right_rgb)]
    return [*rgb, (alpha + weight_scale // 2) // weight_scale]


def _gradient_hsv_mix(left, left_alpha, right, right_alpha, t, clockwise):
    from colorsys import hsv_to_rgb, rgb_to_hsv

    def qt_hsv(rgb):
        hue, saturation, value = rgb_to_hsv(*(channel / 255 for channel in rgb))
        return int(hue * 360) if saturation else -1, round(saturation * 255), round(value * 255)

    start_h, start_s, start_v = qt_hsv(left)
    end_h, end_s, end_v = qt_hsv(right)
    if clockwise:
        distance = start_h - end_h if end_h < start_h else 360 - end_h + start_h
        hue = int(end_h + (1 - t) * distance + .5)
    else:
        distance = end_h - start_h if start_h < end_h else 360 - start_h + end_h
        hue = int(start_h + t * distance + .5)
    saturation = int(start_s + t * (end_s - start_s) + .5) / 255
    value = int(start_v + t * (end_v - start_v) + .5) / 255
    rgb = hsv_to_rgb((hue % 360) / 360, saturation, value)
    alpha = left_alpha + t * (right_alpha - left_alpha)
    return [*(round(channel * 255) for channel in rgb), round(alpha * 255)]


_GRADIENT_FLOAT_FORMATS = {'F16': '=e', 'F32': '=f'}


def _gradient_xml_color(container, bit_depth):
    from krita_cdl_color import MissingColorProfile, cdl_channels_to_srgb

    # KoColor reads the first child color and optional following metadata.
    if (container is None or not len(container) or bit_depth not in ('U8', 'U16', 'F16', 'F32')
            or container[0].tag not in ('RGB', 'sRGB', 'Lab', 'Gray', 'CMYK', 'XYZ', 'YCbCr')
            or bit_depth == 'F16' and container[0].tag not in ('RGB', 'sRGB', 'Gray', 'XYZ')
            or any(child.tag != 'metadata' for child in list(container)[1:])):
        raise ValueError('Unsupported Gradient Map color model or depth')
    original = container[0]
    color = ET.Element(original.tag, original.attrib)
    float_format = _GRADIENT_FLOAT_FORMATS.get(bit_depth)
    if float_format:
        channels = {'RGB': 'rgb', 'sRGB': 'rgb', 'Lab': 'Lab', 'Gray': 'g',
                    'CMYK': 'cmyk', 'XYZ': 'xyz', 'YCbCr': ('Y', 'Cb', 'Cr')}
        for channel in channels[color.tag]:
            if channel in color.attrib:
                color.set(channel, str(_gradient_float_channel(color.attrib[channel], float_format)))
    try:
        return cdl_channels_to_srgb(color, linear_rgb_default=bool(float_format),
                                    gradient_bit_depth=bit_depth)
    except MissingColorProfile:
        if not color.get('space'):
            raise
        # KoColor::fromXML resolves the model's default when the name is missing.
        del color.attrib['space']
        return cdl_channels_to_srgb(color, linear_rgb_default=bool(float_format),
                                    gradient_bit_depth=bit_depth)


def _gradient_float_channel(value, float_format):
    try:
        return struct.unpack(float_format, struct.pack(float_format, float(value)))[0]
    except OverflowError as exc:
        raise ValueError('Gradient Map float channel exceeds supported range') from exc


def _gradient_segment_payload(gradient, nearest, dither):
    segments = []
    for node in gradient.findall('segment'):
        start, middle, end = (float(node.get(key + '-offset', '0')) for key in ('start', 'middle', 'end'))
        interpolation = _qt_int_strict(node.get('interpolation', '0'))
        color_interpolation = _qt_int_strict(node.get('color-interpolation', '0'))
        if not (0 <= start <= middle <= end <= 1 and 0 <= interpolation <= 4
                and 0 <= color_interpolation <= 2):
            raise ValueError('Unsupported Gradient Map segment interpolation')
        endpoints = []
        for key in ('start', 'end'):
            element = node.find(key)
            alpha = float(node.get(key + '-alpha', '1'))
            if node.get(key + '-type', '0') not in ('0', '1', '2', '3', '4') or not 0 <= alpha <= 1:
                raise ValueError('Unsupported Gradient Map segment endpoint color')
            rgb = _gradient_xml_color(element, node.get(key + '-bitdepth', 'U8'))
            endpoints.append((rgb, alpha))
        segments.append((start, middle, end, interpolation, color_interpolation, endpoints))
    if len(segments) > 256:
        raise ValueError('Gradient Map supports at most 256 segments')

    return _gradient_segments_table(segments, nearest, dither)


def _gradient_segments_table(segments, nearest, dither):
    import sys

    table = []
    endpoints_table = []
    empty = (0, 0, 0, 0)
    epsilon = sys.float_info.epsilon
    for sample in range(256):
        position = sample / 255
        segment = next((entry for entry in segments if entry[0] - epsilon < position < entry[2] + epsilon), None)
        if segment is None:
            if dither:
                endpoints_table.append((empty, empty, 0))
            elif nearest:
                table.extend(empty)
            else:
                # KoSegmentGradient::colorAt leaves KoCachedGradient's
                # reused destination intact when no segment covers a sample.
                table.extend(table[-4:] or empty)
            continue
        start, middle, end, interpolation, color_interpolation, ((left, left_alpha), (right, right_alpha)) = segment
        if dither:
            t = (position - start) / (end - start) if end > start else 1
            endpoints_table.append(((*left, round(left_alpha * 255)), (*right, round(right_alpha * 255)), t))
            continue
        if nearest:
            rgb, alpha = (left, left_alpha) if position - start < end - position else (right, right_alpha)
            table.extend((*rgb, round(alpha * 255)))
            continue
        length = end - start
        t = min(1, max(0, (position - start) / length)) if length >= epsilon else .5
        midpoint = (middle - start) / length if length >= epsilon else .5
        if t <= midpoint:
            fraction = .5 * t / midpoint if midpoint >= epsilon else 0
        else:
            fraction = .5 + .5 * (t - midpoint) / (1 - midpoint) if midpoint <= 1 - epsilon else 1
        if interpolation == 1:
            fraction = t ** (math.log(.5) / math.log(min(1 - epsilon, max(epsilon, midpoint))))
        elif interpolation == 2:
            fraction = (1 - math.cos(math.pi * fraction)) / 2
        elif interpolation == 3:
            fraction = math.sqrt(1 - (fraction - 1) ** 2)
        elif interpolation == 4:
            fraction = 1 - math.sqrt(1 - fraction ** 2)
        if color_interpolation:
            table.extend(_gradient_hsv_mix(left, left_alpha, right, right_alpha, fraction,
                                           clockwise=color_interpolation == 2))
        else:
            table.extend(_gradient_mix(left, left_alpha, right, right_alpha, fraction))
    return _gradient_payload(table, nearest, dither, endpoints_table)


def _linked_filter_resource(value, digest):
    from krita_import import _ArchiveResource, _matches_resource_digest

    limit = 1024 * 1024
    if isinstance(value, _ArchiveResource):
        if value.archive.getinfo(value.name).file_size > limit:
            return None
        if value.current_version is not None and not digest:
            return None
    raw = value() if callable(value) else value
    if len(raw) > limit:
        return None
    checksum = hashlib.md5(raw).hexdigest()
    if isinstance(value, _ArchiveResource) and value.current_version is not None:
        if digest != checksum:
            return None
        current = value.current_version
        if current.archive.getinfo(current.name).file_size > limit:
            raise ValueError('Current linked Filter resource exceeds import size limit')
        raw = current()
    if digest and _matches_resource_digest(value, digest, checksum):
        checksum = digest
    return raw, checksum


def _linked_gradient(props, resources):
    from pathlib import PurePosixPath
    from krita_import import _profile_resource_name, _resource_penalty, xml

    digest = props.get('md5sum', '').lower()
    name = props.get('gradientName', '')
    matches = {}
    registered = []
    resources = {} if resources is None else resources
    candidates = ChainMap(getattr(resources, 'gradient_resources', {}), resources)
    for key, value in candidates.items():
        path = PurePosixPath(key)
        suffix = path.suffix.lower()
        if suffix not in ('.svg', '.ggr') or 'gradients' not in path.parts[:-1]:
            continue
        selected = _linked_filter_resource(value, digest)
        if selected is None:
            continue
        raw, checksum = selected
        if digest != checksum and not name:
            continue
        try:
            stops, gradient_name = (_svg_gradient_stops(raw, xml) if suffix == '.svg'
                                    else _ggr_gradient_stops(raw))
        except (ValueError, ET.ParseError):
            if digest == checksum:
                raise
            continue
        profile_name = _profile_resource_name(value)
        if profile_name is not None:
            if digest == checksum or name and name == profile_name:
                registered.append((digest != checksum, _resource_penalty(value, name=name), stops))
            continue
        if digest == checksum:
            if not registered:
                return stops
            registered.append((False, 0, stops))
            break
        if name in (gradient_name, path.stem):
            matches[checksum] = stops
    if registered:
        return min(registered, key=lambda match: match[:2])[2]
    if len(matches) == 1:
        return next(iter(matches.values()))
    if matches:
        raise ValueError('Ambiguous linked Gradient Map resource')
    return None


def _svg_gradient_rgb(value, profiles):
    # KoColor::fromSVG11 accepts rgb() separately from QColor names.
    value = value.strip()
    profiled = re.fullmatch(r'(.*?)\s*icc-color\(([^,()]+),([^()]*)\)', value, re.I)
    if profiled is not None:
        fallback, profile, channels = profiled.groups()
        profile = profile.lower()
        try:
            values = [float(channel) for channel in channels.split(',')]
        except ValueError:
            values = []
        if values and all(math.isfinite(channel) for channel in values):
            if profile == 'srgb' and len(values) == 3:
                return [math.floor(min(1, max(0, channel)) * 255 + .5) for channel in values]
            resource = profiles.get(profile)
            if resource is not None:
                from krita_cdl_color import svg_profile_to_srgb

                converted = svg_profile_to_srgb(*resource, values)
                if converted is not None:
                    return converted
        if not fallback:
            return [0, 0, 0]
        value = fallback.rstrip()
    if value.lower() in ('none', 'currentcolor'):
        return [0, 0, 0]
    functional = re.fullmatch(r'rgb\(([^,]+),([^,]+),([^,)]+)\)', value, re.I)
    if functional is not None:
        channels = []
        for component in functional.groups():
            component = component.strip()
            if component.endswith('%'):
                number = float(component[:-1])
                if not math.isfinite(number):
                    raise ValueError('Invalid linked Gradient Map RGB percentage')
                channels.append(int(255 * number / 100))
            else:
                channels.append(qt_text_int(component))
        return channels if all(0 <= channel <= 255 for channel in channels) else [0, 0, 0]
    color = _qcolor_rgb(value)
    if color is None:
        raise ValueError('Unsupported linked Gradient Map color')
    return color[0]


def _svg_gradient_stops(raw, xml, canvas_colors=None):
    def tag(node):
        return node.tag.rsplit('}', 1)[-1]

    svg = xml(_decode_gradient_text(raw))
    gradient = next((node for child in svg for node in
                     (list(child) if tag(child) == 'defs' else [child])
                     if tag(node) in ('linearGradient', 'radialGradient')), None)
    if tag(svg) != 'svg' or gradient is None:
        raise ValueError('Invalid linked Gradient Map SVG')
    profiles = {}
    for defs in svg:
        if tag(defs) != 'defs':
            continue
        for profile in defs:
            if tag(profile) != 'color-profile':
                continue
            name, local = profile.get('name', ''), profile.get('local', '')
            reference = profile.get('{http://www.w3.org/1999/xlink}href', '')
            profile_id = bytes.fromhex(local) if re.fullmatch(r'[0-9a-fA-F]{32}', local) else None
            if name and (profile_id or reference):
                profiles.setdefault(name.lower(), (profile_id, reference))
    stops = []
    for stop in gradient:
        if tag(stop) != 'stop':
            continue
        style = dict(pair.split(':', 1) for pair in stop.get('style', '').split(';') if ':' in pair)
        style = {k.strip(): v.strip() for k, v in style.items()}
        explicit_color = stop.get('stop-color')
        rgb = _svg_gradient_rgb(explicit_color or style.get('stop-color', 'black'), profiles)
        style_opacity = style.get('stop-opacity', '0') if not explicit_color else '0'
        alpha = float(stop.get('stop-opacity') or style_opacity)
        if canvas_colors:
            kind = stop.get('{http://krita.org/namespaces/svg/krita}stop-type')
            if kind in ('foreground-stop', 'background-stop'):
                color = canvas_colors[kind == 'background-stop']
                rgb, alpha = color[:3], color[3] / 255
        offset = stop.get('offset', '0').strip()
        percent = offset.endswith('%')
        offset = float(offset[:-1] if percent else offset)
        if not (0 <= offset <= (100 if percent else 1) and 0 <= alpha <= 1):
            raise ValueError('Invalid linked Gradient Map stop')
        if percent:
            offset = struct.unpack('=f', struct.pack('=f', offset))[0] / 100
        # KoStopGradient stores the SVG offset as float and rounds opacity
        # to U8 on the stop, before the filter interpolates between stops.
        offset = struct.unpack('=f', struct.pack('=f', offset))[0]
        if stops:
            offset = max(offset, stops[-1][0])
        stops.append((offset, rgb, math.floor(alpha * 255 + .5) / 255))
    if len(stops) < 2:
        raise ValueError('Linked Gradient Map SVG requires at least two stops')
    return stops, gradient.get('id', '')


def _decode_gradient_text(raw):
    if raw.startswith((codecs.BOM_UTF32_LE, codecs.BOM_UTF32_BE)):
        encoding = 'utf-32'
    elif raw.startswith((codecs.BOM_UTF16_LE, codecs.BOM_UTF16_BE)):
        encoding = 'utf-16'
    else:
        encoding = 'utf-8-sig'
    return raw.decode(encoding)


def _ggr_gradient_header(raw):
    # KoSegmentGradient sets UTF-8 and enables QTextStream BOM detection.
    lines = _decode_gradient_text(raw).splitlines()
    if len(lines) < 3 or lines[0] != 'GIMP Gradient':
        raise ValueError('Invalid linked Gradient Map GGR')
    name = lines[1][6:] if lines[1].startswith('Name: ') else ''
    count_line = 2 if lines[1].startswith('Name: ') else 1
    count = int(lines[count_line])
    if count < 1 or len(lines) <= count_line + count:
        raise ValueError('Invalid linked Gradient Map segment count')
    return lines, name, count_line, count


def _ggr_gradient_segments(raw):
    lines, name, count_line, count = _ggr_gradient_header(raw)
    if count > 256:
        raise ValueError('Invalid linked Gradient Map segment count')

    segments = []
    for line in lines[count_line + 1:count_line + count + 1]:
        fields = line.split()
        if len(fields) not in (13, 15):
            raise ValueError('Invalid linked Gradient Map segment')
        start, midpoint, end = map(float, fields[:3])
        if not 0 <= start <= midpoint <= end <= 1:
            raise ValueError('Invalid linked Gradient Map segment positions')
        interpolation, color_interpolation = map(int, fields[11:13])
        if not (0 <= interpolation <= 4 and 0 <= color_interpolation <= 2):
            raise ValueError('Invalid linked Gradient Map GGR interpolation')
        types = tuple(map(int, fields[13:])) or (0, 0)
        if any(not 0 <= kind <= 4 for kind in types):
            raise ValueError('Invalid linked Gradient Map GGR endpoint type')
        endpoints = []
        for rgba, kind in zip((fields[3:7], fields[7:11]), types):
            channels = tuple(map(float, rgba))
            if any(not 0 <= channel <= 1 for channel in channels):
                raise ValueError('Invalid linked Gradient Map endpoint color')
            red, green, blue, alpha = ((math.floor(channel * 65535 + .5) + 128) // 257
                                       for channel in channels)
            endpoints.append(((red, green, blue), alpha / 255, kind))
        segments.append((start, midpoint, end, interpolation, color_interpolation, endpoints))
    return segments, name


def _ggr_gradient_stops(raw):
    segments, name = _ggr_gradient_segments(raw)
    # Krita v1 converts the two endpoints of every segment to RGB8 stops.
    stops = []
    previous_type = None
    for start, _, end, _, _, endpoints in segments:
        for offset, (rgb, alpha, kind) in zip((start, end), endpoints):
            stop = (offset, rgb, 0 if kind in (2, 4) else alpha)
            stop_type = kind if kind in (1, 3) else 0
            if stops:
                previous_offset = stops[-1][0]
                same_offset = abs(offset - previous_offset) <= min(offset, previous_offset) * 1e-12
                if same_offset and stop_type == previous_type and stop[1:] == stops[-1][1:]:
                    continue
            stops.append(stop)
            previous_type = stop_type
    return stops, name


def canvas_gradient_palette(raw, extension, foreground, background, xml):
    """Bake the canvas gradient into the RGBA8 palette captured by a stroke."""
    if len(raw) > 1024 * 1024:
        raise ValueError('Canvas gradient exceeds 1 MiB')
    colors = (foreground, background)
    if extension == '.svg':
        stops, _ = _svg_gradient_stops(raw, xml, colors)
        table = _gradient_stop_table(stops, False, None)
    elif extension == '.ggr':
        segments, _ = _ggr_gradient_segments(raw)
        baked = []
        for *geometry, endpoints in segments:
            baked_endpoints = []
            for rgb, alpha, kind in endpoints:
                if kind:
                    color = colors[kind >= 3]
                    rgb = color[:3]
                    alpha = 0 if kind in (2, 4) else color[3] / 255
                baked_endpoints.append((rgb, alpha))
            baked.append((*geometry, baked_endpoints))
        table = _gradient_segments_table(baked, False, None)
    else:
        raise ValueError('Canvas gradient requires a GGR or SVG resource')
    return bytes(table['rgba']).hex()


def _filter_dither(props, resolve_pattern, prefix='dither/'):
    from krita_import import raster

    threshold = _qt_int_strict(props.get(prefix + 'thresholdMode', '0'))
    spread = float(props.get(prefix + 'spread', '0'))
    if not math.isfinite(spread) or not 0 <= spread <= 1:
        raise ValueError('Unsupported Filter dither spread')
    if not spread:
        return None
    if threshold == 1:
        return dict(spread=spread, seed=_qt_int_strict(props.get(prefix + 'noiseSeed', '0')))
    digest, name = props.get(prefix + 'md5sum', '').lower(), props.get(prefix + 'pattern', '')
    if threshold != 0 or not (digest or name):
        return None
    if resolve_pattern is None:
        raise ValueError('Missing Filter dither pattern resolver')
    try:
        raw, filename = resolve_pattern('', pattern=True, md5=digest, name=name)
    except ValueError as error:
        if str(error).startswith(('Missing Krita resource: ', 'Unsupported unresolved Krita pattern name: ')):
            return None
        raise
    image = raster(raw, filename)
    if max(image.size) > 256:
        raise ValueError('Filter dither pattern exceeds 256 pixels per side')
    values = list(image.convert('RGBA').getdata())
    lightness = [min(red, green, blue) + max(red, green, blue) for red, green, blue, _ in values]
    alpha = [2 * pixel[3] for pixel in values]
    mode = _qt_int_strict(props.get(prefix + 'patternValueMode', '0'))
    use_alpha = mode == 2 or mode == 0 and max(alpha) - min(alpha) > max(lightness) - min(lightness)
    return dict(spread=spread, width=image.width, height=image.height, values=alpha if use_alpha else lightness)


def _gradient_payload(rgba, nearest, dither, entries):
    if dither is None:
        return dict(version=3, kind='gradientMap', rgba=rgba, nearest=nearest)
    left = [channel for a, _, _ in entries for channel in a]
    right = [channel for _, b, _ in entries for channel in b]
    fractions = []
    for _, _, t in entries:
        quantized = round(min(1, max(0, t)) * 65535)
        fractions.extend((quantized >> 8, quantized & 255, 0, 255))
    return dict(version=3, kind='gradientMap', rgba=left + right + fractions, nearest=True, dither=dither)


def _gradient_map(root, resources, resolve_pattern):
    config = root.find('filterconfig')
    props = read_root_filter_config(root)
    nodes = root_filter_properties(root)
    mode_node = nodes.get('colorMode')
    mode = qt_text_int(props.get('colorMode', '0'),
                       bytearray=mode_node is not None and mode_node.get('type') == 'bytearray')
    dither = None
    if mode not in (0, 1):
        dither = _filter_dither(props, resolve_pattern)
        if dither is None:
            # KisDitherUtil returns the neutral threshold when the pattern
            # is unavailable or the spread is zero.
            dither = dict(spread=1, width=1, height=1, values=[255])
    nearest = mode != 0
    version = qt_text_int(config.get('version', ''), narrow=False) if config is not None else 0
    if version == 1:
        stops = _linked_gradient(props, resources)
        if stops is not None:
            return _gradient_stop_table(stops, nearest, dither)
    if version == 2:
        from krita_import import xml

        try:
            gradient = xml(props.get('gradientXML', ''))
        except ET.ParseError:
            gradient = None
        if gradient is not None and gradient.get('type') in ('stop', 'segment'):
            return _embedded_gradient_node(gradient, nearest, dither)
    # Krita uses the installed fallback gradient. The portable fallback
    # uses the default foreground and background when that bundle is absent.
    return _gradient_stop_table([(0, (0, 0, 0), 1), (1, (255, 255, 255), 1)], nearest, dither)


def _embedded_gradient_table(serialized, nearest, dither):
    from krita_import import xml

    gradient = xml(serialized)
    if gradient.tag != 'gradient' or gradient.get('type') not in ('stop', 'segment'):
        raise ValueError('Unsupported embedded Gradient Map')
    return _embedded_gradient_node(gradient, nearest, dither)


def _embedded_gradient_node(gradient, nearest, dither):
    if gradient.get('type') == 'segment':
        return _gradient_segment_payload(gradient, nearest, dither)
    stops = []
    for stop in gradient.findall('stop'):
        if stop.get('stoptype', '0') not in ('0', '1', '2'):
            raise ValueError('Unsupported Gradient Map stop color')
        bit_depth = stop.get('bitdepth', 'U8')
        rgb = _gradient_xml_color(stop, bit_depth)
        offset = float(stop.get('offset', '0'))
        alpha = float(stop.get('alpha', '1'))
        if not (0 <= offset <= 1 and 0 <= alpha <= 1):
            raise ValueError('Invalid Gradient Map stop')
        # KoStopGradient::fromXML stores opacity at the stop's own bit
        # depth. The Gradient Map cache converts the stop to the RGB8 device.
        if bit_depth == 'U16':
            alpha_byte = (math.floor(alpha * 65535 + .5) + 128) // 257
        else:
            float_format = _GRADIENT_FLOAT_FORMATS.get(bit_depth)
            if float_format:
                alpha = _gradient_float_channel(alpha, float_format)
            alpha_byte = math.floor(alpha * 255 + .5)
        stops.append((offset, rgb, alpha_byte / 255))
    return _gradient_stop_table(stops, nearest, dither)


def _gradient_stop_table(stops, nearest, dither):
    if len(stops) > 256:
        raise ValueError('Gradient Map supports at most 256 stops')
    if not stops:
        # An empty XML stop gradient leaves Krita's cache transparent.
        empty = (0, 0, 0, 0)
        return _gradient_payload(list(empty) * 256, nearest, dither, [(empty, empty, 0)] * 256)
    stops.sort(key=lambda stop: stop[0])
    table = []
    entries = []
    right = 1
    for sample in range(256):
        position = sample / 255
        if position <= stops[0][0] or position >= stops[-1][0]:
            _, rgb, alpha = stops[0] if position <= stops[0][0] else stops[-1]
            color = ((*rgb, round(alpha * 255)) if nearest or dither
                     else _gradient_mix(rgb, alpha, rgb, alpha, .5))
            table.extend(color)
            if dither:
                entries.append((color, color, 0))
            continue
        while position > stops[right][0]:
            right += 1
        left_pos, left_rgb, left_alpha = stops[right - 1]
        right_pos, right_rgb, right_alpha = stops[right]
        fraction = (position - left_pos) / (right_pos - left_pos)
        if dither:
            entries.append(((*left_rgb, round(left_alpha * 255)),
                            (*right_rgb, round(right_alpha * 255)), fraction))
        elif nearest:
            rgb, alpha = (left_rgb, left_alpha) if fraction < .5 else (right_rgb, right_alpha)
            table.extend((*rgb, round(alpha * 255)))
        else:
            table.extend(_gradient_mix(left_rgb, left_alpha, right_rgb, right_alpha, fraction))
    return _gradient_payload(table, nearest, dither, entries)


def _gpl_swatches(raw):
    lines = raw.decode('utf-8-sig').splitlines()
    if not lines or lines[0].strip() != 'GIMP Palette':
        raise ValueError('Invalid Krita GPL palette')
    name = next((line[5:].strip() for line in lines[1:] if line.startswith('Name:')), '')
    swatches = []
    for line in lines[1:]:
        match = re.match(r'^\s*(\d+)\s+(\d+)\s+(\d+)(?:\s|$)', line)
        if not match:
            continue
        rgb = tuple(map(int, match.groups()))
        if max(rgb) > 255:
            raise ValueError('Invalid Krita GPL swatch')
        swatches.append(rgb)
    if len(swatches) > 65536:
        raise ValueError('Unsupported Krita GPL palette size')
    return name, _unique_palette(enumerate(swatches))


def _unique_palette(swatches):
    unique = []
    seen = set()
    for index, rgb in swatches:
        rgb = tuple(rgb)
        if rgb not in seen:
            unique.append([*rgb, index])
            seen.add(rgb)
    if not 1 <= len(unique) <= 256:
        raise ValueError('Unsupported Krita Palettize palette size')
    return unique


def _kpl_swatches(raw):
    from io import BytesIO
    from zipfile import ZipFile, BadZipFile
    from PIL import ImageCms
    from krita_cdl_color import cdl_channels_to_srgb

    def read(archive, name):
        if archive.getinfo(name).file_size > 1024 * 1024:
            raise ValueError('Krita KPL member exceeds size limit')
        return archive.read(name)

    def xml(archive, name):
        data = read(archive, name)
        if re.search(rb'<!ENTITY|<!DOCTYPE[^>]*\[', data, re.I):
            raise ValueError('Unsupported Krita KPL declaration')
        return ET.fromstring(data)

    profiles = {}
    try:
        with ZipFile(BytesIO(raw)) as archive:
            root = xml(archive, 'colorset.xml')
            if 'profiles.xml' in archive.namelist():
                for profile in xml(archive, 'profiles.xml').findall('Profile'):
                    data = read(archive, profile.attrib['filename'])
                    profiles[profile.attrib['name']] = ImageCms.getOpenProfile(BytesIO(data))
    except (BadZipFile, ET.ParseError, KeyError, OSError, ImageCms.PyCMSError) as exc:
        raise ValueError('Invalid Krita KPL resource') from exc

    if root.tag != 'ColorSet':
        raise ValueError('Invalid Krita KPL colorset')
    columns = int(root.get('columns', '16')) or 16
    if not 1 <= columns <= 4096:
        raise ValueError('Unsupported Krita KPL column count')

    swatches = []
    offset = 0
    for group in [root, *root.findall('Group')]:
        cells = {}
        next_empty = 0
        for entry in group.findall('ColorSetEntry'):
            if not len(entry) or entry[0].tag == 'Position':
                continue
            position = entry.find('Position')
            if position is None:
                while next_empty in cells:
                    next_empty += 1
                cell = next_empty
            else:
                row, column = int(position.get('row', '0')), int(position.get('column', '0'))
                if row < 0 or not 0 <= column < columns:
                    continue
                cell = row * columns + column
            if offset + cell > 65535:
                raise ValueError('Krita KPL color index exceeds limit')
            color = entry[0]
            if root.get('version') == '1.0' and color.tag == 'Lab':
                color.set('L', str(float(color.get('L', '0')) * 100))
                for channel in ('a', 'b'):
                    centered = (float(color.get(channel, '0')) - .5) * 2
                    color.set(channel, str(centered * (128 if centered <= 0 else 127)))
            cells[cell] = cdl_channels_to_srgb(color, profiles)
        rows = int(group.get('rows', '20'))
        if 'rows' not in group.attrib and cells:
            rows = min(rows, len(cells) // columns + 1)
        used_rows = max(cells, default=-1) // columns + 1
        swatches.extend((offset + cell, rgb) for cell, rgb in sorted(cells.items()))
        offset += max(rows, used_rows) * columns
    return root.get('name', ''), _unique_palette(swatches)


def _palettize_config(root, resources, resolve_pattern):
    from pathlib import Path, PurePosixPath
    from brush_numeric import qt_text_int
    from krita_import import _profile_resource_name, _resource_penalty
    from native_timing195 import _native_bool

    props = read_root_filter_config(root)
    digest = props.get('md5sum', '').lower()
    name = props.get('palette', '')
    # FilterOp reads factoryConfiguration(), which is empty in Palettize.
    # Default palette and alpha clipping belong to defaultConfiguration().
    if not (digest or name):
        return dict(version=3, kind='palettize', colors=[], lab=True,
                    alphaMode=2, alphaClip=0, alphaIndex=0)
    dither_on = _native_bool(props, 'ditherEnabled')
    space = qt_text_int(props.get('colorspace', '0'))
    alpha_on = _native_bool(props, 'alphaEnabled')
    alpha_mode = qt_text_int(props.get('alphaMode', '0')) if alpha_on else 2
    try:
        clip = float(props.get('alphaClip', '0'))
    except ValueError:
        clip = 0
    index = qt_text_int(props.get('alphaIndex', '0'))
    if space not in (0, 1) or alpha_mode not in (0, 1, 2) or not 0 <= clip <= 1 or not 0 <= index <= 65535:
        raise ValueError('Invalid Palettize parameters')
    candidate = None
    matches = {}
    registered = []
    resources = {} if resources is None else resources
    pool = ChainMap(getattr(resources, 'palette_resources', {}), resources)
    for key, value in pool.items():
        path = PurePosixPath(key)
        parse = {'.gpl': _gpl_swatches, '.kpl': _kpl_swatches}.get(path.suffix.lower())
        if 'palettes' not in path.parts[:-1] or parse is None:
            continue
        selected = _linked_filter_resource(value, digest)
        if selected is None:
            continue
        raw, checksum = selected
        profile_name = _profile_resource_name(value)
        if profile_name is not None:
            if checksum == digest or name and name == profile_name:
                _, swatches = parse(raw)
                registered.append((checksum != digest, _resource_penalty(value, name=name), swatches))
            continue
        if checksum == digest:
            _, candidate = parse(raw)
            registered.append((False, 0, candidate))
            break
        if name:
            try:
                palette_name, swatches = parse(raw)
            except ValueError:
                continue
            if name in (palette_name, path.stem):
                matches[checksum] = swatches
    if registered:
        name_only, _, matched_palette = min(registered, key=lambda match: match[:2])
        if not name_only:
            candidate = matched_palette
    else:
        matched_palette = None
    if candidate is None and (digest or name == 'Default'):
        # Krita's stock Default palette at the revision in krita-stock-sources.json.
        stock = Path(__file__).with_name('resources') / 'krita-default.gpl'
        installed = (Path(root) / 'krita/palettes/default.gpl' for root in ('/usr/share', '/usr/local/share'))
        stock_fallback = None
        for file in (stock, *installed):
            if not file.is_file() or file.stat().st_size > 1024 * 1024:
                continue
            raw = file.read_bytes()
            if hashlib.md5(raw).hexdigest() == digest:
                _, candidate = _gpl_swatches(raw)
                break
            if stock_fallback is None and not matches and matched_palette is None and name == 'Default':
                stock_fallback = raw
        if candidate is None and stock_fallback is not None:
            _, candidate = _gpl_swatches(stock_fallback)
    if candidate is None and matched_palette is not None:
        candidate = matched_palette
    if candidate is None and len(matches) == 1:
        candidate = next(iter(matches.values()))
    if candidate is None:
        raise ValueError('Missing or ambiguous Palettize palette resource')
    result = dict(version=3, kind='palettize', colors=candidate, lab=space == 0,
                  alphaMode=3 if alpha_on and alpha_mode == 2 and dither_on else alpha_mode,
                  alphaClip=clip, alphaIndex=index)
    if dither_on:
        mode = _qt_int_strict(props.get('dither/colorMode', '0'))
        scale = float(props.get('dither/offsetScale', '0'))
        if mode not in (0, 1) or not 0 <= scale <= 1:
            raise ValueError('Invalid Palettize dither parameters')
        result['ordered'] = dict(mode=mode, scale=scale,
                                 color=_filter_dither(props, resolve_pattern),
                                 alpha=_filter_dither(props, resolve_pattern, 'alphaDither/')
                                 if result['alphaMode'] == 3 else None)
    return result


def _halftone_multigrid(props, settings, number):
    def integer(key, default, low, high):
        value = _qt_int_strict(props.get(settings + key, str(default)))
        if not low <= value <= high:
            raise ValueError('Invalid Halftone Multigrid parameter: ' + key)
        return value

    serialized = props.get(settings + 'gradientXML', '')
    if serialized.strip():
        rgba = _embedded_gradient_table(serialized, False, None)['rgba']
    else:
        rgba = [v for i in range(256) for v in (0, 255 - i, i, 255)]
    return dict(rgba=rgba, divisions=integer('divisions', 1, 0, 100),
                dimensions=integer('dimensions', 5, 3, 36),
                offset=number(settings + 'offset', .2, 0, .5),
                ratios=[number(settings + key, default, -2, 2) for key, default in
                        (('colorRatio', 1), ('colorIndex', 0), ('colorIntersect', 0))],
                lineColor=_cdl_rgb(props.get(settings + 'lineColor'), 0),
                lineWidth=integer('lineWidth', 1, 0, 10000),
                connector=integer('connectorType', 0, 0, 5),
                connectorColor=_cdl_rgb(props.get(settings + 'connectorColor'), 0),
                connectorWidth=integer('connectorWidth', 1, 0, 10000))


def _halftone_simplex(props, settings, number):

    from krita_import import enabled

    custom_seed = props.get(settings + 'custom_seed_string', '')
    if custom_seed.strip():
        seed = 0
        mask = (1 << 64) - 1
        for index, value in enumerate(hashlib.md5(custom_seed.encode('utf-8')).digest()):
            if value >= 128:
                value -= 256
            bits = value & mask
            seed += ((bits << index) | (bits >> (64 - index))) & mask
        seed &= 0xffffffff
    else:
        try:
            seed = int(props.get(settings + 'seed', '0'))
        except ValueError:
            seed = 0
        if not 0 <= seed <= 0xffffffff:
            seed = 0

    # OpenSimplex v1.1 uses a signed 64-bit LCG for the permutation.
    def signed64(value):
        return (value + (1 << 63)) % (1 << 64) - (1 << 63)

    def advance(value):
        return signed64(value * 6364136223846793005 + 1442695040888963407)

    seed = advance(advance(advance(seed)))
    source = list(range(256))
    permutation = [0] * 256
    for index in range(255, -1, -1):
        seed = advance(seed)
        selected = signed64(seed + 31) % (index + 1)
        permutation[index] = source[selected]
        source[selected] = source[index]
    return dict(permutation=permutation, looping=enabled(props.get(settings + 'looping')),
                frequency=number(settings + 'frequency', 25, 0, 100000),
                ratioX=number(settings + 'ratio_x', 1, 0, 100000),
                ratioY=number(settings + 'ratio_y', 1, 0, 100000))


def _halftone_gradient(props, settings, number):
    from krita_import import enabled

    def option(key, values, default):
        value = props.get(settings + key, default)
        return values.index(value) if value in values else values.index(default)

    units = ('pixels', 'percent_of_width', 'percent_of_height', 'percent_of_longest_side', 'percent_of_shortest_side')

    def position(key, default, unit):
        return [number(settings + key, default, -1e6, 1e6), option(key + '_units', units, unit)]

    start = [position('start_position_x', 0, units[1]), position('start_position_y', 50, units[2])]
    system = props.get(settings + 'end_position_coordinate_system', props.get(settings + 'end_positiom_coordinate_system'))
    if system == 'polar':
        angle = math.radians(number(settings + 'end_position_angle', 0, -1e6, 1e6))
        end = [position('end_position_distance', 100, units[1]), [angle, 0]]
        relative = [True, True]
    else:
        end = [position('end_position_x', 100, units[1]), position('end_position_y', 50, units[2])]
        relative = [props.get(settings + 'end_position_' + axis + '_positioning') == 'relative' for axis in ('x', 'y')]
    shapes = ('linear', 'bilinear', 'radial', 'square', 'conical', 'conical_symetric', 'spiral', 'reverse_spiral', 'polygonal')
    serialized = props.get(settings + 'gradient', '')
    if serialized.strip():
        rgba = _embedded_gradient_table(serialized, False, None)['rgba']
    else:
        rgba = [v for i in range(256) for v in (i, i, i, 255)]
    return dict(rgba=rgba, start=start, end=end, relative=relative, polar=system == 'polar',
                shape=option('shape', shapes, 'linear'), repeat=option('repeat', ('none', 'forwards', 'alternate'), 'none'),
                reverse=enabled(props.get(settings + 'reverse')),
                dither=enabled(props.get(settings + 'dither')),
                antialias=number(settings + 'antialias_threshold', 0, 0, 100000))


def _halftone_pattern(props, settings, number, resolve_pattern):
    from krita_import import enabled, raster

    if resolve_pattern is None:
        raise ValueError('Missing Halftone Pattern resolver')
    raw, filename = resolve_pattern(props.get(settings + 'fileName', ''), pattern=True,
                                    md5=props.get(settings + 'md5sum', ''),
                                    name=props.get(settings + 'pattern', 'Grid01.pat'))
    image = raster(raw, filename)
    if max(image.size) > 256:
        raise ValueError('Halftone Pattern exceeds 256 pixels per side')

    def transform(key, default, low=-1e6, high=1e6):
        return number(settings + 'transform_' + key, default, low, high)

    def toggle(key, default):
        return enabled(props.get(settings + 'transform_' + key, default))

    def integer(key, default):
        return _qt_int_strict(props.get(settings + 'transform_' + key, str(default)))

    rx, ry = (math.radians(transform('rotation_' + axis, 0)) for axis in ('x', 'y'))
    sx = transform('scale_x', 1)
    sy = sx if toggle('keep_scale_aspect', 'true') else transform('scale_y', 1)
    hx, hy = transform('shear_x', 0), transform('shear_y', 0)
    angle = math.radians(transform('rotation_z', 0))
    cos, sin = math.cos(angle), math.sin(angle)
    ux, uy = sx * cos + hx * sy * sin, hy * sx * cos + sy * sin
    vx, vy = -sx * sin + hx * sy * cos, -hy * sx * sin + sy * cos
    if not (rx or ry) and toggle('align_to_pixel_grid', 'false'):
        width = image.width * integer('align_to_pixel_grid_x', 1)
        height = image.height * integer('align_to_pixel_grid_y', 1)
        if min(width, height) <= 0:
            raise ValueError('Invalid Halftone Pattern repetition grid')
        from screentone_template import snap_repetition

        (ax, ay), (bx, by) = snap_repetition((ux * width, uy * width), (vx * height, vy * height))
        ux, uy, vx, vy = ax / width, ay / width, bx / height, by / height

    denominator = None
    if rx or ry:
        # QTransform applies translation, then Z/Y/X rotations, scale and shear.
        cx, cy = math.cos(rx), math.cos(ry)
        ux, uy = sx * cy * cos + hx * sy * cx * sin, hy * sx * cy * cos + sy * cx * sin
        vx, vy = -sx * cy * sin + hx * sy * cx * cos, -hy * sx * cy * sin + sy * cx * cos
        wx = -(math.sin(ry) * cos + math.sin(rx) * sin) / 1024
        wy = (math.sin(ry) * sin - math.sin(rx) * cos) / 1024
    det = ux * vy - uy * vx
    if abs(det) < 1e-12:
        raise ValueError('Degenerate Halftone Pattern transform')
    matrix = [vy / det, -vx / det, -uy / det, ux / det, -integer('offset_x', 0), -integer('offset_y', 0)]
    if rx or ry:
        denominator = [-(wx * matrix[0] + wy * matrix[2]), -(wx * matrix[1] + wy * matrix[3])]
    if any(abs(v) > 1e10 for v in matrix + (denominator or [])):
        raise ValueError('Halftone Pattern transform exceeds supported range')

    linear = [(v / 255 / 12.92 if v / 255 <= .04045 else ((v / 255 + .055) / 1.055) ** 2.4)
              for v in range(256)]
    values = []
    for r, g, b, a in image.convert('RGBA').getdata():
        gray = .2126 * linear[r] + .7152 * linear[g] + .0722 * linear[b]
        gray = 12.92 * gray if gray <= .0031308 else 1.055 * gray ** (1 / 2.4) - .055
        values.extend((round(gray * 255), a))
    result = dict(matrix=matrix, width=image.width, height=image.height, values=values)
    if denominator is not None:
        result['denominator'] = denominator
    return result


def _halftone_config(root, resolve_pattern):
    props = read_root_filter_config(root)
    mode = props.get('mode', '')
    if not mode:
        # The FilterOp factory leaves mode unset. Native processImpl returns
        # without modifying the device. Only panel defaults select Screentone.
        return _halftone_channel({}, 'intensity_', 'intensity', resolve_pattern)
    if mode == 'independent_channels':
        if props.get('color_model_id', 'RGBA') != 'RGBA':
            raise ValueError('Halftone independent channels require RGBA')
        channels = [_halftone_channel(props, 'RGBA_channel%d_' % index, 'alpha', resolve_pattern)
                    for index in (2, 1, 0)]
        result = _halftone_channel({}, 'alpha_', 'alpha', resolve_pattern)
        result['channels'] = [{k: c[k] for k in ('enabled', 'hardness', 'invert', 'solid', 'screen', 'pattern', 'gradient', 'simplex', 'multigrid', 'seexpr') if k in c}
                              for c in channels]
        return result
    if mode not in ('intensity', 'alpha'):
        raise ValueError('Unsupported Halftone mode: ' + mode)
    return _halftone_channel(props, mode + '_', mode, resolve_pattern)


def _halftone_channel(props, prefix, mode, resolve_pattern):
    from native_timing195 import _native_bool

    generator = props.get(prefix + 'generator', '')
    if generator not in ('screentone', 'color', 'pattern', 'gradient', 'simplex_noise', 'multigrid', 'seexpr', ''):
        raise ValueError('Unsupported Halftone generator: ' + generator)

    def number(key, default, low, high):
        value = float(props.get(key, default))
        if not low <= value <= high:
            raise ValueError('Invalid Halftone parameter: ' + key)
        return value

    def color(key, default, opacity):
        return [*_cdl_rgb(props.get(key), default), round(opacity * 255 / 100)]

    foreground = color(prefix + 'foreground_color', 0, number(prefix + 'foreground_opacity', 100, 0, 100))
    background = color(prefix + 'background_color', 255, number(prefix + 'background_opacity', 100, 0, 100))
    settings = prefix + 'generator_' + generator + '_'
    screen = None
    # The solid generator uses fillRect with the opaque KoColor overload.
    solid_color = color(settings + 'color', 0, 100)
    if generator == 'screentone':
        pattern = _qt_int_strict(props.get(settings + 'pattern', '0'))
        shape = _qt_int_strict(props.get(settings + 'shape', '0'))
        if pattern not in (0, 1) or not 0 <= shape <= 4:
            raise ValueError('Invalid Halftone Screentone shape')
        interpolation = _qt_int_strict(props.get(settings + 'interpolation', '0'))
        equalization = _qt_int_strict(props.get(settings + 'equalization_mode', '2'))
        if interpolation not in (0, 1) or equalization not in (0, 1, 2):
            raise ValueError('Invalid Halftone Screentone sampling')
        if _qt_int_strict(props.get(settings + 'size_mode', '0')) == 1:
            sx = number(settings + 'size_x', 10, .01, 10000)
            sy = sx if (settings + 'keep_size_square' not in props or _native_bool(props, settings + 'keep_size_square')) else number(settings + 'size_y', 10, .01, 10000)
        else:
            resolution = number(settings + 'resolution', 300, .01, 10000)
            fx = number(settings + 'frequency_x', 30, .01, 10000)
            fy = fx if (settings + 'constrain_frequency' not in props or _native_bool(props, settings + 'constrain_frequency')) else number(settings + 'frequency_y', 30, .01, 10000)
            sx, sy = max(1, resolution / fx), max(1, resolution / fy)
        angle = math.radians(number(settings + 'rotation', 45, -360, 360))
        sin, cos = math.sin(angle), math.cos(angle)
        shx = number(settings + 'shear_x', 0, -20, 20)
        shy = number(settings + 'shear_y', 0, -20, 20)
        tx = number(settings + 'position_x', 0, -100000, 100000)
        ty = number(settings + 'position_y', 0, -100000, 100000)
        from screentone_template import make_template, qt_round, snap_repetition

        aligned = (settings + 'align_to_pixel_grid' not in props or _native_bool(props, settings + 'align_to_pixel_grid'))
        nx = _qt_int_strict(props.get(settings + 'align_to_pixel_grid_x', '1')) if aligned else 1
        ny = _qt_int_strict(props.get(settings + 'align_to_pixel_grid_y', '1')) if aligned else 1
        if not (1 <= nx <= 1000 and 1 <= ny <= 1000):
            raise ValueError('Invalid Halftone Screentone alignment')
        ux, uy = (cos * sx - sin * sy * shy), (-sin * sx - cos * sy * shy)
        vx, vy = (-cos * sx * shx + sin * sy), (sin * sx * shx + cos * sy)
        vectors = snap_repetition((ux * nx, uy * nx), (vx * ny, vy * ny))
        if aligned:
            (ax, ay), (bx, by) = vectors
            ux, uy, vx, vy = ax / nx, ay / nx, bx / ny, by / ny
            det = ux * vy - uy * vx
            if abs(det) < 1e-8:
                raise ValueError('Degenerate Halftone Screentone grid')
            matrix = [vy / det, -vx / det, -uy / det, ux / det, qt_round(tx), qt_round(ty)]
        else:
            matrix = [cos / sx + shx * sin / sy, -sin / sx + shx * cos / sy,
                      shy * cos / sx + sin / sy, -shy * sin / sx + cos / sy, tx, ty]
        screen = dict(matrix=matrix, shape=pattern * 5 + shape, interpolation=interpolation, equalize=equalization != 0,
                      brightness=number(settings + 'brightness', 50, 0, 100) / 100,
                      contrast=number(settings + 'contrast', 95, 0, 100) / 100,
                      invert=_native_bool(props, settings + 'invert'),
                      foreground=color(settings + 'foreground_color', 0, number(settings + 'foreground_opacity', 100, 0, 100)),
                      background=color(settings + 'background_color', 255, number(settings + 'background_opacity', 100, 0, 100)))
        if equalization == 2:
            template = make_template(vectors, nx, ny, screen['shape'], bool(interpolation), aligned)
            if template is not None:
                screen['template'] = template
    result = dict(version=3, kind='halftone', alpha=mode == 'alpha', enabled=bool(generator),
                hardness=number(prefix + 'hardness', 80, 0, 100) / 100,
                invert=_native_bool(props, prefix + 'invert'), foreground=foreground,
                background=background, solid=solid_color, screen=screen)
    if generator == 'pattern':
        result['pattern'] = _halftone_pattern(props, settings, number, resolve_pattern)
    if generator == 'gradient':
        result['gradient'] = _halftone_gradient(props, settings, number)
    if generator == 'simplex_noise':
        result['simplex'] = _halftone_simplex(props, settings, number)
    if generator == 'multigrid':
        result['multigrid'] = _halftone_multigrid(props, settings, number)
    if generator == 'seexpr':
        script = props.get(settings + 'script', '')
        if '\0' in script or len(script.encode('utf-8')) > 16384:
            raise ValueError('Invalid Halftone SeExpr script')
        result['seexpr'] = script
    return result


def _spatial_filter_config(root,filter_id):
    import base64
    import math
    from brush_numeric import qt_text_int
    props = root_filter_properties(root)

    def read(key):
        node = props[key]
        raw = ''.join(node.itertext())
        if node.get('type')=='bytearray':
            raw=base64.b64decode(''.join(raw.split()),validate=True).partition(b'\0')[0].decode('latin-1')
        return raw,node.get('type')=='bytearray'
    def integer(key,default):
        if key not in props:return default
        raw,is_bytes=read(key)
        return qt_text_int(raw,bytearray=is_bytes)
    def bounded(key,default,lo,hi,clamp_min=False):
        value=integer(key,default)
        if clamp_min:value=max(lo,value)
        if not lo<=value<=hi:raise ValueError(f'{filter_id} {key} outside supported {lo}..{hi}')
        return value
    if filter_id=='oilpaint':
        return dict(version=3,kind='oilPaint',brushSize=bounded('brushSize',1,0,5),smooth=bounded('smooth',30,0,255))
    if filter_id=='pixelize':
        return dict(version=3,kind='pixelize',pixelWidth=bounded('pixelWidth',10,1,512,True),pixelHeight=bounded('pixelHeight',10,1,512,True))
    if filter_id == 'indexcolors':
        from krita_index_colors import lower_index_colors
        return lower_index_colors(lambda key, default: read(key)[0] if key in props else default, props)
    if filter_id == 'colortransfer':
        config = read_root_filter_config(root)
        def moments(prefix, maximum):
            values = []
            for channel in 'LAB':
                try:
                    value = float(config.get(prefix+channel, '0'))
                except ValueError:
                    value = 0.0
                if not 0 <= value <= maximum:
                    raise ValueError(f'Color Transfer {prefix+channel} outside 0..{maximum}')
                values.append(value)
            return values
        # The widget has already computed the statistics. Its filename is not read at runtime.
        return dict(version=3, kind='colorTransfer', mean=moments('mean',65535),
                    secondMoment=moments('sigma',65535**2))
    if filter_id == 'propagatecolors':
        config = read_root_filter_config(root)
        metric = config.get('distanceMetric', 'euclidean')
        try:
            amount = float(config.get('expansionAmount', '10'))
        except ValueError:
            amount = 0.0
        if not 0 <= amount <= 500:
            raise ValueError('Propagate Colors expansionAmount outside 0..500')
        return dict(version=3, kind='propagateColors',
                    metric=metric if metric in ('chessboard','cityBlock','euclidean') else 'euclidean',
                    bounded=config.get('expansionMode') == 'bounded', amount=amount,
                    expandAlpha=config.get('alphaChannelMode') != 'preserve')
    if filter_id == 'raindrops':
        # The widget writes dropsize, but processImpl reads dropSize.
        fish_eyes = integer('fishEyes', 30) & 0xFFFFFFFF
        return dict(version=3, kind='raindrops', dropSize=bounded('dropSize',80,5,200),
                    number=bounded('number',80,0,500), fishEyes=max(1,min(100,fish_eyes)),
                    seed=bounded('seed',0,-2147483648,2147483647))
    if filter_id == 'waveletnoisereducer':
        config = read_root_filter_config(root)
        try:
            threshold = float(config.get('threshold', '7'))
        except ValueError:
            threshold = 0.0
        if not 0 <= threshold <= 256:
            raise ValueError('Wavelet Noise Reducer threshold outside 0..256')
        return dict(version=3, kind='waveletNoiseReducer', threshold=threshold)
    if filter_id == 'gaussiannoisereducer':
        return dict(version=3, kind='gaussianNoiseReducer',
                    threshold=bounded('threshold',15,0,255), windowsize=bounded('windowsize',1,0,10))
    if filter_id == 'roundcorners':
        return dict(version=3, kind='roundCorners', radius=bounded('radius',30,1,2147483647,True))
    if filter_id == 'emboss':
        return dict(version=3, kind='variableEmboss', depth=bounded('depth',30,0,300))
    if filter_id == 'wave':
        def wave_axis(prefix):
            return {key: bounded(prefix + key, default, 0, maximum)
                    for key, default, maximum in (
                        ('wavelength', 50, 99999), ('shift', 50, 99999),
                        ('amplitude', 4, 99999), ('shape', 0, 1))}
        return dict(version=3, kind='wave', horizontal=wave_axis('horizontal'), vertical=wave_axis('vertical'))
    if filter_id=='smalltiles':
        return dict(version=3,kind='smallTiles',numberOfTiles=bounded('numberOfTiles',2,1,5))
    window=2.5
    if 'windowsize' in props:
        raw,_=read('windowsize')
        raw=raw.strip()
        if not re.fullmatch(r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?',raw):
            raise ValueError('Invalid Random Pick windowsize')
        window=float(raw)
    if not math.isfinite(window) or not 0<=window<=100:raise ValueError('Random Pick windowsize outside supported 0..100')
    return dict(version=3,kind='randomPick',level=bounded('level',50,0,100),opacity=bounded('opacity',100,0,100),
                windowsize=window,seeds=[integer(key,None) for key in ('seedThreshold','seedH','seedV')])

def lower_filter192(data,root,params,name,catalog,external,resolve_pattern=None,filter_resources=None):
    from krita_import import _preset_impl,xml,enabled,numeric
    from krita_filter import _legacy_filter_preset
    from native_timing195 import _native_bool
    from independent_mask190 import COMPONENT190
    from texture_combinations191 import COMPONENT191
    from brush_contract import finalize_identity,compatibility
    if root.get('paintopid')!='filter':raise ValueError('Filter192 requires genuine native Filter origin')
    if any(clock_enabled(params, k)for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')):raise ValueError('Expanded Filter192 timers are a separate unsupported scope')
    native_composite = params.get('CompositeOp', 'copy')
    composite = ('erase' if _native_bool(params, 'EraserMode') or native_composite == 'erase'
                 else 'copy' if native_composite == 'copy' else FILTER_RGB_MODES.get(native_composite, FILTER_EXTENDED_MODES.get(native_composite)))
    if composite is None:raise ValueError('Unsupported native Filter destination composite: '+native_composite)
    # Reuse the exact existing kernel/config parser with a harmless local shape.
    kernel=copy.deepcopy(root)
    values={**params,'brush_definition':'<Brush type="auto_brush" spacing="0.1"><MaskGenerator diameter="16" ratio="1" hfade="1" vfade="1" spikes="2" type="circle" id="default"/></Brush>','Filter/smudgeMode':'false','EraserMode':'false','CompositeOp':'copy','Texture/Pattern/Enabled':'false','MaskingBrush/Enabled':'false'}
    for node in list(kernel):
        if node.tag=='param':kernel.remove(node)
    # Only filter configuration is needed; unrelated active keys cannot affect kernel parsing.
    for key,value in values.items():
        if key.startswith('Filter/')or key in('brush_definition','CompositeOp','EraserMode'):ET.SubElement(kernel,'param',name=key).text=value
    if params.get('Filter/id')=='gradientmap':
        f = _gradient_map(root, external if filter_resources is None else filter_resources, resolve_pattern)
    elif params.get('Filter/id')=='halftone':
        f = _halftone_config(root, resolve_pattern)
    elif params.get('Filter/id')=='palettize':
        f = _palettize_config(root, external if filter_resources is None else filter_resources, resolve_pattern)
    elif params.get('Filter/id')=='blur':
        # KisFilterOpSettings::fromXML overwrites the nested property with a
        # freshly constructed configuration read from the root filterconfig.
        # When the root is absent, Blur reads its own native defaults instead.
        config = root_filter_properties(root)
        radius_x = _blur_property_int(config.get('halfWidth'), 5, unsigned=True)
        radius_y = _blur_property_int(config.get('halfHeight'), 5, unsigned=True)
        strength = _blur_property_int(config.get('strength'), unsigned=True)
        angle = _blur_property_int(config.get('rotate')) % 180
        shape = 'rectangle' if _blur_property_int(config.get('shape')) == 1 else 'ellipse'
        if not (0 <= radius_x <= 100 and 0 <= radius_y <= 100 and 0 <= strength <= 100):
            raise ValueError('Blur radius or strength exceeds the supported range')
        f = dict(version=3, kind='nativeBlur', radiusX=radius_x, radiusY=radius_y,
                 strength=strength, angle=angle, shape=shape)
    elif params.get('Filter/id') in ('lens blur', 'motion blur'):
        config = root_filter_properties(root)
        if params['Filter/id'] == 'motion blur':
            length = abs(_blur_property_int(config.get('blurLength'), 5))
            if length > 200:
                raise ValueError('Motion Blur length outside supported range')
            f = dict(version=3, kind='motionBlur', length=length, angle=_blur_property_int(config.get('blurAngle')) % 180)
        else:
            shapes = ('Triangle', 'Quadrilateral (4)', 'Pentagon (5)', 'Hexagon (6)', 'Heptagon (7)', 'Octagon (8)')
            shape_node = config.get('irisShape')
            shape, _ = _blur_property_text(shape_node)
            sides = shapes.index(shape) + 3 if shape in shapes else 0
            # getIrisPolygon reuses one QVariant; missing fields leave it untouched.
            radius_node = config.get('irisRadius', shape_node)
            rotation_node = config.get('irisRotation', radius_node)
            radius = _blur_property_int(radius_node, unsigned=True)
            half_width = _blur_property_int(config.get('halfWidth'), 5, unsigned=True)
            half_height = _blur_property_int(config.get('halfHeight'), 5, unsigned=True)
            if not all(0 <= size <= 100 for size in (radius, half_width, half_height)):
                raise ValueError('Lens Blur radius or halo outside supported range')
            f = dict(version=3, kind='lensBlur', sides=sides, radius=radius,
                     angle=_blur_property_int(rotation_node, unsigned=True) % 360,
                     halfWidth=half_width, halfHeight=half_height)
    elif params.get('Filter/id') == 'height to normal':
        config = read_root_filter_config(root)
        operator = config.get('type', '')
        f = dict(version=3, kind='heightToNormal',
                 radiusX=float(config.get('horizRadius', '1')), radiusY=float(config.get('vertRadius', '1')),
                 defaultHaloX='horizRadius' not in config, defaultHaloY='vertRadius' not in config,
                 operator=operator if operator in ('prewitt', 'simple') else 'sobel',
                 channel=_qt_int_strict(config.get('channelToConvert', '0')),
                 swizzle=[_qt_int_strict(config.get(key, fallback)) for key, fallback in
                          (('redSwizzle', '0'), ('greenSwizzle', '2'), ('blueSwizzle', '4'))])
    elif params.get('Filter/id') == 'phongbumpmap':
        config = read_root_filter_config(root)

        def enabled(key):
            return config.get(key, '').lower() not in ('', '0', 'false')

        def angle(key):
            try:
                return _qt_int_strict(config.get(key, '0')) % 360
            except ValueError:
                # The serialized QString uses QVariant::toInt, including
                # its zero fallback for fractional or invalid angles.
                return 0

        lights = []
        for index in range(4):
            color = config.get(f'illuminantColor{index}')
            if enabled(f'illuminantIsEnabled{index}') and color is not None:
                rgb, _ = _qcolor_rgb(color) or ([0, 0, 0], False)
                lights.append(dict(color=rgb,
                                   azimuth=angle(f'Azimuth{index}'), inclination=angle(f'Inclination{index}')))
        channel = config.get('heightChannel', 'FAIL')
        # A missing height channel is a processing no-op. Unknown localized
        # channel names fall back to the first channel of the RGBA8 device (blue).
        channel_index = {'Red': 0, 'Green': 1, 'Blue': 2, 'Alpha': 3}.get(channel, 2)
        f = dict(version=3, kind='phongBumpmap', channel=None if channel == 'FAIL' else channel_index,
                 normalMap=enabled('useNormalMapIsEnabled'), ambient=float(config.get('ambientReflectivity', '0')),
                 diffuse=float(config.get('diffuseReflectivity', '0')) if enabled('diffuseReflectivityIsEnabled') else 0,
                 specular=float(config.get('specularReflectivity', '0')) if enabled('specularReflectivityIsEnabled') else 0,
                 shininess=_qt_int_strict(config.get('shinynessExponent', '0')), lights=lights)
    elif params.get('Filter/id') in ('mean removal', 'emboss laplascian', 'emboss all directions', 'emboss horizontal and vertical', 'emboss vertical only', 'emboss horizontal only'):
        f = dict(version=3, kind='fixedConvolution', kernel=params['Filter/id'])
    elif params.get('Filter/id') == 'sharpen':
        f = dict(version=3, kind='sharpen')
    elif params.get('Filter/id') == 'edge detection':
        config = read_root_filter_config(root)
        modes = ('sobel', 'prewitt', 'simple')
        outputs = ('pythagorean', 'radian', 'xGrowth', 'xFall', 'yGrowth', 'yFall')
        f = dict(version=3, kind='edgeDetection',
                 radiusX=float(config.get('horizRadius', '0')), radiusY=float(config.get('vertRadius', '0')),
                 defaultHaloX='horizRadius' not in config, defaultHaloY='vertRadius' not in config,
                 operator=config['type'] if config.get('type') in modes else 'sobel',
                 output=config['output'] if config.get('output') in outputs else 'pythagorean',
                 transparency=config.get('transparency', 'false').lower() not in ('', '0', 'false'))
    elif params.get('Filter/id') == 'gaussianhighpass':
        config = read_root_filter_config(root)
        f = dict(version=3, kind='gaussianHighPass', blurAmount=float(config.get('blurAmount', '1')),
                 defaultHalo='blurAmount' not in config)
    elif params.get('Filter/id') in ('perchannel', 'crosschannel', 'brightnesscontrast'):
        from krita_channel_curves import lower_channel_curves
        f = lower_channel_curves(params['Filter/id'], read_root_filter_config(root))
    elif params.get('Filter/id') == 'levels':
        f = _levels_filter(root)
    elif params.get('Filter/id') in ('dodge', 'burn'):
        config = read_root_filter_config(root)
        if set(config) - {'exposure', 'type'}:
            raise ValueError('Unknown Dodge/Burn setting')
        exposure = float(config.get('exposure', '0.5'))
        tone = _qt_int_strict(config.get('type', '1'))
        f = dict(version=3, kind='dodgeBurn', burn=params['Filter/id'] == 'burn',
                 exposure=exposure, tone=tone if tone in (0, 2) else 1)
    elif params.get('Filter/id') == 'asc-cdl':
        config = read_root_filter_config(root)
        defaults = {'slope': 0, 'offset': 255, 'power': 0}
        if set(config) - defaults.keys():
            raise ValueError('Unknown ASC CDL setting')
        f = dict(version=3, kind='ascCDL',
                 **{key: _cdl_rgb(config.get(key), fallback) for key, fallback in defaults.items()})
    elif params.get('Filter/id') == 'colortoalpha':
        config = read_root_filter_config(root)
        if set(config) - {'targetcolor', 'threshold'}:
            raise ValueError('Unknown Color to Alpha setting')
        target, opaque = _qcolor_rgb(config.get('targetcolor', '#fff')) or ([0, 0, 0], False)
        threshold = _qt_int_strict(config.get('threshold', '1'))
        f = dict(version=3, kind='colorToAlpha', target=target, targetVisible=opaque,
                 threshold=threshold)
    elif params.get('Filter/id')=='threshold':
        node = root_filter_properties(root).get('threshold')
        raw = ''.join(node.itertext()) if node is not None else ''
        bytearray_property = node is not None and node.get('type') == 'bytearray'
        threshold = qt_base64_int(raw) if bytearray_property else qt_text_int(raw)
        # intensity8 is 0..255, so values outside this range are equivalent
        # to the two finite endpoints used by the GPU descriptor.
        f={'version':3,'kind':'threshold','threshold':max(-1,min(255,threshold))}
    elif params.get('Filter/id') in ('oilpaint','pixelize','smalltiles','randompick','wave','emboss','roundcorners','gaussiannoisereducer','raindrops','propagatecolors','colortransfer','waveletnoisereducer','indexcolors'):
        f=_spatial_filter_config(root,params['Filter/id'])
    elif params.get('Filter/id') == 'autocontrast':
        f = dict(version=3, kind='autoContrast')
    elif params.get('Filter/id')=='normalize':
        # Native Normalize ignores its filter configuration.
        f={'version':3,'kind':'normalize'}
    elif params.get('Filter/id') == 'fastcoloroverlay':
        from filter_mask192 import FAST_OVERLAY_MODES
        config = read_root_filter_config(root)
        raw = config.get('color', '#3e8cec').strip()
        parsed = _qcolor_rgb(raw)
        if parsed is None:
            raise ValueError('Unsupported Fast Color Overlay QColor')
        rgb, visible = parsed
        alpha = int(raw[1:3],16) if re.fullmatch(r'#[0-9a-fA-F]{8}',raw) else 255 if visible else 0
        mode = config.get('compositeop','normal')
        blend = FAST_OVERLAY_MODES.get(mode)
        if blend is None:
            raise ValueError('Unsupported Fast Color Overlay composite: ' + mode)
        opacity = _qt_int_strict(config.get('opacity','100'))
        if not 0 <= opacity <= 100:
            raise ValueError('Invalid Fast Color Overlay opacity')
        f = dict(version=3,kind='fastColorOverlay',color=[*rgb,alpha],opacity=opacity,blend=blend)
    elif params.get('Filter/id')=='resettransparent':
        # Krita ignores this filter's configuration.
        f={'version':3,'kind':'resetTransparent'}
    elif params.get('Filter/id') in ('maximize','minimize'):
        # Both native filters ignore the entire filter configuration.
        f={'version':3,'kind':params['Filter/id']}
    elif params.get('Filter/id')=='noise':
        # Native FilterOp replaces the copied property with factory config
        # loaded from the root. Null slots request a new seed at each
        # process invocation, derived from the recorded gesture stream.
        config=read_root_filter_config(root)
        if set(config)-{'level','opacity','grayscale','seedThreshold','seedRed','seedGreen','seedBlue'}:raise ValueError('Unknown Noise setting')
        def integer(key,default,limit):
            try:value=_qt_int_strict(config.get(key,str(default)))
            except (ValueError,TypeError):raise ValueError('Invalid Noise parameter')from None
            if not 0<=value<=limit:raise ValueError('Noise parameter outside native range')
            return value
        keys=('seedThreshold','seedRed','seedGreen','seedBlue')
        missing_noise_seeds=[key for key in keys if key not in config]
        seeds=[_qt_int_strict(config[key]) if key in config else None for key in keys]
        gray=config.get('grayscale','false').lower()
        if gray not in ('true','false','1','0'):raise ValueError('Invalid Noise grayscale')
        f={'version':280,'kind':'noise','level':integer('level',50,100),'opacity':integer('opacity',100,100),'grayscale':gray in ('true','1'),'seeds':seeds}
    elif params.get('Filter/id')=='hsvadjustment':
        config=read_root_filter_config(root)
        if set(config)-{'h','s','v','type','colorize','compatibilityMode'}:raise ValueError('Unknown HSV adjustment setting')
        model = _qt_int_strict(config.get('type', '1'))
        hue = _qt_int_strict(config.get('h', '0'))
        saturation = _qt_int_strict(config.get('s', '0'))
        value = _qt_int_strict(config.get('v', '0'))
        colorize = config.get('colorize', 'false').strip().lower() not in ('false', '0', '')
        legacy = config.get('compatibilityMode', 'true').strip().lower() not in ('false', '0', '')
        if not (0 <= model <= 4 and -100 <= value <= 100):
            raise ValueError('HSV model or value outside supported range')
        hue_range = (0, 360) if colorize and model != 4 else (0, 100) if colorize else (-100, 100) if model == 4 else (-180, 180)
        if not (hue_range[0] <= hue <= hue_range[1] and (-100 if not colorize else 0) <= saturation <= 100):
            raise ValueError('HSV hue or saturation outside supported range')
        f = dict(version=3, kind='hsvAdjustment', model=model, hue=hue,
                 saturation=saturation, value=value, colorize=colorize, legacy=legacy)
    elif params.get('Filter/id')=='colorbalance':
        config=read_root_filter_config(root)
        keys=[axis+'_'+tone for tone in ('shadows','midtones','highlights') for axis in ('cyan_red','magenta_green','yellow_blue')]
        # Krita's defaultConfiguration writes these six names, but its color
        # transformation reads only magenta_green/yellow_blue; they are not aliases.
        ignored_defaults={axis+'_'+tone for tone in ('shadows','midtones','highlights') for axis in ('yellow_green','magenta_blue')}
        if set(config)-set(keys)-ignored_defaults-{'preserve_luminosity'}:raise ValueError('Unknown Color Balance setting')
        def channel(key):
            try:value=_qt_int_strict(config.get(key,'0'))
            except (ValueError,TypeError):raise ValueError('Invalid Color Balance channel')from None
            if not -100<=value<=100:raise ValueError('Color Balance channel outside native range')
            return value/100
        raw_preserve=config.get('preserve_luminosity','true').lower()
        if raw_preserve not in ('true','false','1','0'):raise ValueError('Invalid Color Balance luminosity flag')
        f={'version':3,'kind':'colorBalance',**{tone:[channel(axis+'_'+tone)for axis in ('cyan_red','magenta_green','yellow_blue')]for tone in ('shadows','midtones','highlights')},'preserveLuminosity':raw_preserve in ('true','1')}
    else:
        f=_legacy_filter_preset(png_preset(kernel),kernel,{p.get('name'):p.text or '' for p in kernel.findall('param')},name,catalog,external,ordinary_wide_spatial=True)['descriptor']['filter']
    if max(f.get('radiusX',0),f.get('radiusY',0))>16 and f['kind'] in ('gaussian','unsharp') and any(str(params.get(k,'')).lower() not in ('','0','1','false','true') for k in ('Filter/smudgeMode','EraserMode','PressureFlow')):raise ValueError('Invalid wide Filter option')
    if f['kind']=='unsharp':
        if f['threshold']!=int(f['threshold']):raise ValueError('Filter192 Unsharp threshold must be integral')
        f['threshold']=int(f['threshold']);f['spatialPolicy']='unsharp-lab-halo-v1'
    if f['kind']=='gaussian':f.update(spatialPolicy='gaussian-halo-v1',amount=.5,threshold=0,lightnessOnly=True)
    f.update(maskPolicy='native-dab-v1',sourcePolicy='canonical-begin-v1',smudgeMode=enabled(params.get('Filter/smudgeMode')),composite=composite)
    node=copy.deepcopy(root);node.set('paintopid','paintbrush');resources=ChainMap({},external);ignored=[]
    # FilterOp constructs only Size/Rotation/Mirror/Texture options. These copied
    # Pixel keys are not runtime options, even when saved in a native preset.
    kept={'Size','Rotation','Mirror','Texture/Strength/'}
    for key,value in params.items():
        if key.startswith('Pressure')and key[8:]not in kept and enabled(value):ignored.append(key)
    if enabled(params.get('MaskingBrush/Enabled')):ignored.append('MaskingBrush/Enabled')
    normal={**params,'CompositeOp':'normal','EraserMode':'false','PaintOpAction':'1','MaskingBrush/Enabled':'false','PressureOpacity':'false','PressureFlow':'false','FlowValue':'1','SoftnessValue':'1','PressureSoftness':'false','PressureSharpness':'false','SharpnessValue':'0','PressureScatter':'false','PressureRatio':'false'}
    for key in list(normal):
        if key.startswith('Pressure')and key[8:]not in kept:normal[key]='false'
        if key.startswith(('HSV','PressureHue','PressureSaturation','PressureValue')):normal.pop(key,None)
    from brush_numeric import qt_text_int
    texture_mode=qt_text_int(normal.get('Texture/Pattern/TexturingMode','0'))
    normal['Texture/Pattern/TexturingMode']=str(1 if texture_mode in (2,3) else texture_mode)
    # FilterOp is a KisBrushBasedPaintOp: KisTextureOption::fillProperties
    # XORs Invert with AutoInvertOnErase when the effective composite is
    # COMPOSITE_ERASE. Filter192 fixes that composite per preset, so fold the
    # additional inversion into the compiled pattern instead of pairing it.
    invert = _native_bool(params, 'Texture/Pattern/Invert')
    auto_invert = composite=='erase' and _native_bool(params, 'Texture/Pattern/AutoInvertOnErase')
    normal['Texture/Pattern/Invert']='true' if invert != auto_invert else 'false'
    normal['Texture/Pattern/AutoInvertOnErase']='false'
    definition=xml(normal.get('brush_definition',''))
    warning=None
    if definition.get('type')=='kis_text_brush':
        definition,warning=text_resource(definition,resources);normal['brush_definition']=ET.tostring(definition,encoding='unicode')
    for child in list(node):
        if child.tag=='param':node.remove(child)
    for key,value in normal.items():
        original=next((p for p in root.findall('param') if p.get('name')==key),None)
        attributes=dict(original.attrib) if original is not None else {'name':key}
        if key in ('Texture/Pattern/Invert','Texture/Pattern/AutoInvertOnErase',
                   'Texture/Pattern/TexturingMode','EraserMode','CompositeOp') or (key=='brush_definition' and warning is not None):
            attributes.pop('type',None)
        ET.SubElement(node,'param',attributes).text=value
    tokens=[(FILTER192,FILTER192.set(True)),(COMPONENT190,COMPONENT190.set(True)),(COMPONENT191,COMPONENT191.set(True))]
    try:result=_preset_impl(png_preset(node),name,catalog,resources,0,stroke_input=False,timed_input=True,_allow_texture_material=True,_default_input_policy=None)
    finally:
        for variable,token in reversed(tokens):variable.reset(token)
    d=result['descriptor'];d.update(version=192,model='mixer',category='wet',paperInteraction=0,flow=1,flowPer='stamp',flowByPressure=[[0,1],[1,1]],opacityByPressure=[[0,1],[1,1]],filter=f,mixer={'load':0,'initialLoad':0,'pickup':1,'strength':1,'source':'previousCanvas'})
    b=d['behavior'];b['rendering']={'mode':'buildUp','blendMode':'normal','accumulation':'directOver','wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'}
    for key in('scatter','wet'):d.pop(key,None)
    for key in list(b):
        if key not in('version','rendering','spacing','rotation','strokeInput','speedInput','sequentialRandom','clockRead','dynamics','modulations','mirror'):b.pop(key)
    for section in('dynamics','modulations'):
        if section in b:
            b[section]={k:v for k,v in b[section].items()if k in('size','angle','grainDepth')}
            if not b[section]:b.pop(section)
    if 'texture'in d:d['texture'].pop('eraseId',None)
    validate_filter192(d)
    from krita_tilt215 import upgrade_filter192
    if upgrade_filter192(d):
        validate_filter192(d)
        result['compatibility'].append(compatibility('filterTilt192','Krita tilt normalization is retained in the native Filter192 mask path; input-device and raster differences require comparison.'))
    bad=[n['feature']for n in result['compatibility']if n['status']=='unsupported']
    if bad:raise ValueError('Unlowered native Filter192 settings: '+', '.join(bad))
    result['compatibility']=[n for n in result['compatibility']if n['feature']!='kritaEngine']
    result['compatibility'].append(compatibility('filterMask192','Native Filter five existing kernels use canonical BEGIN, true OVER/false COPY temporary updates, complete alpha8 dab and destination composite. IMAGE/PIPE_IMAGE bake default-sRGB linear709 then sRGB GrayA times alpha offline; native ICC/Qt/RNG and byte identity are qualified. Pixel-only saved options are ignored by native FilterOp: '+(', '.join(ignored)or'none')+'.'))
    if f['kind'] in ('oilPaint','pixelize','smallTiles','randomPick','wave','variableEmboss'):
        result['compatibility'].append(compatibility('spatialFilter','Captured RGBA8 spatial filter uses the canonical FilterOp request. Premultiplied channel rounding and native device extents may differ.'))
    if f['kind']=='indexColors':
        result['compatibility'].append(compatibility('indexColorsFilter','Qt palette ramps, reduction, weighted Lab matching and alpha steps. sRGB-to-Lab and premultiplied RGBA8 may differ from native LCMS.'))
    if f['kind']=='colorTransfer':
        result['compatibility'].append(compatibility('colorTransferFilter','Uses preset Lab means and second moments. sRGB gamut clipping, hidden RGB and uniform regions can differ from native LCMS.'))
    if f['kind']=='propagateColors' and not f['expandAlpha']:
        result['compatibility'].append(compatibility('propagateColorsPreserveAlpha','Color propagated into zero-alpha pixels cannot be stored on the premultiplied RGBA8 canvas.'))
    if f['kind']=='raindrops':
        result['compatibility'].append(compatibility('raindropsFilter','Uses the native case-sensitive dropSize field and restarts the seeded generator per request. ICC conversion and transparent RGB may differ.'))
    if f['kind']=='autoContrast':
        result['compatibility'].append(compatibility('autoContrast','Builds a Lab lightness histogram per request. sRGB conversion, gamut clipping and uniform highlights can differ from Krita LCMS.'))
    if f['kind']=='waveletNoiseReducer':
        result['compatibility'].append(compatibility('waveletNoiseReducer','Uses the native origin-sensitive row count for positive coordinates. Negative coordinates are bounded to the requested image rows.'))
    if f['kind']=='gaussianNoiseReducer':
        result['compatibility'].append(compatibility('gaussianNoiseReducer','Uses sRGB Lab distance on the captured RGBA8 patch; ICC conversion and paint-device edge pixels can differ.'))
    if f['kind']=='roundCorners':
        result['compatibility'].append(compatibility('roundCornersFilter','Rounds the finite sheet corners. Infinite rooms have no image border, so the filter stage leaves those pixels unchanged.'))
    if f['kind']=='randomPick' and None in f['seeds']:
        result['compatibility'].append(compatibility('randomPickSeeds','Missing threshold, horizontal or vertical seed slots are derived per accepted request from the recorded gesture stream.'))
    if f['kind']=='normalize':result['compatibility'].append(compatibility('normalizeFilter','RGB U8 normal-vector normalization retained; ICC, hidden RGB, low-alpha rounding and native pixels remain approximate.'))
    if f['kind']=='halftone':result['compatibility'].append(compatibility('halftoneFilter','RGBA8 Intensity, Alpha and Independent Channels with Solid, Screentone, Pattern or Gradient; pixel-ranked templates use 16-bit samples within supported bounds, with analytic fallback for oversized or degenerate templates.'))
    if f['kind']=='palettize':result['compatibility'].append(compatibility('palettizeFilter','Palettize uses stored palette order and RGB or D50 Lab nearest-color search. Native ICC, quantization and equal-distance tie order may differ.'))
    if f['kind']=='gradientMap':result['compatibility'].append(compatibility('gradientMapFilter','Stops and segments use saved colors and a 256-entry sRGB lookup; Krita samples using the temporary device extent. Dither thresholds are quantized to 16 bits. Missing configurations use the native black-to-white fallback for installations without a default gradient resource.'))
    if f['kind']=='threshold':result['compatibility'].append(compatibility('thresholdFilter','RGB U8 threshold uses native integer intensity weights and strict comparison; ICC, unpremultiplication, low-alpha rounding and native pixels remain approximate.'))
    if f['kind']=='resetTransparent':result['compatibility'].append(compatibility('resetTransparentFilter','Zero U8-alpha pixels reset to transparent in the captured Filter source; color-space conversions, low-alpha rounding and native pixels remain approximate.'))
    if f['kind'] in ('maximize','minimize'):result['compatibility'].append(compatibility('channelExtremaFilter','All RGB U8 channels tied for the extremum keep their byte value; other color channels become zero and alpha is preserved. The premultiplied canvas cannot recover hidden RGB or distinctions lost at low alpha. Native source-over rounding and GPU output require comparison.'))
    if f['kind'] in ('sharpen', 'fixedConvolution', 'edgeDetection', 'gaussianHighPass'):
        result['compatibility'].append(compatibility('edgeFiltersRGBA8','Spatial filtering uses canonical full-resolution RGBA8 dabs. Native device extents, ICC and integer/FFT rounding can differ from Krita.'))
    if f['kind'] in ('heightToNormal', 'phongBumpmap'):
        result['compatibility'].append(compatibility('normalMapFilterRGBA8','Normal maps and Phong lighting use full-resolution RGBA8. Native ICC, hidden RGB and byte rounding can differ from Krita.'))
    if f['kind'] == 'channelCurves':
        result['compatibility'].append(compatibility('channelCurvesRGBA8','The Grafetto filter uses RGBA8 and the Krita curve order. Lab profile conversion, LCMS interpolation, low-alpha color and byte rounding can differ from Krita.'))
    if f['kind'] == 'levels':
        result['compatibility'].append(compatibility('levelsRGBA8','Levels uses RGB and alpha curves, HSV hue and saturation, and a D50 Lab approximation for lightness. Profile conversion, LUT interpolation and byte rounding can differ from Krita.'))
    if f['kind'] in ('ascCDL', 'colorToAlpha'):
        result['compatibility'].append(compatibility('colorTransformRGBA8','The Grafetto filter uses sRGB RGBA8. Color to Alpha approximates Krita LittleCMS Lab conversion; the premultiplied device cannot recover hidden RGB.'))
    if f['kind']=='hsvAdjustment':
        result['compatibility'].append(compatibility('hsvAdjustmentFilter','Krita HSV, HSL, HCI, HCY, YUV and Colorize on Grafetto RGBA8; profile coefficients and byte rounding may differ.'))
    if f['kind'] in ('lensBlur', 'motionBlur'):
        result['compatibility'].append(compatibility('paintedBlurKernel','Krita iris polygon and motion line geometry retained at full canvas resolution. Rasterization approximates Qt antialiasing and uses the Grafetto RGBA8 convolution.'))
    if f['kind']=='nativeBlur':
        result['compatibility'].append(compatibility('nativeBlurFilter','Krita ellipse and rectangle mask kernels retained; RGBA8 convolution rounding and device-boundary pixels may differ.'))
    if f['kind']=='noise':
        result['compatibility'].append(compatibility('noiseFilter','Native salted 64-bit coordinate noise, strict threshold, RGB byte truncation and integer opacity weights retained. Color-space conversion and premultiplied mixing can differ.'))
        if missing_noise_seeds:result['compatibility'].append(compatibility('noiseMissingSeeds','Missing seeds '+', '.join(missing_noise_seeds)+' are selected for each filter request from the recorded gesture random stream.'))
    if warning:result['compatibility'].append(compatibility('filterText192',warning))
    result['warnings']=[n['feature']+': '+n['detail']for n in result['compatibility']if n['status']!='supported']
    finalize_identity(d,data)
    from krita_import import preset_preview
    from PIL import Image
    import io
    image=Image.open(io.BytesIO(data));image.load();result.update(name=root.get('name')or name,preview=preset_preview(image))
    return result
