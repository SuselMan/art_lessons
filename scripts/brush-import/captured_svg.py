"""Bounded captured SVG subset with local references and inline raster images.

Policies are explicit: native SVG brush mask (white1000px), or captured image
RGBA with declared pixel dimensions. Functional librsvg, not Qt/ICC identity.
"""
import base64
import binascii
from copy import deepcopy
import io
import math
from pathlib import Path
import re
import subprocess
import xml.etree.ElementTree as ET
from PIL import Image

MAX_INPUT=1024*1024
MAX_ELEMENTS=4096
MAX_SELECTOR_VISITS=4*1024*1024
MAX_EXPANDED_ELEMENTS=16384
MAX_EXPANDED_BYTES=4*MAX_INPUT
MAX_TEXT_CHARS=8192
MAX_PIXELS=4*1024*1024
SVG='http://www.w3.org/2000/svg'
SHAPES={'path','rect','circle','ellipse','line','polyline','polygon'}
TEXT_TAGS={'text','tspan'}
FONT_STYLE_TAGS=TEXT_TAGS|{'svg','g','symbol','use','defs','pattern','mask'}
USE_TARGETS=SHAPES|TEXT_TAGS|{'g','use','symbol','image'}
TAGS=USE_TARGETS|{'svg','defs','linearGradient','radialGradient','stop','clipPath'}
GRADIENT_TAGS={'linearGradient','radialGradient'}
PATTERN_ATTRS = {'patternUnits', 'patternContentUnits', 'patternTransform'}
MASK_ATTRS = {'maskUnits', 'maskContentUnits'}
MARKER_ATTRS = {'markerUnits', 'markerWidth', 'markerHeight', 'refX', 'refY', 'orient', 'overflow'}
MARKER_PROPERTIES = {'marker-start', 'marker-mid', 'marker-end'}
MARKER_SHAPES = {'line', 'path', 'polygon', 'polyline'}
FILTER_ATTRS = {
    'filter': {'filterUnits', 'primitiveUnits'},
    'feMerge': set(),
    'feMergeNode': set(),
    'feColorMatrix': {'type', 'values'},
    'feGaussianBlur': {'stdDeviation', 'edgeMode'},
    'feOffset': {'dx', 'dy'},
    'feComposite': {'in2', 'operator', 'k1', 'k2', 'k3', 'k4'},
    'feFlood': {'flood-color', 'flood-opacity'},
    'feBlend': {'in2', 'mode'},
}
IGNORED_FILTER_PRIMITIVES = {
    'feComponentTransfer', 'feConvolveMatrix', 'feDiffuseLighting', 'feDisplacementMap',
    'feDropShadow', 'feFuncA', 'feFuncB', 'feFuncG', 'feFuncR', 'feImage', 'feMorphology',
    'feSpecularLighting', 'feTile', 'feTurbulence',
}
FILTER_ENUMS = {
    'filterUnits': ('objectBoundingBox', 'userSpaceOnUse'),
    'primitiveUnits': ('objectBoundingBox', 'userSpaceOnUse'),
    'type': ('matrix', 'saturate', 'hueRotate', 'luminanceToAlpha'),
    'edgeMode': ('duplicate', 'wrap', 'none'),
    'operator': ('over', 'in', 'out', 'atop', 'xor', 'lighter', 'arithmetic'),
    'mode': ('normal', 'multiply', 'screen', 'darken', 'lighten'),
}
FILTER_NUMBERS = {'values', 'stdDeviation', 'dx', 'dy', 'k1', 'k2', 'k3', 'k4', 'flood-opacity'}
FILTER_BOUNDS = {'x', 'y', 'width', 'height'}

LOCAL_EFFECTS = {'clip-path': 'clip', 'mask': 'mask', 'filter': 'filter', **dict.fromkeys(MARKER_PROPERTIES, 'marker')}
REFERENCE_TARGETS={'use':USE_TARGETS,'gradient':GRADIENT_TAGS,'paint':GRADIENT_TAGS|{'pattern'},'clip':{'clipPath'},'mask':{'mask'},'marker':{'marker'},'filter':{'filter'}}
TEXT_ATTRS={'font-family','font-size','font-weight','font-style','font-variant','text-anchor'}
FONT_NAME=re.compile(r'[A-Za-z][A-Za-z0-9 _-]{0,62}')
XLINK_HREF='{http://www.w3.org/1999/xlink}href'
ATTRS={'id','x','y','x1','y1','x2','y2','cx','cy','r','rx','ry','fx','fy','width','height','viewBox','preserveAspectRatio','d','points','transform','fill','fill-opacity','fill-rule','stroke','stroke-width','stroke-opacity','stroke-linecap','stroke-linejoin','stroke-miterlimit','stroke-dasharray','stroke-dashoffset','opacity','clip-path','clip-rule','clipPathUnits','gradientUnits','gradientTransform','spreadMethod','offset','stop-color','stop-opacity','color','href'}
STYLE={'fill','fill-opacity','fill-rule','stroke','stroke-width','stroke-opacity','stroke-linecap','stroke-linejoin','stroke-miterlimit','stroke-dasharray','stroke-dashoffset','opacity','clip-path','clip-rule','stop-color','stop-opacity','color'}
REF=re.compile(r'url\(\s*#([A-Za-z_][A-Za-z0-9_.:-]*)\s*\)',re.I)
NUMERIC_ATTRS={'x','y','x1','y1','x2','y2','cx','cy','r','rx','ry','fx','fy','width','height','viewBox','d','points','transform','fill-opacity','stroke-width','stroke-opacity','stroke-miterlimit','stroke-dasharray','stroke-dashoffset','opacity','gradientTransform','offset','stop-opacity'}
EDITOR_NAMESPACES={'http://www.inkscape.org/namespaces/inkscape','http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd'}
SVG_VERSION=re.compile(r'[0-9]+(?:\.[0-9]+)?')
NUMBER=re.compile(r'[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?')

def _qt_round(value):
    return int(value + math.copysign(0.5, value))


def _qt_viewbox_extent(origin, extent):
    # QSvgRenderer::viewBox returns QRectF::toRect in Qt 6.
    return _qt_round(extent + (origin - _qt_round(origin)) / 2)


def _length(value):
    text=value.strip()
    if text.endswith('px'):text=text[:-2]
    if not NUMBER.fullmatch(text):raise ValueError('SVG requires explicit pixel dimensions')
    n=float(text)
    if not math.isfinite(n)or n<=0 or n>4096:raise ValueError('SVG dimension exceeds limit')
    return n

def _view_box(value):
    parts = re.split(r'[\s,]+', value.strip())
    if len(parts) != 4:
        raise ValueError('Invalid SVG viewBox')
    try:
        box = list(map(float, parts))
    except ValueError as exc:
        raise ValueError('Invalid SVG viewBox') from exc
    if not all(math.isfinite(coord) for coord in box) or min(box[2:]) <= 0:
        raise ValueError('Invalid SVG viewBox')
    return box


def _krita_symbol_size(symbol):
    view_box = symbol.get('viewBox')
    box = _view_box(view_box) if view_box else None
    # Qt leaves the corresponding scale at 1 when a symbol dimension is absent.
    width = _length(symbol.get('width', str(box[2]) if box else ''))
    height = _length(symbol.get('height', str(box[3]) if box else ''))
    origin = tuple(_qt_svg_length(symbol.attrib.pop(axis, '0')) for axis in ('x', 'y'))
    if box is None:
        box = [0, 0, width, height]
    aspect = symbol.get('preserveAspectRatio', 'xMidYMid meet').split()
    scale_x, scale_y = width / box[2], height / box[3]
    if aspect != ['none']:
        if ('width' not in symbol.attrib or 'height' not in symbol.attrib) and width * box[3] != height * box[2]:
            raise ValueError('Unsupported Krita SVG symbol aspect ratio')
        scale_x = scale_y = (max if aspect[-1:] == ['slice'] else min)(scale_x, scale_y)
    if any(origin) and 'transform' in symbol.attrib:
        raise ValueError('Unsupported transform on displaced Krita SVG symbol')
    # Qt moves the viewport clip by -origin, leaving the shape origin
    # untouched. Apply the opposite shift in viewBox coordinates so SVG
    # rendering cancels the viewport movement for the shape.
    start = [-coord / scale if coord else 0.0 for coord, scale in zip(origin, (scale_x, scale_y))]
    if any(not math.isfinite(coord) or abs(coord) > 1e7 for coord in [*start, *origin]):
        raise ValueError('SVG coordinate exceeds limit')
    symbol.set('viewBox', ' '.join(map(str, [*start, *box[2:]])))
    return (str(width), str(height), origin)


QT_SVG_FONT_SIZES = {
    'xx-small': 6.9, 'x-small': 8.3, 'small': 10, 'medium': 12,
    'large': 14.4, 'x-large': 17.3, 'xx-large': 20.7,
}
QT_SVG_LENGTH_UNITS = {'px': 1, 'pc': 1, '%': 1, 'pt': 1.25, 'mm': 3.543307,
                     'cm': 35.43307, 'in': 90}


def _font_weight(value, policy):
    if value in ('normal', 'bold'):
        return value
    if policy == 'krita-mask-v1' and value in ('bolder', 'lighter'):
        return value
    if policy == 'krita-mask-v1' and re.fullmatch(r'[+-]?[0-9]{1,10}', value):
        weight = int(value)
        if -(2**31) <= weight < 2**31:
            # Qt stores the raw weight for inheritance and clamps only QFont.
            return {1: 'bolder', -1: 'lighter'}.get(weight, str(weight))
    if value in ('100','200','300','400','500','600','700','800','900'):
        return value
    raise ValueError('Unsupported SVG font weight')


def _resolve_relative_weights(root, use_targets):
    # Resolve each rendered occurrence before writing explicit weights. One
    # referenced definition can be drawn under multiple inherited font weights.
    resolved = {}

    def visit(node, inherited, referenced=False):
        if node.tag == 'defs' or (node.tag == 'symbol' and not referenced):
            return
        value = node.get('font-weight')
        weight = inherited
        if value in ('bolder', 'lighter'):
            step = inherited + (100 if value == 'bolder' else -100)
            if not -(2**31) <= step < 2**31:
                raise ValueError('Krita SVG relative font weight overflows')
            weight = min(900, step) if value == 'bolder' else max(100, step)
            display_weight = max(100, min(900, weight))
            if resolved.setdefault(node, display_weight) != display_weight:
                raise ValueError('Krita SVG relative font weight depends on use context')
        elif value == 'normal':
            weight = 400
        elif value == 'bold':
            weight = 700
        elif value is not None:
            weight = int(value)
        for child in node:
            visit(child, weight)
        if node in use_targets:
            visit(use_targets[node], weight, referenced=True)

    visit(root, 400)
    for node in root.iter():
        value = node.get('font-weight')
        if value in ('bolder', 'lighter'):
            if node in resolved:
                node.set('font-weight', str(resolved[node]))
            else:
                del node.attrib['font-weight']
        elif value is not None and value not in ('normal', 'bold'):
            node.set('font-weight', str(max(100, min(900, int(value)))))


def _qt_svg_length(value, *, convert_units=True):
    match = re.fullmatch(r'(.+?)(px|pc|%|pt|mm|cm|in)?', value.strip())
    if not match or not NUMBER.fullmatch(match[1]):
        raise ValueError('Unsupported Qt SVG length')
    factor = QT_SVG_LENGTH_UNITS[match[2] or 'px'] if convert_units else 1
    return float(match[1]) * factor


def _krita_pattern_geometry(pattern, view_box):
    units = pattern.get('patternUnits', 'objectBoundingBox')
    if units not in ('objectBoundingBox', 'userSpaceOnUse'):
        raise ValueError('Unsupported SVG pattern units')
    if pattern.get('patternContentUnits', 'userSpaceOnUse') not in ('objectBoundingBox', 'userSpaceOnUse'):
        raise ValueError('Unsupported SVG pattern content units')
    for axis, extent in zip(('x', 'y', 'width', 'height'), (*view_box[2:], *view_box[2:])):
        raw = pattern.get(axis, '0')
        value = _qt_svg_length(raw)
        if raw.strip().endswith('%'):
            value *= (extent if units == 'userSpaceOnUse' else 1) / 100
        if not math.isfinite(value) or abs(value) > 4096:
            raise ValueError('SVG pattern coordinate exceeds limit')
        if axis in ('width', 'height') and value < 0.0001:
            raise ValueError('SVG pattern dimensions below supported bounds')
        pattern.set(axis, str(value))
    if pattern.get('viewBox'):
        box = _view_box(pattern.get('viewBox'))
        rounded = [_qt_round(box[0]), _qt_round(box[1]),
                   _qt_viewbox_extent(box[0], box[2]), _qt_viewbox_extent(box[1], box[3])]
        if min(rounded[2:]) < 1:
            raise ValueError('Empty Krita SVG pattern viewBox')
        pattern.set('viewBox', ' '.join(map(str, rounded)))
        # Qt sets QPainter's window to the tile viewBox, scaling each axis.
        pattern.set('preserveAspectRatio', 'none')



def _font_size(value):
    # QSvgHandler converts font-size to default SVG coordinates before rendering.
    if value in QT_SVG_FONT_SIZES:
        return str(QT_SVG_FONT_SIZES[value])
    size = _qt_svg_length(value)
    if not math.isfinite(size) or not 0 < size <= 4096:
        raise ValueError('SVG dimension exceeds limit')
    return str(size)

def _style_declarations(text, policy):
    allowed = STYLE | TEXT_ATTRS
    if policy == 'krita-mask-v1':
        allowed |= {'mask', 'filter', 'flood-color', 'flood-opacity', 'color-interpolation-filters'} | MARKER_PROPERTIES
    declarations = {}
    for declaration in text.split(';'):
        if not declaration.strip():
            continue
        key, separator, value = declaration.partition(':')
        key = key.strip()
        if not separator or key not in allowed or key in declarations:
            raise ValueError('Unsupported SVG style')
        declarations[key] = value.strip()
    return declarations


CSS_NAME = r'[A-Za-z_][A-Za-z0-9_-]*'
CSS_ATTRIBUTE_NAME = r'id|xml\\:id|class'
CSS_ATTRIBUTE_VALUE = r'[A-Za-z0-9_][A-Za-z0-9_-]*'
CSS_ATTRIBUTE = (
    rf'\[(?:{CSS_ATTRIBUTE_NAME})'
    rf"""(?:=(?:{CSS_ATTRIBUTE_VALUE}|"{CSS_ATTRIBUTE_VALUE}"|'{CSS_ATTRIBUTE_VALUE}'))?\]"""
)
CSS_QUALIFIER = re.compile(r'([.#])(' + CSS_NAME + r')|(' + CSS_ATTRIBUTE + r')')
CSS_SELECTOR = re.compile(r'(\*|[A-Za-z][A-Za-z0-9]*)?((?:[.#]' + CSS_NAME + r'|' + CSS_ATTRIBUTE + r')*)')
CSS_RELATIONS = {'>': 'parent', '+': 'previous', '~': 'earlier'}
CSS_RULE = re.compile(r'([^{}]+)\{([^{}]*)\}')


def _read_style_rules(node, rules, policy):
    if len(node) or set(node.attrib) - {'type'} or node.get('type', 'text/css').lower() != 'text/css':
        raise ValueError('Unsupported SVG stylesheet')
    tail = re.sub(r'/\*.*?\*/', '', node.text or '', flags=re.S).strip()
    while tail:
        rule = CSS_RULE.match(tail)
        if not rule:
            raise ValueError('Unsupported SVG stylesheet')
        if len(rule[0]) > 4096:
            raise ValueError('SVG stylesheet declaration limit')
        declarations = _style_declarations(rule[2], policy)
        for item in rule[1].split(','):
            tokens = re.sub(r'\s*([>+~])\s*', r' \1 ', item.strip()).split()
            parts = []
            relation = None
            specificity = 0
            for token in tokens:
                if token in CSS_RELATIONS and relation == 'ancestor':
                    relation = CSS_RELATIONS[token]
                    continue
                selector = CSS_SELECTOR.fullmatch(token)
                if not selector:
                    raise ValueError('Unsupported SVG stylesheet selector')
                tag, qualifier_text = selector.groups()
                qualifiers = CSS_QUALIFIER.findall(qualifier_text)
                ids = tuple(name for sigil, name, _ in qualifiers if sigil == '#')
                classes = {name for sigil, name, _ in qualifiers if sigil == '.'}
                attributes = []
                for _, _, attribute in qualifiers:
                    if attribute:
                        name, operator, value = attribute[1:-1].partition('=')
                        if value.startswith(('"', "'")):
                            value = value[1:-1]
                        attributes.append((name == 'class', value if operator else None))
                tag = tag.lower() if tag not in (None, '*') else None
                parts.append((tag, ids, classes, relation, attributes))
                specificity += (tag is not None) + sum(256 if sigil == '#' else 16 for sigil, _, _ in qualifiers)
                relation = 'ancestor'
            if not parts or len(parts) > 16 or relation != 'ancestor':
                raise ValueError('Unsupported SVG stylesheet selector')
            rules.append((tuple(reversed(parts)), (specificity, len(rules)), declarations))
            if len(rules) > 256:
                raise ValueError('SVG stylesheet rule limit')
        tail = tail[rule.end():].lstrip()


def _matches_selector(parts, context, visits):
    for index, (tag, ids, required_classes, _, attributes) in enumerate(parts):
        if index:
            relation = parts[index - 1][3]
            context = context[4] if relation in ('previous', 'earlier') else context[3]
        else:
            relation = None
        while context is not None:
            visits[0] += 1 + len(attributes)
            if visits[0] > MAX_SELECTOR_VISITS:
                raise ValueError('SVG stylesheet matching limit')
            current_tag, node_id, classes, parent, previous, class_text = context
            if ((tag is None or tag == current_tag)
                    and (not ids or ids == (node_id,))
                    and required_classes.issubset(classes)
                    and all(
                        bool(actual) and (wanted is None or actual == wanted)
                        for is_class, wanted in attributes
                        for actual in (class_text if is_class else node_id,)
                    )):
                break
            context = parent if relation == 'ancestor' else previous if relation == 'earlier' else None
        if context is None:
            return False
    return True


def _stylesheet_attributes(rules, context, visits):
    winners = {}
    for parts, priority, declarations in rules:
        if not _matches_selector(parts, context, visits):
            continue
        for key, value in declarations.items():
            previous = winners.get(key)
            if previous is None or priority > previous[0]:
                winners[key] = (priority, value)
    return {key: value for key, (_, value) in winners.items()}


PNG_DATA_URL = 'data:image/png;base64,'
RASTER_DATA_URL = {
    PNG_DATA_URL: 'PNG',
    'data:image/jpeg;base64,': 'JPEG',
    'data:image/bmp;base64,': 'BMP',
}


def _embedded_raster(value, remaining_pixels, policy):
    header, separator, payload = value.partition(',')
    source_format = RASTER_DATA_URL.get(header + separator)
    if policy == 'krita-mask-v1':
        source_format = {
            'data:image/gif;base64,': 'GIF',
            'data:image/tiff;base64,': 'TIFF',
        }.get(header + separator, source_format)
    if source_format is None:
        raise ValueError('Unsupported embedded SVG image format')
    try:
        raw = base64.b64decode(payload, validate=True)
        with Image.open(io.BytesIO(raw), formats=[source_format]) as image:
            pixels = image.width * image.height
            if pixels > remaining_pixels or max(image.size) > 4096:
                raise ValueError('Embedded SVG image pixel limit')
            # QSvgHandler reads one image. Pillow opens GIF/TIFF at index zero.
            if source_format not in ('GIF', 'TIFF') and getattr(image, 'is_animated', False):
                raise ValueError('Animated SVG image unsupported')
            if source_format == 'TIFF':
                bits = image.tag_v2.get(258, (1,))
                if (any(bit not in (1, 8) for bit in bits) or image.tag_v2.get(274, 1) != 1
                        or image.mode not in ('1', 'L', 'P', 'RGB', 'RGBA')):
                    raise ValueError('Unsupported embedded SVG TIFF layout')
            rgba = image.convert('RGBA')
    except (binascii.Error, Image.DecompressionBombError, OSError, SyntaxError) as exc:
        raise ValueError('Invalid embedded SVG raster') from exc
    # Forward a single decoded raster without format-specific metadata or URLs.
    rgba.info.clear()
    png = io.BytesIO()
    rgba.save(png, format='PNG')
    if png.tell() > 512 * 1024:
        raise ValueError('Embedded SVG PNG exceeds encoded size limit')
    return PNG_DATA_URL + base64.b64encode(png.getvalue()).decode('ascii'), pixels


def _svg_tag(node):
    return node.tag.removeprefix('{' + SVG + '}')


def _font_number(value):
    if not NUMBER.fullmatch(value) or abs(float(value)) > 1e7:
        raise ValueError('Invalid embedded SVG font metric')
    return float(value)


def _utf16_units(value):
    # QSvgFont stores the first QChar of each glyph and iterates QString units.
    encoded = value.encode('utf-16-le')
    return [int.from_bytes(encoded[i:i + 2], 'little') for i in range(0, len(encoded), 2)]


def _take_svg_fonts(root, positions):
    fonts = {}
    for parent in root.iter():
        for font in list(parent):
            if _svg_tag(font) != 'font':
                continue
            if _svg_tag(parent) != 'defs':
                raise ValueError('Embedded SVG fonts must be inside defs')
            font_id = font.get('id', '')
            if not FONT_NAME.fullmatch(font_id):
                raise ValueError('Invalid embedded SVG font ID')
            defaults = _font_number(font.get('horiz-adv-x', '0'))
            units = 1000
            names = {font_id: positions[font]}
            glyphs = {}
            for child in font:
                tag = _svg_tag(child)
                if tag == 'font-face':
                    names.setdefault(child.get('font-family') or font_id, positions[child])
                    units = _font_number(child.get('units-per-em', '1000')) or 1000
                    for entry in child.iter():
                        entry_tag = _svg_tag(entry)
                        if entry_tag == 'font-face-name':
                            names.setdefault(entry.get('name') or font_id, positions[entry])
                        elif entry_tag not in ('font-face', 'font-face-src', 'font-face-uri'):
                            raise ValueError('Unsupported embedded SVG font face')
                elif tag == 'hkern' and not len(child):
                    continue  # QSvgHandler ignores SVG kerning.
                elif tag in ('glyph', 'missing-glyph') and not len(child):
                    path = child.get('d', '')
                    if not re.fullmatch(r'[MmZzLlHhVvCcSsQqTtAa0-9eE+.,\s-]*', path):
                        raise ValueError('Invalid embedded SVG glyph path')
                    for number in NUMBER.findall(path):
                        _font_number(number)
                    advance = _font_number(child.get('horiz-adv-x', '-1'))
                    key = (_utf16_units(child.get('unicode', '')) or [0])[0] if tag == 'glyph' else 0
                    glyphs[key] = (path, defaults if advance == -1 else advance)
                else:
                    raise ValueError('Unsupported embedded SVG font element')
            if units <= 0 or any(not FONT_NAME.fullmatch(name) or name in fonts for name in names):
                raise ValueError('Invalid or ambiguous embedded SVG font')
            for name, position in names.items():
                fonts[name] = (units, glyphs, position)
            parent.remove(font)
    return fonts


def _scale_glyph_stroke(node, style, scale):
    # QSvgFont changes the QPen width in glyph coordinates. The relative
    # dash pattern in QPen follows that width, so SVG lengths scale together.
    width = _qt_svg_length(style.get('stroke-width', '1'), convert_units=False) / scale
    if not math.isfinite(width) or not 0 < width <= 1e7:
        raise ValueError('Unsupported embedded SVG glyph stroke width')
    node.set('stroke-width', str(width))
    dasharray = style.get('stroke-dasharray', 'none').strip()
    if dasharray == 'none':
        return
    lengths = [_font_number(length) / scale for length in re.split(r'[\s,]+', dasharray)]
    if not all(0 <= length <= 1e7 for length in lengths):
        raise ValueError('Unsupported embedded SVG glyph dash array')
    if not any(lengths):
        node.set('stroke-dasharray', 'none')
        return
    offset = _qt_svg_length(style.get('stroke-dashoffset', '0'), convert_units=False) / scale
    if not math.isfinite(offset) or abs(offset) > 1e7:
        raise ValueError('Unsupported embedded SVG glyph dash offset')
    node.set('stroke-dasharray', ' '.join(map(str, lengths)))
    node.set('stroke-dashoffset', str(offset))


def _outline_svg_fonts(root, fonts, use_targets, definitions, parents, ids, refs, positions,
                       font_lookups, image_pixels):
    glyph_count = 0
    glyph_bytes = 0
    occurrences = 0
    text_styles = {}
    original_targets = dict(use_targets)
    original_hrefs = {node: node.get('href') for node in original_targets}
    inherited_keys = {'font-family', 'font-size', 'text-anchor',
                      'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-dashoffset'}
    paint_refs = {}
    for node, ref, kind in refs:
        if kind != 'use':
            paint_refs.setdefault(node, []).append((ref, kind))
    text_reachability = {}
    checking = set()
    variants = {}
    copies = None
    copy_serial = 0
    copied_bytes = 0
    copied_nodes = 0

    def inherit(node, style):
        result = {**style, **{key: node.get(key) for key in inherited_keys if key in node.attrib}}
        if 'font-family' in node.attrib:
            family = font_lookups[node]
            # Qt binds an embedded font when parsing the declaration.
            result['embedded-font'] = family if family in fonts and fonts[family][2] < positions[node] else None
        return result

    def reaches_text(node, depth):
        if depth > 64 or node in checking:
            raise ValueError('Cyclic/deep SVG references')
        if node not in text_reachability:
            checking.add(node)
            children = [child for child in node if child.tag not in ('defs', 'pattern', 'mask', 'marker', 'symbol')]
            if node in original_targets:
                children.append(original_targets[node])
            text_reachability[node] = node.tag == 'text' or any(
                reaches_text(child, depth + 1) for child in children)
            checking.remove(node)
        return text_reachability[node]

    def specialize(target, style, depth):
        nonlocal copies, copy_serial, copied_bytes, copied_nodes
        key = (target, tuple(sorted(style.items())))
        if key in variants:
            return variants[key]
        subtree = list(target.iter())
        copied_bytes += len(ET.tostring(target, encoding='utf-8'))
        copied_nodes += len(subtree)
        if copied_bytes > MAX_EXPANDED_BYTES or copied_nodes > MAX_EXPANDED_ELEMENTS:
            raise ValueError('Embedded SVG text variant expansion limit')
        duplicate = deepcopy(target)
        duplicate.tail = None
        for source, child in zip(subtree, duplicate.iter()):
            child.attrib.pop('id', None)
            refs.extend((child, ref, kind) for ref, kind in paint_refs.get(source, ()))
            if source in image_pixels:
                image_pixels[child] = image_pixels[source]
            if source in original_targets:
                child.set('href', original_hrefs[source])
                use_targets[child] = original_targets[source]
        while True:
            copy_serial += 1
            new_id = f'grafetto-font-{copy_serial}'
            if new_id not in ids:
                break
        duplicate.set('id', new_id)
        if copies is None:
            copies = ET.SubElement(root, 'defs')
        copies.append(duplicate)
        ids[new_id] = duplicate
        variants[key] = duplicate
        visit(target, duplicate, style, depth, referenced=True)
        return duplicate

    def visit(source, output, inherited, depth=0, referenced=False):
        nonlocal occurrences
        if source.tag == 'defs' or (source.tag in ('pattern', 'mask', 'marker', 'symbol') and not referenced):
            return
        occurrences += 1
        if depth > 64 or occurrences > MAX_EXPANDED_ELEMENTS:
            raise ValueError('Embedded SVG text reference expansion limit')
        style = inherit(source, inherited)
        if source.tag == 'text' and style.get('embedded-font') is not None:
            text_styles[output] = style
        for source_child, output_child in zip(list(source), list(output)):
            visit(source_child, output_child, style, depth + 1)
        if source in original_targets:
            target = original_targets[source]
            if reaches_text(target, depth + 1):
                duplicate = specialize(target, style, depth + 1)
                output.set('href', '#' + duplicate.get('id'))
                use_targets[output] = duplicate

    visit(root, root, {})
    for definition in definitions:
        # Qt paints patterns and masks with their definition ancestors' styles.
        ancestors = []
        ancestor = parents.get(definition)
        while ancestor is not None:
            ancestors.append(ancestor)
            ancestor = parents.get(ancestor)
        inherited = {}
        for ancestor in reversed(ancestors):
            inherited = inherit(ancestor, inherited)
        visit(definition, definition, inherited, depth=len(ancestors), referenced=True)
    for node, style in text_styles.items():
        if style is None:
            continue
        units, glyphs, _ = fonts[style['embedded-font']]
        stroke = style.get('stroke', 'none').strip()
        if 'font-size' not in style:
            raise ValueError('Embedded SVG font requires a font size')
        scale = float(style['font-size']) / units
        if stroke != 'none':
            _scale_glyph_stroke(node, style, scale)
        x = _qt_svg_length(node.attrib.pop('x', '0'))
        y = _qt_svg_length(node.attrib.pop('y', '0'))
        chars = _utf16_units(' '.join(''.join(node.itertext()).split()))
        run = [glyphs[key] if key in glyphs else glyphs[0] for key in chars if key in glyphs or 0 in glyphs]
        width = sum(int(advance) for _, advance in run)
        anchor = style.get('text-anchor')
        position = 0
        if anchor == 'middle':
            position = -math.trunc(width / 2)
        elif anchor == 'end':
            position = -width
        transform = node.get('transform', '')
        node.set('transform', f'{transform} translate({x} {y}) scale({scale} {-scale})'.strip())
        node.tag = 'g'
        node.text = None
        for child in list(node):
            node.remove(child)
        for key in TEXT_ATTRS:
            node.attrib.pop(key, None)
        # QSvgFont paints each glyph with the inherited brush under its own
        # translation. A path per glyph keeps the same gradient coordinate space.
        for path, advance in run:
            if path:
                glyph_count += 1
                glyph_bytes += len(path)
                if glyph_count > MAX_EXPANDED_ELEMENTS or glyph_bytes > MAX_EXPANDED_BYTES:
                    raise ValueError('Embedded SVG glyph expansion limit')
                ET.SubElement(node, 'path', d=path, transform=f'translate({position} 0)', attrib={'fill-rule': 'nonzero'})
            position += advance


def _krita_marker_attribute(key, value):
    if key == 'markerUnits' and value in ('strokeWidth', 'userSpaceOnUse'):
        return value
    if key == 'overflow' and value in ('auto', 'visible', 'hidden', 'scroll'):
        return value
    if key == 'orient':
        if value in ('auto', 'auto-start-reverse'):
            return value
        angle = re.fullmatch(f'({NUMBER.pattern})(turn|rad|grad)?', value)
        if angle:
            scale = {None: 1, 'turn': 360, 'rad': 180 / math.pi, 'grad': 1}[angle[2]]
            degrees = float(angle[1]) * scale
            if math.isfinite(degrees) and abs(degrees) <= 1e7:
                return str(degrees)
    if key in ('markerWidth', 'markerHeight', 'refX', 'refY'):
        length = _qt_svg_length(value)
        if math.isfinite(length) and abs(length) <= 4096:
            return str(length)
    raise ValueError('Unsupported Krita SVG marker attribute')


def _marker_repetitions(node):
    if node.tag in ('polygon', 'polyline'):
        return len(NUMBER.findall(node.get('points', ''))) // 2 + 1
    if node.tag == 'path':
        # Relative to the number of encoded parameters, this also covers arcs
        # converted to cubic segments and close-path commands.
        data = node.get('d', '')
        return 2 * len(NUMBER.findall(data)) + data.lower().count('z') + 1
    return 2


def _filter_attribute(key, value):
    if key in FILTER_ENUMS and value not in FILTER_ENUMS[key]:
        raise ValueError('Unsupported Krita SVG filter mode')
    if key in {'in', 'in2', 'result'} and not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_.:-]{0,63}', value):
        raise ValueError('Invalid SVG filter buffer name')
    if key in FILTER_NUMBERS | FILTER_BOUNDS:
        parts = re.split(r'[ ,]+', value)
        limit = {'values': 20, 'stdDeviation': 2}.get(key, 1)
        if len(parts) > limit:
            raise ValueError('Invalid SVG filter parameters')
        for part in parts:
            number = part.removesuffix('%') if key in FILTER_BOUNDS else part
            if (not NUMBER.fullmatch(number) or not math.isfinite(float(number))
                    or abs(float(number)) > (128 if key == 'stdDeviation' else 4096)):
                raise ValueError('SVG filter parameter exceeds limit')
    return value


def sanitize_svg(data,policy):
    if not isinstance(data,bytes)or not data or len(data)>MAX_INPUT:raise ValueError('SVG input exceeds limit')
    # Expat entities/DOCTYPE are disallowed before parsing, including UTF16/32.
    if b'\x00'in data:raise ValueError('SVG declarations/entities forbidden')
    if data.startswith(b'\xef\xbb\xbf'):data=data[3:]
    # Strip only well-formed comments; double hyphens inside are malformed XML.
    def strip_comment(match):
        if b'--'in match.group(1):raise ValueError('Malformed SVG comment')
        return b''
    data=re.sub(br'<!--(.*?)-->',strip_comment,data,flags=re.S)
    data=re.sub(br'^\s*<\?xml\s+[^?]*\?>',b'',data,count=1)
    if re.search(br'<!|<\?',data,re.I):raise ValueError('SVG declarations/entities forbidden')
    try:root=ET.fromstring(data)
    except ET.ParseError as e:raise ValueError('Malformed captured SVG')from e
    if root.tag not in ('svg','{'+SVG+'}svg'):raise ValueError('Captured resource is not SVG')
    nodes=list(root.iter())
    if len(nodes)>MAX_ELEMENTS:raise ValueError('SVG element limit')
    # Editor metadata cannot contribute rendered content or resource references.
    # Bound all parsed nodes first, even subtrees removed below.
    for parent in nodes:
        for child in list(parent):
            if child.tag in {'title','desc','metadata','{'+SVG+'}title','{'+SVG+'}desc','{'+SVG+'}metadata'}:
                parent.remove(child)
            elif parent is root and child.tag == '{http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd}namedview':
                # Editor-only elements such as sodipodi:namedview are view state,
                # not renderable content and never a local reference target.
                parent.remove(child)
    disabled_filters = set()
    if policy == 'krita-mask-v1':
        for parent in list(root.iter()):
            for child in list(parent):
                if _svg_tag(child) == 'filter' and (
                    not len(child) or any(_svg_tag(item) in IGNORED_FILTER_PRIMITIVES for item in child)
                ):
                    # Qt rejects the whole filter when a direct primitive is unsupported.
                    disabled_filters.add(child.get('id') or child.get('{http://www.w3.org/XML/1998/namespace}id'))
                    parent.remove(child)
    positions = {node: i for i, node in enumerate(root.iter())} if policy == 'krita-mask-v1' else {}
    fonts = _take_svg_fonts(root, positions) if positions else {}
    nodes=list(root.iter())
    ids={};refs=[];text_chars=0
    parents={child:parent for parent in nodes for child in parent}
    rules = []
    selector_nodes = {}
    last_sibling = {}
    selector_visits = [0]
    font_lookups = {}
    depths = {}
    image_pixels = {}
    normalized_image_size = 0
    remaining_image_pixels = MAX_PIXELS
    for node in nodes:
        tag=node.tag
        if tag.startswith('{'+SVG+'}'):tag=tag[len(SVG)+2:]
        parent=parents.get(node)
        parent_is_text=parent is not None and parent.tag in TEXT_TAGS
        if tag == 'style' and parent is not None and not parent_is_text:
            if (node.tail or '').strip():
                raise ValueError('SVG text outside text elements')
            _read_style_rules(node, rules, policy)
            parent.remove(node)
            continue
        if tag not in TAGS and not (policy == 'krita-mask-v1' and tag in ('pattern', 'mask', 'marker', *FILTER_ATTRS)):
            raise ValueError('Unsupported SVG element: '+tag)
        if tag in FILTER_ATTRS:
            if tag == 'filter':
                if parent is None or parent.tag not in ('defs', 'g', 'svg') or len(node) > 16:
                    raise ValueError('Unsupported SVG filter placement or size')
            else:
                required_parent = 'feMerge' if tag == 'feMergeNode' else 'filter'
                if parent is None or parent.tag != required_parent or (len(node) and tag != 'feMerge'):
                    raise ValueError('Unsupported SVG filter structure')
                if tag == 'feMerge' and len(node) > 16:
                    raise ValueError('SVG filter merge limit')
        node.tag=tag
        if (tag=='tspan' and not parent_is_text) or (parent_is_text and tag!='tspan'):
            raise ValueError('Unsupported SVG text structure')
        if (tag not in TEXT_TAGS and (node.text or '').strip()) or (not parent_is_text and (node.tail or '').strip()):
            raise ValueError('SVG text outside text elements')
        text_chars+=(len(node.text or '') if tag in TEXT_TAGS else 0)+(len(node.tail or '') if parent_is_text else 0)
        if text_chars>MAX_TEXT_CHARS:raise ValueError('SVG text limit')
        if tag=='use' and len(node):raise ValueError('Unsupported SVG use children')
        if policy == 'krita-mask-v1' and tag == 'use' and parent.tag == 'symbol':
            raise ValueError('Unsupported Krita SVG use inside symbol')
        if len(node.attrib)>64:raise ValueError('SVG attribute limit')
        raw=dict(node.attrib);node.attrib.clear()
        # QSvgHandler::someId prefers the unqualified id when present.
        xml_id = raw.pop('{http://www.w3.org/XML/1998/namespace}id', None)
        if not raw.get('id') and xml_id is not None:
            raw['id'] = xml_id
        if XLINK_HREF in raw:
            xlink_href = raw.pop(XLINK_HREF)
            if policy == 'krita-mask-v1' and tag in ('use', 'image'):
                # Qt uses xlink:href first and falls back only when it is empty.
                if xlink_href or 'href' not in raw:
                    raw['href'] = xlink_href
            elif 'href' in raw:
                raise ValueError('Duplicate SVG href')
            else:
                raw['href'] = xlink_href
        if tag in ('use', 'image') and 'href' not in raw:
            raise ValueError('Missing SVG ' + tag + ' href')
        if tag == 'image':
            if len(node):
                raise ValueError('Unsupported SVG image children')
            for attr in ('width', 'height'):
                dimension = raw.get(attr, '')
                if policy == 'krita-mask-v1':
                    dimension = str(_qt_svg_length(dimension))
                raw[attr] = str(_length(dimension))
            if policy == 'krita-mask-v1':
                # Qt parses the image origin with toDouble, without unit conversion.
                for attr in ('x', 'y'):
                    if attr in raw:
                        origin = _qt_svg_length(raw[attr], convert_units=False)
                        if not math.isfinite(origin) or abs(origin) > 1e7:
                            raise ValueError('SVG coordinate exceeds limit')
                        raw[attr] = str(origin)
                raw['preserveAspectRatio'] = 'none'
        depths[node] = depths.get(parent, -1) + 1
        if depths[node] > 64:
            raise ValueError('Cyclic/deep SVG references')
        class_text = raw.pop('class', '')
        classes = set(class_text.split(' ')) if class_text else set()
        style = raw.pop('style', '')
        # Qt SVG resolves styles in document order, between attributes and inline style.
        # Gradient stops are represented by detached dummy nodes in Qt SVG.
        # The gradient definitions themselves are style properties, not CSS nodes.
        if tag not in GRADIENT_TAGS:
            css_parent = None if tag == 'stop' else selector_nodes.get(parent)
            css_tag = 'unknown' if tag == 'stop' else tag.lower()
            # Qt SVG exposes siblings only below structure nodes. Styles,
            # gradient properties and stops never enter the sibling list.
            has_siblings = tag not in ('stop', 'clipPath') and parent is not None and parent.tag in {'svg', 'g', 'defs', 'symbol', 'mask', 'marker'}
            previous = last_sibling.get(parent) if has_siblings else None
            context = (css_tag, raw.get('id'), classes, css_parent, previous, class_text)
            selector_nodes[node] = context
            if has_siblings:
                last_sibling[parent] = context
            raw.update(_stylesheet_attributes(rules, context, selector_visits))
        raw.update(_style_declarations(style, policy))
        if policy == 'krita-mask-v1':
            # Qt composes QImage channels directly in sRGB.
            raw.pop('color-interpolation-filters', None)
            if tag == 'filter':
                node.set('color-interpolation-filters', 'sRGB')
            if 'filter' in raw:
                filter_ref = REF.fullmatch(raw['filter'].strip())
                if filter_ref and filter_ref.group(1) in disabled_filters:
                    raw.pop('filter')
            if tag not in MARKER_SHAPES:
                raw = {key: value for key, value in raw.items() if key not in MARKER_PROPERTIES}
            elif tag in ('polygon', 'polyline') and raw.get('marker-mid', 'none') != 'none':
                # QSvgMarker checks marker-mid but uses the start marker ID.
                raw['marker-mid'] = raw.get('marker-start', 'none')
        for key,value in raw.items():
            if key.startswith('{')and key.partition('}')[0][1:]in EDITOR_NAMESPACES:continue
            if policy == 'krita-mask-v1' and tag in SHAPES and key in TEXT_ATTRS:
                continue  # A leaf shape cannot use or pass on text styles.
            if key in TEXT_ATTRS and tag in FONT_STYLE_TAGS:
                original_value = value
                value = value.strip()
                if value == 'inherit':
                    continue  # Both native SVG and the sanitized tree use the parent declaration.
                if key == 'font-family':
                    # QSvgHandler looks up the SVG font before trimming its presentation value.
                    if fonts:
                        font_lookups[node] = original_value
                    if len(value) >= 2 and value[0] in ('"', "'") and value[-1] == value[0]:
                        value = value[1:-1]
                    if not FONT_NAME.fullmatch(value):
                        raise ValueError('Unsupported SVG font family')
                if key == 'font-size':
                    if value == 'none':
                        continue
                    value = _font_size(value)
                if key == 'font-weight':
                    value = _font_weight(value, policy)
                if key == 'font-variant' and value not in ('normal', 'small-caps'):
                    raise ValueError('Unsupported SVG font variant')
                if key=='font-style' and value not in ('normal','italic','oblique'):raise ValueError('Unsupported SVG font style')
                if key=='text-anchor' and value not in ('start','middle','end'):raise ValueError('Unsupported SVG text anchor')
            elif policy == 'krita-mask-v1' and (key in ('mask', 'filter') or key in MARKER_PROPERTIES):
                if value.strip() != 'none' and not REF.fullmatch(value.strip()):
                    raise ValueError('External SVG reference forbidden')
            elif tag in FILTER_ATTRS and key in (
                FILTER_ATTRS[tag] | FILTER_BOUNDS | ({'in', 'result'} if tag != 'filter' else set())
            ):
                value = _filter_attribute(key, value.strip())
            elif tag == 'marker' and key in MARKER_ATTRS:
                value = _krita_marker_attribute(key, value.strip())
            elif tag == 'mask' and key in MASK_ATTRS:
                if value not in ('userSpaceOnUse', 'objectBoundingBox'):
                    raise ValueError('Unsupported SVG mask units')
            elif key == 'version' and node is root:
                # The SVG version declaration is inert metadata on the root
                # element. Stock Krita tips carry it, so it is accepted there
                # only, and only as a bare version number.
                if not SVG_VERSION.fullmatch(value.strip()):
                    raise ValueError('Unsupported SVG version')
            elif key not in ATTRS and not (tag == 'pattern' and key in PATTERN_ATTRS):
                raise ValueError('Unsupported SVG attribute')
            if len(value)>512*1024:raise ValueError('Unsupported SVG attribute')
            if any(ch in value for ch in ('\\','\x00'))or any(ord(ch)<32 and ch not in '\t\r\n'for ch in value):raise ValueError('Unsafe SVG attribute')
            if key=='id':
                if not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_.:-]*',value)or value in ids or value in disabled_filters:raise ValueError('Invalid SVG id')
                ids[value]=node
            if key == 'href' and tag == 'image':
                normalized, pixels = _embedded_raster(value, remaining_image_pixels, policy)
                remaining_image_pixels -= pixels
                image_pixels[node] = pixels
                normalized_image_size += len(normalized)
                if normalized_image_size > MAX_INPUT:
                    raise ValueError('Embedded SVG image size limit')
                node.set(key, normalized)
                continue
            if key=='href':
                if (tag not in GRADIENT_TAGS and tag!='use') or not re.fullmatch(r'#[A-Za-z_][A-Za-z0-9_.:-]*',value):
                    raise ValueError('External SVG href forbidden')
                refs.append((node,value[1:],'use' if tag=='use' else 'gradient'))
            elif re.search(r'url\s*\(',value,re.I):
                match=REF.fullmatch(value.strip())
                if not match or key not in ('fill', 'stroke', *LOCAL_EFFECTS):raise ValueError('External SVG reference forbidden')
                refs.append((node,match.group(1),LOCAL_EFFECTS.get(key, 'paint')))
            if re.search(r'(?:https?:|file:|data:|@import|var\(|expression\(|calc\(|!important)',value,re.I):raise ValueError('Unsafe SVG value')
            # Reject nonfinite/huge numeric coordinates before native parser.
            if (key in NUMERIC_ATTRS or key == 'patternTransform') and any(not math.isfinite(float(n))or abs(float(n))>1e7 for n in NUMBER.findall(value)):raise ValueError('SVG coordinate exceeds limit')
            node.set(key,value)
    graph={node:list(node) for node in root.iter()}
    reference_counts = {}
    symbol_sizes = {}
    use_targets = {}
    if policy == 'krita-mask-v1':
        symbol_sizes = {node: _krita_symbol_size(node) for node in graph if node.tag == 'symbol'}
    for node,ref,kind in refs:
        target=ids.get(ref)
        if target is None or target.tag not in REFERENCE_TARGETS[kind]:raise ValueError('Invalid SVG local reference')
        if kind == 'use':
            use_targets[node] = target
        if kind == 'use' and target in symbol_sizes:
            # Qt uses the symbol viewport regardless of the use dimensions.
            width, height, origin = symbol_sizes[target]
            node.set('width', width)
            node.set('height', height)
            if any(origin):
                for axis, offset in zip(('x', 'y'), origin):
                    coordinate = _qt_svg_length(node.get(axis, '0')) - offset
                    if not math.isfinite(coordinate) or abs(coordinate) > 1e7:
                        raise ValueError('SVG coordinate exceeds limit')
                    node.set(axis, str(coordinate))
        graph[node].append(target)
        if kind == 'marker':
            reference_counts[node, target] = _marker_repetitions(node)
    if fonts:
        definitions = dict.fromkeys(ids[ref] for _, ref, kind in refs
                                    if kind == 'mask' or (kind == 'paint' and ids[ref].tag == 'pattern'))
        _outline_svg_fonts(root, fonts, use_targets, definitions, parents, ids, refs, positions,
                           font_lookups, image_pixels)
        graph = {node: list(node) + ([use_targets[node]] if node in use_targets else [])
                 for node in root.iter()}
        if any(target not in graph for node, target in use_targets.items() if node in graph):
            raise ValueError('SVG use references removed embedded text content')
        for node, ref, kind in refs:
            if kind != 'use' and node in graph:
                target = ids[ref]
                graph[node].append(target)
                if kind == 'marker':
                    reference_counts[node, target] = _marker_repetitions(node)
    # A short tree can reference the same subtree many times. Count its cost
    # at every reference while memoizing each subtree's own expansion.
    visiting=set();costs={}
    def render_cost(node,depth):
        if depth>64 or node in visiting:raise ValueError('Cyclic/deep SVG references')
        if node in costs:return costs[node]
        visiting.add(node)
        height=0
        count=1
        pixels=image_pixels.get(node,0)
        # Each primitive can retain a full-size intermediate. Count definitions
        # and repeated references against a separate render budget.
        filters = int(node.tag in FILTER_ATTRS and node.tag != 'filter')
        size=sum(len(value.encode('utf-8')) for value in node.attrib.values())
        size+=len((node.text or '').encode('utf-8'))+len((node.tail or '').encode('utf-8'))
        for child in graph[node]:
            child_height,child_count,child_size,child_pixels,child_filters=render_cost(child,depth+1)
            height=max(height,1+child_height)
            repetitions=reference_counts.get((node,child),1)
            count+=child_count*repetitions
            size+=child_size*repetitions
            pixels+=child_pixels*repetitions
            filters+=child_filters*repetitions
            if filters > 64:raise ValueError('SVG filter expansion limit')
            if pixels>MAX_PIXELS:raise ValueError('SVG image expansion limit')
            if count>MAX_EXPANDED_ELEMENTS or size>MAX_EXPANDED_BYTES:raise ValueError('SVG reference expansion limit')
        visiting.remove(node)
        if height>64:raise ValueError('Cyclic/deep SVG references')
        costs[node]=(height,count,size,pixels,filters)
        return costs[node]
    render_cost(root,0)
    if policy == 'krita-mask-v1' and any('font-weight' in node.attrib for node in graph):
        _resolve_relative_weights(root, use_targets)
    view=root.get('viewBox')
    if view:
        v = _view_box(view)
    else:
        v=[0,0,_length(root.get('width','')),_length(root.get('height',''))];root.set('viewBox',' '.join(map(str,v)))
    # Explicit dimensions with unresolved CSS units are never silently ignored.
    for attr in ('width','height'):
        if root.get(attr)is not None:_length(root.get(attr))
    if policy=='krita-mask-v1':
        for node in graph:
            # QSvgHandler recognizes masks, but has no clip-path property.
            node.attrib.pop('clip-path', None)
            if node.tag == 'pattern':
                _krita_pattern_geometry(node, v)
            elif node.tag == 'marker':
                dimensions = ('markerWidth', 'markerHeight')
                w, h = (float(node.get(key, '0')) for key in dimensions)
                if not node.get('viewBox'):
                    node.set('viewBox', f'0 0 {w} {h}' if w > 0 and h > 0 else root.get('viewBox'))
                marker_box = _view_box(node.get('viewBox'))
                for key, extent in zip(dimensions, marker_box[2:]):
                    # Qt retains scale 1 on an axis without a viewport extent.
                    if float(node.get(key, '0')) <= 0:
                        node.set(key, str(extent))
        box_width = _qt_viewbox_extent(v[0], v[2])
        box_height = _qt_viewbox_extent(v[1], v[3])
        if min(box_width, box_height) <= 0:
            raise ValueError('Empty Krita SVG viewBox')
        width = 1000
        height = width * box_height // box_width
    elif policy=='captured-image-v1':
        width=max(1,round(_length(root.get('width',str(v[2])))));height=max(1,round(_length(root.get('height',str(v[3])))))
    else:raise ValueError('Unknown SVG application policy')
    if min(width,height)<1 or max(width,height)>4096 or width*height>MAX_PIXELS:raise ValueError('SVG raster exceeds limit')
    root.set('xmlns',SVG);root.set('width',str(width));root.set('height',str(height))
    return ET.tostring(root,encoding='utf-8'),(width,height)

def captured_svg(data,policy):
    sanitized,size=sanitize_svg(data,policy)
    try:
        run=subprocess.run(['node','--jitless','--v8-pool-size=1','--max-old-space-size=96',str(Path(__file__).with_name('rasterize_captured_svg.mjs')),policy],input=sanitized,capture_output=True,timeout=20,check=False)
    except (subprocess.TimeoutExpired,OSError)as e:
        raise ValueError('Captured SVG decoder unavailable or timed out')from e
    if run.returncode or len(run.stdout)>20*1024*1024:raise ValueError('Captured SVG rasterization failed')
    image=Image.open(io.BytesIO(run.stdout));image.load()
    if image.size!=size or image.mode!='RGBA':raise ValueError('Invalid captured SVG raster output')
    return image
