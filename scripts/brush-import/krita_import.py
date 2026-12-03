from native_timing195 import clock_enabled, TIMING195
from sketch_spray194 import COMPONENT194
from color_smudge193 import COMPONENT193
from texture_combinations191 import COMPONENT191
from independent_mask190 import COMPONENT190,MASK_RADIAL190,CLONE_RADIAL200
from legacy_color_smudge_dodge_burn176 import legacy_color_smudge_dodge_burn176_scope
from legacy_color_smudge_arithmetic175 import legacy_color_smudge_arithmetic175_scope
from legacy_color_smudge_minmax172 import legacy_color_smudge_minmax172_scope
"""Bounded Krita resource reader; independent implementation of documented data.

KPP thumbnails are never used as brush tips. Missing resources and unsupported
paint operations fail explicitly rather than changing the meaning of a preset.
"""
from child_clock132 import independent_child_clock132_pair,has_time_control132
from pixel_original_dual151 import pixel_original_dual151_scope
from legacy_color_smudge_overlay154 import legacy_color_smudge_overlay154_scope
from pixel_original_hsv150 import pixel_original_hsv150_scope
from pixel_gradient_wash138 import pixel_gradient_wash138_scope
from smudge_texture_erase131 import smudge_texture_erase131_scope
from legacy_smudge_timing import legacy_smudge_timing_scope,legacy_smudge_timing_core
from variable_gih import validate_variable_gih_descriptor,is_sensor_original_rgba119,is_sensor_original_rgba121,is_equal_lightness_gih123,is_equal_gradient_gih125,is_unequal_gradient_gih126,is_unequal_lightness_gih124
from gih_dimensions import uses_mode as gih_uses_mode,validate_dimensions
import base64
from contextvars import ContextVar
import hashlib
import io
import math
import re
from pathlib import PurePosixPath
import struct
import xml.etree.ElementTree as ET
import zipfile
from PIL import Image, ImageChops, PngImagePlugin
from brush_contract import MAX_PIXELS, clamp, compatibility, descriptor, finalize_identity
from brush_numeric import numeric, qt_text_int, sensor_curve_mode
from legacy_radius872 import auto_generator_diameter, dom_double, legacy_radius_generator
from sensor_curves import sensor_nodes, effective_curves, sensor_flag, ordered_sensor_controls
from curve_transfer import native_sensor_transfer,native_transfer,scaled_curve
from sequential_xy import compatible as sequential_xy_compatible
from sequential_xy import opacity_flow_compatible
from stroke_input import drawing_angle_fan, drawing_angle_flag, drawing_angle_offset
from stroke_input import source_policy as stroke_input_policy,independent_drawing_angle_pair,validate_independent_pair_assets
from krita_texture import native_pattern_size, pattern_has_alpha, preprocess_texture, resample_pattern
from texture_qt872 import qt_from_base64
from krita_lightness import compile_lightness_planes
from krita_resource_profile import read_profile

MAX_XML = 96 * 1024 * 1024

# Selection names that KisPipeBrushParasite's parser recognizes. Every other
# sel value falls into its else branch and becomes Constant.
KRITA_GIH_SELECTIONS = ('incremental', 'angular', 'random', 'pressure', 'xtilt', 'ytilt', 'velocity')


def preset_preview(image):
    """Author's artwork only; strip preset XML and resources from display PNG."""
    preview = image.convert('RGBA')
    preview.thumbnail((64, 64), Image.Resampling.LANCZOS)
    clean = Image.new('RGBA', preview.size)
    clean.paste(preview)
    output = io.BytesIO()
    clean.quantize(colors=128, method=Image.Quantize.FASTOCTREE).save(output, format='PNG', optimize=True)
    encoded = base64.b64encode(output.getvalue()).decode('ascii')
    if len(encoded) > 90000:
        raise ValueError('Krita preview exceeds display limit')
    return 'data:image/png;base64,' + encoded


# KisCurveOptionData and its sensor pack read these settings with getBool.
# Keep the vocabulary explicit: Pressure-prefixed plugin data can have other types.
_CURVE_OPTIONS = (
    'Size','Opacity','Flow','Rotation','Ratio','Mirror','Scatter','Spacing','Rate',
    'Sharpness','Softness','LightnessStrength','PaintThickness','Texture/Strength/',
    'Texture/Strength','Strength','ColorRate','SmudgeRate','SmudgeRadius',
    'Gradient','Mix','Darken','h','s','v','Density','Offset scale','Line width',
    'Curves opacity','Angle','Crosshatching','Thickness','Separation',
)
_CURVE_FLAGS = {key for option in _CURVE_OPTIONS for key in
                ('Pressure'+option,option+'UseCurve',option+'UseSameCurve','Custom'+option)}
_CURVE_TEXT = {key for option in _CURVE_OPTIONS for key in
               (option+'Sensor',option+'commonCurve','Curve'+option)}
_COMMON_FLAGS = _CURVE_FLAGS | {
    'MaskingBrush/Enabled','MaskingBrush/UseMasterSize','Texture/Pattern/Enabled',
    'Spacing/Isotropic','Scattering/AxisX','Scattering/AxisY',
    'HorizontalMirrorEnabled','VerticalMirrorEnabled',
}
_PAINTOP_FLAGS = {
    'hairybrush': {'HairyBristle/antialias','HairyBristle/isConnected'},
    'hatchingbrush': {'Hatching/bool_antialias'},
    'experimentbrush': {'Experiment/windingFill'},
    'filter': {'Filter/smudgeMode'}, 'mypaintbrush': {'EraserMode'},
    'gridbrush': {'Grid/pressureDivision'}, 'roundmarker': {'useAutoSpacing'},
    'duplicate': {'Duplicateop/MoveSourcePoint'}, 'dynabrush': {'Dyna/useTwoCirles','Dyna/enableLine','Dyna/useFixedAngle'},
}


def xml(data):
    if len(data) > MAX_XML or re.search(r'<!ENTITY',data,re.IGNORECASE):
        raise ValueError('Krita XML exceeds limit or declares entities')
    # KisPaintOpPreset::loadFromDevice repairs these legacy serializations
    # before passing the preset to QDomDocument.
    data = data.replace('<curve><![CDATA[', '<curve>').replace(']]></curve>', '</curve>')
    pattern_md5 = re.search(r'<param (?:type="string" )?name="Texture/Pattern/PatternMD5"(?: type="string")?><!\[CDATA\[(.+?)\]\]></param>', data)
    if pattern_md5 and re.search(r'[^a-zA-Z0-9+/=]', pattern_md5[1]):
        data = data.replace(pattern_md5[0], '')
    root = ET.fromstring(data)
    count = 0
    def visit(node, depth=0):
        nonlocal count
        count += 1
        if depth > 32 or count > 10000:
            raise ValueError('Krita XML nesting/count limit')
        for child in node:
            visit(child, depth+1)
    visit(root)
    if root.tag=='Preset':
        # KisPropertiesConfiguration::fromXML assigns direct param siblings in
        # document order. Resolve each brush slot separately before any wrapper
        # inspects its type or tries to load an overwritten resource.
        slots={'brush_definition','MaskingBrush/Preset/brush_definition'}
        if root.get('paintopid') in ('sketchbrush','spraybrush'):
            slots.update(p.get('name') for p in root.findall('param')
                         if (p.get('name') or '').startswith('MaskingBrush/'))
            slots.update(('PaintOpAction','PaintOpSettings/isAirbrushing'))
        engine=root.get('paintopid')
        boolean_keys=_COMMON_FLAGS | _PAINTOP_FLAGS.get(engine,set())
        child_prefix='MaskingBrush/Preset/'
        boolean_keys=boolean_keys | {child_prefix+key for key in _COMMON_FLAGS}
        curve_text=_CURVE_TEXT | {child_prefix+key for key in _CURVE_TEXT}
        if engine=='filter':
            curve_text=curve_text | {'Filter/id'}
        slots.update(boolean_keys | curve_text)
        if engine=='dynabrush':
            slots.update(p.get('name') for p in root.findall('param') if (p.get('name') or '').startswith('Dyna/'))
        if engine in ('paintbrush','dynabrush'):slots.add('PaintOpAction')
        definitions={p.get('name'):p for p in root.findall('param') if p.get('name') in slots}
        root[:]=[p for p in root if p.tag!='param' or p.get('name') not in slots or definitions[p.get('name')] is p]
        # Convert once before any engine wrapper reserializes a QString as a
        # QByteArray or inspects a checked flag. Missing settings keep each
        # consumer's own default. Native comparisons do not trim whitespace.
        for key,node in definitions.items():
            if key in boolean_keys:
                node.text='false' if _qt_guard_text(node).lower() in ('','0','false') else 'true'
                node.attrib.pop('type',None)
            elif key in curve_text and node.get('type')=='bytearray':
                # getString() reads the UTF-8 C-string. Wrappers may now write
                # this decoded sensor XML or transfer curve directly as text.
                payload=_qt_guard_text(node).encode('latin-1')
                node.text=payload.partition(b'\0')[0].decode('utf-8',errors='replace')
                node.attrib.pop('type')
        if engine=='paintbrush' and 'PaintOpAction' in definitions:
            from brush_numeric import qt_paintop_action
            action=definitions['PaintOpAction']
            action.text=qt_paintop_action(_qt_guard_text(action),bytearray=action.get('type')=='bytearray')
            action.attrib.pop('type',None)
        mask=definitions.get('MaskingBrush/Enabled')
        scope=_SOURCE_SCOPE.get()
        if (engine=='paintbrush' and mask is not None and mask.text=='true'
                and (scope is None or scope[0]=='paintbrush' and scope[1]!='2')
                and ('PaintOpAction' not in definitions or definitions['PaintOpAction'].text=='1')):
            # Krita creates the masking renderer only for indirect (Wash) painting;
            # a Build-up Pixel stroke never paints the child.
            mask.text='false'
        # Text is a QString even when saved as QByteArray. Decode the effective
        # slot once so that private texture, timing and mask adapters see the
        # same Unicode string as the public reader.
        for key in ('brush_definition','MaskingBrush/Preset/brush_definition'):
            node=definitions.get(key)
            if node is None or node.get('type')!='bytearray':continue
            try:
                payload=base64.b64decode(''.join((node.text or '').split()),validate=True)
            except ValueError:
                continue
            if b'kis_text_brush' in payload:
                value=payload.partition(b'\0')[0].decode('utf-8',errors='replace')
                if xml(value).get('type')=='kis_text_brush':
                    node.text=value
                    node.attrib.pop('type')
        if root.get('paintopid') in ('sketchbrush','spraybrush'):
            # Work on the effective QVariant only. Source bytes still own identity.
            nodes={p.get('name'):p for p in root.findall('param')}
            for key in ('MaskingBrush/Enabled','MaskingBrush/UseMasterSize','PaintOpSettings/isAirbrushing'):
                node=nodes.get(key)
                if node is not None:
                    node.text='false' if _qt_guard_text(node).lower() in ('','0','false') else 'true'
                    node.attrib.pop('type',None)
            if 'MaskingBrush/Enabled' in nodes:
                action=nodes.get('PaintOpAction')
                if action is not None:
                    from brush_numeric import qt_paintop_action
                    action.text=qt_paintop_action(_qt_guard_text(action),bytearray=action.get('type')=='bytearray')
                    action.attrib.pop('type',None)
                if nodes['MaskingBrush/Enabled'].text=='true' and (action is None or action.text=='2'):
                    legacy=nodes.get('AirbrushOption/isAirbrushing')
                    if legacy is not None:root.remove(legacy)
        # KoColorSpace::compositeOp() resolves an id RGBA8 never registered to
        # OVER for every paintop; adapters must not reject what Krita paints.
        from krita_composite_over import rgba8_over_fallback
        for node in root.findall('param'):
            if node.get('name')=='CompositeOp' and node.get('type')!='bytearray' and rgba8_over_fallback(node.text or ''):
                if root.get(_REQUESTED_COMPOSITE) is None:root.set(_REQUESTED_COMPOSITE,node.text or '')
                node.text='normal'
    return root


# Private marker on the effective root; source bytes still own identity.
_REQUESTED_COMPOSITE='grafettoRequestedComposite'


# Retain original engine through adapters that construct private Pixel presets.
_SOURCE_SCOPE = ContextVar('krita_canonical_source_scope', default=None)
_PRECISION_SOURCE = ContextVar('krita_precision_source', default=None)
_LEGACY_RESOURCE_POLICY = ContextVar('krita_legacy_resource_policy', default=False)
# Adapted paintops evaluate the common KisCurveOption sensors from the same
# KisPaintInformation as Pixel; their root private preset may keep them.
_ADAPTER_SENSORS = ContextVar('krita_adapter_sensors', default=False)
_DEFORM_ROTATION = ContextVar('krita_deform_rotation', default=False)
ADAPTER_SENSOR_ENGINES = ('duplicate','tangentnormal','hairybrush','deformbrush','hatchingbrush','curvebrush','filter','sketchbrush','spraybrush')

def _embedded_kpp_resources(root, version=None):
    if _LEGACY_RESOURCE_POLICY.get() or version == '2.2':
        return ()
    group = root.find('resources')
    return () if group is None else group.findall('resource')



def _canonical_not_checkable(params, option):
    scope=_SOURCE_SCOPE.get()
    if not scope or params.get('Pressure'+option,'false').lower() not in ('false','0'):
        return False
    # Missing UseCurve is true in Krita's sensor-pack reader.
    if params.get(option+'UseCurve','true').lower() not in ('true','1'):
        return False
    engine, action=scope
    if engine=='paintbrush': return option in ('Opacity','Flow')
    if option=='Opacity':
        return engine in ('sketchbrush','spraybrush','deformbrush','colorsmudge','duplicate','tangentnormal','curvebrush')
    return option=='Flow' and engine=='tangentnormal' and action in (None,'1','2')


def enabled(value):
    return str(value).lower() in ('true', '1')


def gaussian_circle(hfade, vfade, diameter, antialias=False, size=256):
    """Sample the normalized erf radial profile, independently of vendor code.

    Format/math reference: KDE Krita kis_gauss_circle_mask_generator.cpp and
    kis_antialiasing_fade_maker.h. This static cache cannot reproduce Krita's
    per-dab scale-dependent antialiasing or subpixel mask regeneration.
    """
    fade=clamp(1-(hfade+vfade)/2,1e-6,1-1e-6)
    center=2.5*(6761*fade-10000)/(math.sqrt(2)*6761*fade)
    factor=1/(2*math.erf(center))
    slope=math.sqrt(2)*12500/(6761*fade)
    def profile(r):
        return clamp(factor*(math.erf(r*slope+center)-math.erf(r*slope-center)))
    start=max(0,1-2/max(diameter,0.000001))
    edge=profile(start)
    pixels=bytearray(size*size)
    for y in range(size):
        for x in range(size):
            radius=math.hypot((x+.5)*2/size-1,(y+.5)*2/size-1)
            coverage=0 if radius>1 else profile(radius)
            if antialias and radius>start and radius<=1:
                coverage=edge*(1-radius)/(1-start)
            pixels[y*size+x]=int(clamp(coverage)*255)
    return Image.frombytes('L',(size,size),bytes(pixels))


def radial_curve_samples(curve, diameter, rectangle=False):
    """Source-authored resolution is immutable when physical dab axes change."""
    if type(diameter) not in (int,float) or not math.isfinite(diameter) or not 0<=diameter<=10000:
        raise ValueError('Invalid soft curve native diameter')
    resolution=math.floor(diameter*4+.5)
    # Native circle: floatTransfer(R+2), R+1 intervals. Native rectangle:
    # floatTransfer(R+1), R intervals; index R+1 is padding it never reads.
    intervals=max(1,resolution) if rectangle else resolution+1
    transfer=native_transfer(curve,intervals+1)
    # native_transfer's identity bypass belongs to sensors only; masks keep
    # plain sampling without sensor epsilon/sign.
    samples=([j/intervals for j in range(intervals+1)]
             if isinstance(transfer,list) else list(transfer['samples']))
    if resolution==0:
        # Both masks address only entry zero at native resolution zero.
        return 1,[samples[0]]*3
    if rectangle: samples.append(samples[-1])
    return resolution,samples


def radial_curve_lookup(curve, diameter, catalog, warnings, rectangle=False):
    resolution,samples=radial_curve_samples(curve,diameter,rectangle)
    payload=b''.join(struct.pack('>I',math.floor(value*0xffffffff+.5)) for value in samples)
    side=4
    while side*side<len(payload): side*=2
    raw=payload+bytes(side*side-len(payload))
    # An exact square already at the destination POT size: no image resize,
    # normalization or per-entry U8 quantization may touch these packed bytes.
    lookup=catalog.asset(Image.frombytes('L',(side,side),raw),warnings,grain=True)
    return {'kind':'radialCurve','lookup':lookup,'resolution':resolution,'encoding':'unorm32be','antialias':False}


def soft_circle(curve='0,0;1,1', diameter=60, size=256):
    """Independent radial-squared curve coverage (native SoftId circle).

    References: pinned kis_curve_circle_mask_generator.{h,cpp}: norme is r²,
    generator stores inverted opacity, scalar applicator inverts it back.
    Static source curve only; native resolution-dependent AA is not simulated.
    """
    if type(size) is not int or not 2<=size<=2048: raise ValueError('Soft curve raster size exceeds bounds')
    if diameter == 0:
        raise ValueError('A zero-diameter Soft mask requires procedural resizing')
    resolution,samples=radial_curve_samples(curve,diameter)
    def sample(t):
        position=t*resolution;lower=min(resolution,int(position));fraction=position-lower
        return samples[lower]*(1-fraction)+samples[lower+1]*fraction
    data=bytearray(size*size)
    for y in range(size):
        ny=(2*y+1-size)/size
        for x in range(size):
            nx=(2*x+1-size)/size;radius_squared=nx*nx+ny*ny
            if radius_squared<=1:
                coverage=sample(radius_squared)
                data[y*size+x]=255-int((1-coverage)*255)
    return Image.frombytes('L',(size,size),bytes(data))


def gbr(data, preserve_color=False):
    if len(data) < 20:
        raise ValueError('Truncated GBR header')
    header, version, w, h, channels = struct.unpack('>5I', data[:20])
    minimum = 20 if version == 1 else 28
    if version not in (1, 2) or header < minimum or header > len(data) or not 0 < w <= 10000 or not 0 < h <= 10000 or w*h > MAX_PIXELS or channels not in (1, 4):
        raise ValueError('Unsupported GBR header/dimensions')
    if version == 2 and data[20:24] != b'GIMP':
        raise ValueError('Invalid GBR magic')
    end = header+w*h*channels
    if end != len(data):
        raise ValueError('GBR payload size mismatch; animated pipes are not static brushes')
    image = Image.frombytes('L' if channels == 1 else 'RGBA', (w, h), data[header:end])
    # GBR grayscale bytes already encode positive opacity, not a black-on-white image.
    if channels == 4 and not preserve_color:
        image = image.getchannel('A')
    return image


def _gih_header_int(value):
    """Match the signed QStringView::toInt used for parasite fields."""
    if not re.fullmatch(r'[+-]?[0-9]+', value):
        return 0
    digits = value.lstrip('+-').lstrip('0')
    if len(digits) > 10:
        return 0
    number = int(digits or '0')
    if value.startswith('-'):
        number = -number
    return number if -2147483648 <= number <= 2147483647 else 0


def gih(data, preserve_color=False):
    """Decode bounded GBR frames and retain the GIH parasite's selection law.

    The first number limits reads. The independent ncells sets selector
    strides, and only the number of frames actually read sets the modulo.
    """
    if len(data)>MAX_XML*2:
        raise ValueError('GIH file exceeds limit')
    first=data.find(b'\n',0,65536)
    second=data.find(b'\n',first+1,65536) if first>=0 else -1
    if second<0:
        raise ValueError('Truncated GIH header')
    header=data[first+1:second].decode('ascii').split()
    try:
        count=int(header[0])
        dimensions = None
        all_constant = False
        if not 1 <= count <= 2147483647:
            raise ValueError('Unsupported GIH declared count')
        # KisPipeBrushParasite applies fields in order. A dim change affects
        # subsequent writes, while earlier rank and selector slots survive.
        dim = 0
        ranks = [0] * 4
        selectors = [None] * 4
        active_angular = False
        cells = 0
        cell_text = None
        for item in header[1:]:
            fields = [field for field in item.split(':') if field]
            if len(fields) != 2:
                continue
            key, value = fields
            if key == 'dim':
                value = _gih_header_int(value)
                dim = value if 1 <= value <= 4 else 1
            elif key == 'ncells':
                cell_text = value
                cells = max(1, _gih_header_int(value))
            elif key.startswith('rank'):
                axis = _gih_header_int(key[4:])
                if 0 <= axis <= dim and axis < len(ranks):
                    ranks[axis] = _gih_header_int(value)
            elif key.startswith('sel'):
                axis = _gih_header_int(key[3:])
                if 0 <= axis < dim:
                    selectors[axis] = value
                    active_angular |= value == 'angular'
        native_cells = None
        if dim > 1:
            dimensions = []
            for axis in range(dim):
                mode = selectors[axis]
                if mode not in KRITA_GIH_SELECTIONS:
                    mode = 'constant'
                rank = ranks[axis]
                # Native stride skips zero ranks. Except for Random, zero
                # ranks contribute zero. A unit Angular axis keeps the gate.
                if rank == 0 and mode != 'random':
                    rank = 1
                    if mode != 'angular':
                        mode = 'constant'
                if not 1 <= rank <= 2147483647:
                    raise ValueError('Unsupported GIH dimension rank')
                dimensions.append({'mode': mode, 'rank': rank})
            if active_angular and not any(axis['mode'] == 'angular' for axis in dimensions):
                gate_axis = next((axis for axis in dimensions
                                  if axis['mode'] == 'constant' and axis['rank'] == 1), None)
                if gate_axis is not None:
                    gate_axis['mode'] = 'angular'
                else:
                    # A trailing unit axis preserves the gate without
                    # affecting the strides and selectors of the file axes.
                    dimensions.append({'mode': 'angular', 'rank': 1})
            all_constant = all(axis['mode'] == 'constant' for axis in dimensions)
            if all_constant:
                dimensions = None
            else:
                product = math.prod(axis['rank'] for axis in dimensions)
                # Explicit native cells bound index arithmetic without allocating
                # by the logical product of the selector ranks.
                if product > 1024 or cells // dimensions[0]['rank'] != product // dimensions[0]['rank']:
                    native_cells = cells
        # With no dim, chooseNextBrush iterates zero axes.
        first_rank = ranks[0] if dim else 0
        declared_sel0 = selectors[0] if dim else None
        zero_stride = (dim == 1 and cell_text in (None, '0') and not active_angular
                       and 2 <= count <= 256 and 1 <= first_rank <= 256
                       and cells // first_rank == 0
                       and declared_sel0 in ('pressure', 'incremental'))
        rank = first_rank if dim <= 1 else None
        if dim == 0:
            dim = 1
        sel0='constant' if declared_sel0 is None else declared_sel0
        unknown_selection=None
        if sel0 not in KRITA_GIH_SELECTIONS and sel0!='constant':
            # KisPipeBrushParasite's parser knows exactly these selection
            # names; every other value falls into its else branch and becomes
            # Constant, so Krita paints the first frame of such a pipe.
            unknown_selection=sel0
            sel0='constant'
        # The movement flag is sticky even if a later selector overwrites Angular.
        overwritten_angular = dim == 1 and active_angular and sel0 != 'angular'
        demotion=None
        # For finite nonnegative native drawing speed the bounded velocity law at
        # rank zero is qRound([-0.5, 0]), i.e. zero under Qt5 rounding.
        # Unlike Angular, Velocity does not enable needsMovement.
        if dim==1 and rank==0 and sel0=='velocity':
            demotion={'declaredMode':'velocity','declaredRank':0}
            sel0='constant'
        # In native pressure's bounded 0..1 domain, int(.5-pressure) is
        # zero by truncation toward zero, and Pressure has no movement gate.
        if dim==1 and rank==0 and sel0=='pressure':
            demotion={'declaredMode':'pressure','declaredRank':0}
            sel0='constant'
        # Finite tilt times rank zero and integer rank/2 both yield zero.
        # Tilt modes do not enable the Angular needsMovement gate.
        if dim==1 and rank==0 and sel0 in ('xtilt','ytilt'):
            demotion={'declaredMode':sel0,'declaredRank':0}
            sel0='constant'
        if dim==1 and declared_sel0 is not None and rank==0 and sel0 in('incremental','angular'):
            # Krita sanitize() demotes a zero-rank incremental/angular selection
            # to constant, because selectPost() would divide by zero. The
            # angular parasite still keeps needsMovement=true, so the demotion
            # is reported to the caller instead of being silently absorbed.
            demotion={'declaredMode':sel0,'declaredRank':rank}
            sel0='constant'
        # A constant selection ignores the rank (selectPost keeps index 0), so
        # Krita accepts it with any rank and only random/incremental consume it.
        if dim==1 and sel0=='random' and rank==0:
            # Krita's sanitize() demotes only incremental/angular, so a random
            # selection with a zero rank survives and selectPost() then asks
            # the random source for the empty range 0..-1, which has no
            # defined value. Such a pipe is rejected instead of guessed.
            raise ValueError('Unsupported GIH random selection with a zero rank: Krita requests [0,-1], outside the Boost uniform_smallint precondition')
        sensor=dim==1 and sel0 in ('pressure','velocity','xtilt','ytilt','angular')
        if dim==1 and sel0!='constant' and not 0<=rank<=2147483647:raise ValueError('GIH selector rank exceeds native int range')
        if sensor and not 1<=rank<=2147483647:
            raise ValueError('Unsupported GIH '+sel0+' declared rank')
        sensor_stride=sensor and not zero_stride and cells//rank!=1
        if sensor_stride:native_cells=cells
        if sensor and rank==1 and sel0 in ('angular','xtilt','ytilt'):
            # A trailing Constant axis of rank one preserves the native stride.
            # Angular still gates on movement; Tilt can select other frames
            # because its signed index is not clamped to the declared rank.
            dimensions=[{'mode':sel0,'rank':1},{'mode':'constant','rank':1}]
            product=1
        if overwritten_angular and sel0 != 'constant':
            if not 1 <= rank <= 2147483647:
                raise ValueError('GIH overwritten Angular selector exceeds dimension rank limit')
            # The trailing unit-rank Angular axis adds zero to the index and
            # retains the movement gate without changing the original stride.
            dimensions = [{'mode': sel0, 'rank': rank}, {'mode': 'angular', 'rank': 1}]
            product = rank
            if rank > 1024 or cells // rank != 1:
                native_cells = cells
        if zero_stride:
            sel0='constant'
    except (IndexError,ValueError) as error:
        raise ValueError('Invalid or unsupported GIH parameters: '+str(error)) from error
    mode='constant' if all_constant else 'dimensions' if dimensions is not None else sel0
    if mode not in ('random','incremental','constant','pressure','velocity','angular','xtilt','ytilt','dimensions'):
        raise ValueError('Unsupported GIH selection mode: '+mode)
    frames=[];offset=second+1;pixels=0;coloured=False
    for _ in range(count):
        # Krita loads valid frames until exact EOF, then indexes modulo the
        # actual count. Its official fairy-dust pipe declares4 but contains1.
        if offset==len(data) and frames:
            break
        if len(frames)>=(1024 if dim!=1 or mode=='random' else 256):
            raise ValueError('GIH actual frame limit')
        if len(data)-offset<20:
            raise ValueError('Truncated GIH frame')
        header_size,version,w,h,channels=struct.unpack('>5I',data[offset:offset+20])
        if header_size>MAX_XML or w*h>MAX_PIXELS or channels not in (1,4):
            raise ValueError('GIH frame exceeds limits')
        length=header_size+w*h*channels
        if w*h>MAX_PIXELS-pixels:
            raise ValueError('GIH cumulative pixel limit')
        frame=gbr(data[offset:offset+length],preserve_color)
        frames.append(frame);pixels+=w*h;coloured|=channels==4;offset+=length
    # initFromData stops reading once the declared frame count is reached.
    decoded_count=len(frames)
    if dimensions and decoded_count>product+dimensions[0]['rank']-1:
        native_cells=cells
    # Draw once over the original random/incremental selector range. Repeating
    # image references retains nonuniform EOF modulo without expanding pixels
    # while decoding. Sensor modes instead carry the signed native stride.
    resource_has_color = None
    if mode in ('random','incremental') and decoded_count>1 and (
            rank!=decoded_count or cells//rank!=1):
        stride=cells//rank
        limit=256 if mode=='incremental' else 1024
        slots=rank
        if rank>limit:
            period=decoded_count//math.gcd(decoded_count,stride)
            if not stride or mode=='incremental' and rank%period==0:
                slots=period
            else:
                native_cells=cells
        if native_cells is None:
            indices=[(stride*i)%decoded_count for i in range(slots)]
            if sum(frames[i].width*frames[i].height for i in indices)>MAX_PIXELS:
                native_cells=cells
            else:
                # The full decoded pipe sets the default application even
                # when the selector cannot reach some of its colored frames.
                resource_has_color = any(has_color(frame) for frame in frames if frame.mode == 'RGBA')
                frames=[frames[i] for i in indices]
    if all_constant:
        resource_has_color = any(has_color(frame) for frame in frames)
        frames = frames[:1]
    if mode=='constant':native_cells=None
    result={'mode':mode,'frames':frames,'coloured':coloured,'declaredCount':count,
            'decodedCount':decoded_count,'cells':cells}
    if resource_has_color is not None:
        result['resourceHasColor'] = resource_has_color
    if dimensions is not None:
        result['dimensions']=dimensions
    elif mode!='constant' and (rank!=count or sensor_stride):
        result['selectorRank']=rank
    if native_cells is not None:
        result['nativePipeCells']=native_cells
    if zero_stride:
        result.update(zeroStrideSelection=declared_sel0,zeroStrideMissingCells=cell_text is None)
    if demotion:result['rankZeroDemotion']=demotion
    if overwritten_angular:
        result['overwrittenAngular'] = 'selector' if dimensions is not None else 'constant'
    if dim==1 and declared_sel0 is None:result['defaultSelection']=True
    if unknown_selection:result['unknownSelection']=unknown_selection
    return result


def tip_asset(mask,catalog,warnings):
    """Match Catalog.asset's resize/padding exactly, including odd offsets."""
    size=max(2,min(2048,1 << (max(mask.size)-1).bit_length()))
    scale=min(1,size/max(mask.size))
    w,h=(max(1,round(side*scale)) for side in mask.size)
    longest=max(w,h)
    if longest==size and ((size-w)%2 or (size-h)%2):
        # A short odd side puts its centered square crop half a texel outside
        # a tight POT. Add transparent padding rather than shift/crop pixels.
        if size>=2048:
            raise ValueError('Odd native tip requires padding beyond 2048 texture limit')
        size*=2
        native=mask.resize((w,h),Image.Resampling.LANCZOS)
        canvas=Image.new(mask.mode,(size,size),0)
        canvas.paste(native,((size-w)//2,(size-h)//2))
        aid=catalog.asset(canvas,warnings)
    else:
        aid=catalog.asset(mask,warnings)
    bounds={'x':((size-w)//2+(w-longest)/2)/size,
            'y':((size-h)//2+(h-longest)/2)/size,
            'width':longest/size,'height':longest/size}
    return aid,bounds


def has_color(image):
    red,green,blue=image.convert('RGB').split()
    return ImageChops.difference(red,green).getbbox() is not None or ImageChops.difference(red,blue).getbbox() is not None


def integer_image_sampling(image, application, asset_size):
    """Only an unchanged opaque gray source can be recovered from coverage.

    A bounded source domain admits a complete native level bank before a stroke;
    colored/transparent/material and rescaled sources retain their old policy.
    The renderer performs the final whole-brush residency admission separately.
    """
    if application != 0 or max(image.size) > 512 or has_color(image):
        return None
    if image.convert('RGBA').getchannel('A').getextrema() != (255, 255):
        return None
    width, height = image.size
    return {'kind':'integer-pyramid', 'signal':'inverse-gray-qt',
            'sourceRect':{'x':(asset_size-width)//2, 'y':(asset_size-height)//2,
                          'width':width, 'height':height}}


def brush_application(definition, images, *, resource_has_color=None):
    """KisPredefinedBrushFactory legacy precedence, independent format reader."""
    colorful = resource_has_color if resource_has_color is not None else any(has_color(image) for image in images)
    def legacy():
        force_mask = qt_text_int(definition.get('ColorAsMask', '1'), narrow=False)
        return 0 if force_mask or not colorful else 1

    def dom_int(text):
        # KisDomUtils retries with QLocale::German after QString::toInt.
        if re.fullmatch(r'[+-]?[0-9]{1,3}(?:\.[0-9]{3})+', text.strip()):
            text = text.replace('.', '')
        return qt_text_int(text, narrow=False)

    if definition.get('preserveLightness') is not None:
        return 2 if dom_int(definition.get('preserveLightness')) else legacy()
    if definition.get('brushApplication') is not None:
        value = dom_int(definition.get('brushApplication'))
        if value not in (0, 1, 2, 3):
            raise ValueError('Unsupported Krita brush application')
        return value
    if definition.get('ColorAsMask') is not None:
        return legacy()
    return 1 if colorful else 0


def image_coverage(image, application=0):
    if application!=0:
        # Existing approximation only; caller reports the resolved unsupported
        # application explicitly. Lightness/RGB/gradient material is not added.
        return image.getchannel('A') if 'A' in image.getbands() else image.convert('L').point(lambda v:255-v)
    rgba=image.convert('RGBA')
    # qGray uses integer11:16:5 weights. Opacity is inverse gray times alpha,
    # rounded to nearest8-bit value; opaque white remains transparent.
    pixels=bytes(((255-((11*r+16*g+5*b)//32))*a+127)//255 for r,g,b,a in rgba.get_flattened_data())
    return Image.frombytes('L',image.size,pixels)


def lightness_planes(image, definition):
    # Native metadata absence matters: explicit AutoAdjustMidPoint=false
    # suppresses the pre-version2 adjustment migration.
    auto_midpoint = definition.get('AutoAdjustMidPoint')
    return compile_lightness_planes(image,
        midpoint=qt_text_int(definition.get('AdjustmentMidPoint', '127'), narrow=False) & 255,
        brightness=numeric(definition.get('BrightnessAdjustment'), 0),
        contrast=numeric(definition.get('ContrastAdjustment'), 0),
        adjustment_version=qt_text_int(definition.get('AdjustmentVersion', '1'), narrow=False),
        auto_midpoint=None if auto_midpoint is None else bool(qt_text_int(auto_midpoint, narrow=False)))



def alpha_mask_image(image, definition):
    """IMAGE/PIPE_IMAGE ALPHAMASK only; preserve alpha, transform gray once.

    Caller must distinguish native MASK resources, which ignore these controls.
    The same existing bounded native tone compiler handles LIGHTNESSMAP planes.
    """
    gray, alpha = lightness_planes(image, definition)
    return Image.merge('RGBA', (gray, gray, gray, alpha))


def raster(data, name, brush=False, svg_policy=None):
    if (svg_policy is not None or name.lower().endswith('.svg')) and not data.startswith(b'\x89PNG\r\n\x1a\n'):
        if svg_policy is None:raise ValueError('SVG resource requires explicit application policy')
        from captured_svg import captured_svg
        return captured_svg(bytes(data),svg_policy)
    if name.lower().endswith('.gbr'):
        image=gbr(data,preserve_color=brush)
        return image_coverage(image) if brush and image.mode=='RGBA' else image
    if name.lower().endswith('.pat'):
        if len(data)<24: raise ValueError('Truncated PAT header')
        header, version, w, h, channels, magic = struct.unpack('>6I',data[:24])
        if version!=1 or magic!=0x47504154 or header<24 or header>len(data) or w*h>MAX_PIXELS or min(w,h)<1 or channels not in (1,2,3,4) or len(data)!=header+w*h*channels:
            raise ValueError('Unsupported PAT pattern')
        if channels==2:
            # KoPattern's two-channel reader advances by two bytes per pixel,
            # but reads both gray and alpha from the first byte in the pinned
            # source. Preserve that observable behavior, not generic PAT LA.
            gray=Image.frombytes('L',(w,h),data[header::2])
            return Image.merge('RGBA',(gray,gray,gray,gray))
        return Image.frombytes({1:'L',3:'RGB',4:'RGBA'}[channels],(w,h),data[header:])
    try:
        image = Image.open(io.BytesIO(data))
    except Image.DecompressionBombError as error:
        raise ValueError('Krita resource exceeds pixel limit') from error
    if image.width*image.height > MAX_PIXELS:
        raise ValueError('Krita resource exceeds pixel limit')
    image.load()
    if brush:
        return image_coverage(image)
    return image

def _texture_raster(payload, resolved_name):
    suffix = PurePosixPath(resolved_name).suffix.lower()
    expected = {
        '.png': 'PNG', '.bmp': 'BMP', '.tif': 'TIFF', '.tiff': 'TIFF',
        '.jpg': 'JPEG', '.jpeg': 'JPEG',
    }.get(suffix)
    if expected:
        try:
            with Image.open(io.BytesIO(payload)) as probe:
                if probe.format != expected:
                    raise ValueError('Krita pattern format does not match filename')
        except (OSError, Image.DecompressionBombError) as error:
            raise ValueError('Invalid Krita pattern raster') from error
    return raster(payload, resolved_name)


def sensor_controls(params, option, notes, *, allow_time=False, allow_scatter_policy=False, allow_recorded_pen=False, allow_pressure_in=False):
    """Read native sensor groups; preserve legacy products or emit a bounded expression."""
    allow_recorded_pen=allow_recorded_pen or COMPONENT190.get() or _ADAPTER_SENSORS.get()
    allow_pressure_in=allow_pressure_in or _ADAPTER_SENSORS.get()
    if not sensor_flag(params.get(option+'UseCurve','true')):
        return []
    sensor_definition=params.get(option+'Sensor') or '<params id="pressure"/>'
    sensors=sensor_nodes(params, option, xml)
    ids=[node.get('id') for node in sensors]
    mode=sensor_curve_mode(params.get(option+'curveMode'))
    additive_ids=('fuzzy','fuzzystroke','ascension')+(('rotation',)if allow_recorded_pen else())
    scaling_count=sum(name not in ('fuzzy','fuzzystroke','ascension','drawingangle','rotation') for name in ids)
    compound=option!='Rotation' and ('xtilt' in ids and 'ytilt' in ids or option in ('h','s','v','Darken','Mix') and len(sensors)>1 or sum(name in additive_ids for name in ids)>1 or mode!=0 and scaling_count>1 or len(sensors)>4 or 'ascension'in ids or 'drawingangle'in ids or allow_recorded_pen and 'rotation'in ids)
    # Native Rate applies strength and clamps only after composing all sensor responses.
    compound = compound or (option == 'Rate' and COMPONENT190.get() and len(sensors) > 1)
    compound = compound or (allow_pressure_in and option in ('Size','Opacity','Flow') and 'pressurein' in ids and len(ids)>1)
    if option != 'Rotation' and allow_recorded_pen and 'tangentialpressure' in ids:
        compound = compound or any(sensor in ids for sensor in ('xtilt', 'ytilt', 'declination'))
    curves=effective_curves(params,option,sensor_definition,sensors)
    controls=[]
    source_ids=[]
    supported={'pressure':'pressure','declination':'tiltElevation','xtilt':'tiltX','ytilt':'tiltY','ascension':'azimuth','speed':'speed','drawingangle':'direction','fuzzy':'random','fuzzystroke':'strokeRandom','fade':'dabProgress','distance':'distance'}
    # Grafetto has no perspective assistant; the native default input is 1.
    # Preserve the authored curve even though the input itself is constant.
    supported['perspective']='perspective'
    if COMPONENT190.get() or allow_pressure_in:supported['pressurein']='pressureIn'
    if allow_time:supported['time']='time'
    if allow_recorded_pen:supported.update(rotation='barrelRotation',tangentialpressure='tangentialPressure')
    for node,curve in zip(sensors,curves):
        name=node.get('id','')
        if name not in supported:
            notes.append(compatibility(option+'Sensor','Unsupported Krita sensor '+name,'unsupported'));continue
        if name in ('fade','time','distance'):
            raw=node.get('duration','30') if name=='time' else node.get('length','30' if name=='distance' else '1000')
            period = qt_text_int(raw, narrow=False)
            if not 1 <= period <= 2147483647:
                notes.append(compatibility(option+'Sensor','Invalid or out-of-range '+name+' duration/length; sensor unsupported.','unsupported'));continue
        transfer=native_sensor_transfer(curve)
        if len(controls)>=(16 if compound or option=='Rotation' else 4):
            notes.append(compatibility(option+'Sensor','More than four active supported sensors; excess controls unsupported.','unsupported'));continue
        source_ids.append(name)
        controls.append({'control':('tiltDirection'if compound and name=='ascension'else supported[name]),'minimum':0,'jitter':0,'curve':transfer})
        if name in ('fade','time','distance'):
            periodic = qt_text_int(node.get('periodic', '0'), narrow=False) != 0
            controls[-1].update(period=period, periodic=periodic)
        if name=='fuzzystroke':
            key=option+'FuzzyStroke'
            if not option or '\0' in key or len(key.encode('utf-16-le','surrogatepass'))//2>128:
                raise ValueError('Invalid native fuzzy-stroke option key')
            controls[-1]['randomSource']={'kind':'qt6Taus88','key':key}
        if name!='pressure':
            notes.append(compatibility(option+'Sensor',
                'Speed is captured in view/widget coordinates, normalized by native default30 and logged before geometry; Live input uses the Krita default history estimator with browser event timestamps.' if name=='speed'
                else 'Without a perspective assistant, native Krita supplies a constant 1; the authored response curve remains active.'if name=='perspective'
                else 'Distance follows canonical centreline length in world pixels; native input-curve subdivision may differ.'if name=='distance'else 'Sensor '+name+' uses recorded Grafetto input; curve interpolation requires vendor calibration.'))
    if compound and controls:
        constant=numeric(params.get(option+'Value',params.get('Scattering/Amount')if option=='Scatter'and allow_scatter_policy else None),5 if option=='Scatter'and allow_scatter_policy else 1)
        if not 0<=constant<=(5 if option=='Scatter'and allow_scatter_policy else 1):
            notes.append(compatibility(option+'SensorCombination','Nonunit option strength with a combined response requires constant-before-clamp execution; not approximated.','unsupported'))
            return []
        ordered = ordered_sensor_controls(source_ids, controls)
        scaling = [control for name, control in ordered if name not in additive_ids and name != 'drawingangle']
        additive = [control for name, control in ordered if name in additive_ids]
        notes.append(compatibility(option+'SensorCombination','Native scaling product/sum/max/min/difference and signed additive sum retained; constant applied before the final size-like clamp; external multiplier is retained exactly once.','supported'))
        combine={'mode':{0:'product',1:'sum',2:'max',3:'min',4:'difference'}[int(mode)],'scaling':scaling,'additive':additive,**({'constant':constant}if constant!=1 else {})}
        if option=='Scatter'and allow_scatter_policy:combine.update(policy='native-scatter-v1',constant=constant)
        if 'drawingangle'in source_ids:
            control=controls[source_ids.index('drawingangle')];node=next(n for n in sensors if n.get('id')=='drawingangle')
            offset=drawing_angle_offset(node)
            if not -360<=offset<=360:raise ValueError('Invalid size-like DrawingAngle offset')
            locked=drawing_angle_flag(node,'lockedAngleMode')
            combine['absolute']={'locked':locked,'angleOffset':offset,'curve':control['curve']}
        return [{'control':'off','minimum':0,'jitter':0,'combine':combine}]
    return controls


def size_like_controls(params, option, notes, *, allow_time=False):
    """Size-like expression; stylus rotation waits for a recorded twist channel."""
    if not sensor_flag(params.get(option+'UseCurve','true')): return []
    sensors=sensor_nodes(params, option, xml)
    if not COMPONENT190.get()and not _ADAPTER_SENSORS.get()and any(node.get('id')=='rotation' for node in sensors):
        notes.append(compatibility(option+'SensorCombination','Stylus rotation requires a recorded twist channel; constant rate retained.','unsupported'))
        return []
    return sensor_controls(params,option,notes,allow_time=allow_time)


# Public native entry policy; private adapters and explicit legacyFalse stay unchanged.
DEFAULT_NATIVE_INPUT_POLICY='bounded-root-pixel-timing-v1'

def _legacy_round_smudge_spacing(definition, engine):
    if (engine != 'colorsmudge' or definition.get('type') != 'auto_brush'
            or definition.get('BrushVersion', '1') != '1'):
        return False
    generator = definition.find('MaskGenerator')
    return (generator is not None
            and generator.get('type', 'circle') == 'circle'
            and dom_double(generator.get('ratio', '1'), 0) == 1
            and numeric(definition.get('angle'), 0) == 0)


def _preset_impl(data, name, catalog, external, depth=0, *, _masking_painter=False, sequential_xy=False, stroke_input=False, timed_input=False, _allow_texture_material=True, _default_input_policy=None, _native_sampling_candidate=None, _primary_clock_read=False, _bristle_source_capture=None, _hatching_source_capture=None, _sketch_source_capture=None):
    if type(sequential_xy) is not bool: raise ValueError('Sequential XY opt-in must be an explicit boolean')
    if type(stroke_input) is not bool: raise ValueError('Stroke input opt-in must be an explicit boolean')
    if type(_allow_texture_material) is not bool: raise ValueError('Private texture origin must be boolean')
    if type(_primary_clock_read) is not bool: raise ValueError('Private primary clock read must be boolean')
    if type(timed_input) is not bool: raise ValueError('Timed input opt-in must be an explicit boolean')
    if _default_input_policy not in(None,DEFAULT_NATIVE_INPUT_POLICY):raise ValueError('Unknown default native input policy')
    if TIMING195.get():timed_input=True # explicit195 clock-read authority, not an old timer opt-in
    inherited_timed_input=timed_input
    if depth>1: raise ValueError('Nested Krita masking brushes exceed supported depth')
    PngImagePlugin.MAX_TEXT_CHUNK = MAX_XML
    PngImagePlugin.MAX_TEXT_MEMORY = MAX_XML * 2
    image = Image.open(io.BytesIO(data))
    if image.format != 'PNG' or image.width*image.height > MAX_PIXELS:
        raise ValueError('KPP must be a bounded PNG')
    image.load() # PNG permits preset text after IDAT as well as before it.
    author_preview = preset_preview(image)
    text = image.info.get('preset')
    if not isinstance(text, str):
        raise ValueError('KPP has no preset XML; its PNG is only a thumbnail')
    root = xml(text)
    if root.tag != 'Preset':
        raise ValueError('Invalid Krita preset root')
    engine = root.get('paintopid')
    if engine not in ('paintbrush', 'colorsmudge', 'roundmarker', 'spraybrush', 'sketchbrush', 'hairybrush', 'curvebrush', 'hatchingbrush', 'gridbrush', 'particlebrush', 'experimentbrush', 'deformbrush', 'filter', 'duplicate', 'mypaintbrush', 'tangentnormal', 'dynabrush'):
        raise ValueError('Unsupported Krita paint engine: '+str(engine))
    params = {p.get('name'): p.text or '' for p in root.findall('param')}
    if len(params) != len(root.findall('param')):
        raise ValueError('Duplicate Krita parameter')
    # All five settings classes use KisPaintingModeOptionData::read() and
    # compare its result to BUILDUP. Resolve the default before selecting the
    # geometry, masking or timing adapter; keep the original KPP for identity.
    if engine in ('sketchbrush','curvebrush','particlebrush','gridbrush','spraybrush'):
        params.setdefault('PaintOpAction','2')
    simple_sketch=False
    if engine=='sketchbrush':
        mode=next((p for p in root.findall('param') if p.get('name')=='Sketch/simpleMode'),None)
        simple_sketch=(_qt_guard_text(mode) or '').lower() not in ('','0','false')
    tangent_flow_wash=_SOURCE_SCOPE.get()==('tangentnormal','2') and engine in ('tangentnormal','paintbrush')
    if tangent_flow_wash:
        # KisFlowOption is not checkable. Qt's explicit false spellings apply
        # to UseCurve, while an absent UseCurve enables the default pressure sensor.
        params['PressureFlow']='true'
        for node in root.findall('param'):
            key=node.get('name')
            if key=='FlowSensor' and node.get('type')=='bytearray':
                params[key]=base64.b64decode(''.join((node.text or '').split()),validate=True).decode('utf-8')
            if key in ('FlowUseCurve','FlowUseSameCurve','CustomFlow'):
                text=_qt_guard_text(node)
                params[key]='false' if text.lower() in ('','0','false') else 'true'
                node.attrib.pop('type',None)
                node.text=params[key]
    native_source_time=False
    for pen_key,pen_value in params.items():
        if TIMING195.get()and pen_key=='RateSensor':continue
        # These native paintops never consume Flow/Mirror; their adapters strip
        # the captured fields. Do not parse stale, potentially invalid sensors
        # before that family-specific filtering has happened.
        if engine in ('hairybrush','hatchingbrush','sketchbrush','curvebrush','gridbrush','tangentnormal') and not tangent_flow_wash and pen_key=='FlowSensor' and not _canonical_not_checkable(params,'Flow'):continue
        if engine=='roundmarker' and pen_key in ('FlowSensor','OpacitySensor','RotationSensor','MirrorSensor','ScatterSensor','RatioSensor','SoftnessSensor','SharpnessSensor','Texture/Strength/Sensor','hSensor','sSensor','vSensor','DarkenSensor'):continue
        if engine=='gridbrush' and pen_key=='OpacitySensor':continue
        if engine=='spraybrush' and pen_key=='SpacingSensor':continue
        # DuplicateOp does not read these options. Its adapter discards them,
        # so even malformed unused sensor XML must not affect import.
        if engine=='duplicate' and pen_key in ('FlowSensor','ScatterSensor','RatioSensor','SoftnessSensor','SharpnessSensor','SpacingSensor'):continue
        if pen_key=='RotationSensor' and (engine in ('hatchingbrush','curvebrush') or simple_sketch):continue
        if engine in ('hairybrush','hatchingbrush','sketchbrush','curvebrush') and pen_key=='MirrorSensor':continue
        option=pen_key[:-6] if pen_key.endswith('Sensor') else ''
        checked='true' if _canonical_not_checkable(params,option) else params.get('Pressure'+option,params.get(option+'UseCurve','false') if option in ('Opacity','Flow') else 'false')
        if not option or not enabled(checked)or not enabled(params.get(option+'UseCurve','true')):continue
        if engine=='roundmarker' and pen_key=='SpacingSensor':
            sensor_node=next((p for p in root.findall('param') if p.get('name')==pen_key),None)
            if sensor_node is not None and sensor_node.get('type')=='bytearray':
                try:pen_value=base64.b64decode(''.join(pen_value.split()),validate=True).decode('utf-8')
                except (ValueError,UnicodeError):raise ValueError('Unsupported typed Round-marker SpacingSensor') from None
        if pen_value=='':
            # Krita's sensor pack resolves an empty definition to pressure.
            pen_value='<params id="pressure"/>'
        pen_nodes=sensor_nodes(params, option, xml, definition=pen_value)
        native_source_time |= any(n.get('id')=='time' for n in pen_nodes)
        if not COMPONENT190.get()and not(_ADAPTER_SENSORS.get()and not depth)and any(n.get('id')in('rotation','tangentialpressure')for n in pen_nodes)and(engine!='paintbrush' and not(tangent_flow_wash and pen_key=='FlowSensor')or depth or pen_key[:-6]not in('Size','Opacity','Flow','Rotation','h','s','v')or enabled(params.get('MaskingBrush/Enabled')))and not(engine=='roundmarker' and not depth and pen_key in('SizeSensor','SpacingSensor')):raise ValueError('Recorded pen188 supports root ordinary Pixel Size/Opacity/Flow/Rotation only')
    # XML bytearray properties have an outer serialization layer. The embedded
    # pattern string itself is base64, hence two layers for bytearray patterns.
    for p in root.findall('param'):
        if p.get('type')=='bytearray':
            from native_timing195 import decode_native_bytearray
            params[p.get('name')]=decode_native_bytearray(engine,p)
    if engine=='colorsmudge':
        from native_timing195 import _native_bool
        for key in ('MergedPaint','SmudgeRateUseNewEngine'):
            if key in params:params[key]='true' if _native_bool(params,key) else 'false'
    # Native Color Smudge, Sketch and Spray Size sensors use QVariant::toBool:
    # noncanonical yes/no both mean true. Normalize these original root
    # consumers only; the source bytes still own descriptor identity.
    if (engine in ('colorsmudge','sketchbrush','spraybrush') and depth==0 and _SOURCE_SCOPE.get() is not None
            and _SOURCE_SCOPE.get()[0]==engine and _allow_texture_material
            and params.get('SizeUseCurve','').lower() in ('yes','no')):
        params['SizeUseCurve']='true'
    # Public root Pixel/Color Smudge: KisTextureOptionData reads this with getBool(),
    # whose QVariant string conversion treats e.g. "no" and " false " as
    # true. Normalize only the working copy; the original KPP remains the
    # source of descriptor identity.
    if (engine in ('paintbrush','colorsmudge') and depth==0 and _SOURCE_SCOPE.get() is not None
            and _SOURCE_SCOPE.get()[0]==engine and _allow_texture_material
            and params.get('MaskingBrush/Enabled','false').lower() in ('','0','false')):
        value=params.get('Texture/Pattern/Enabled')
        if isinstance(value,str) and value.lower() not in ('','0','false'):
            params['Texture/Pattern/Enabled']='true'
            # The other native texture checkboxes use the same getBool path.
            for key in ('Invert','UseSoftTexturing','isRandomOffsetX','isRandomOffsetY','AutoInvertOnErase'):
                flag_name='Texture/Pattern/'+key
                value=params.get(flag_name)
                if isinstance(value,str) and value.lower() not in ('','0','false'):
                    params[flag_name]='true'
            # Strength is checkable and its sensor pack also uses getBool for
            # UseCurve. Preserve Qt's noncanonical true strings in both roles.
            for flag_name in ('PressureTexture/Strength/','Texture/Strength/UseCurve'):
                value=params.get(flag_name)
                if isinstance(value,str) and value.lower() not in ('','0','false'):
                    params[flag_name]='true'
            # Krita reads these fields with getInt, not getDouble.
            # Preserve original bytes for identity while correcting the local
            # QString/QByteArray conversion used by the texture compiler.
            nodes={node.get('name'):node for node in root.findall('param')}
            for key in ('OffsetX','OffsetY','CutoffPolicy','CutoffLeft','CutoffRight','TexturingMode'):
                field='Texture/Pattern/'+key
                if field in params:
                    params[field]=str(qt_text_int(params[field],bytearray=nodes[field].get('type')=='bytearray'))
    # KisEmbeddedTextureData::isNull disables the option before lookup,
    # including when an orphaned embedded payload exists. Limit this path to
    # ordinary root Pixel with the canonical multiply mode and no mask.
    null_texture_candidate=(engine=='paintbrush' and depth==0 and _SOURCE_SCOPE.get() is not None
        and _SOURCE_SCOPE.get()[0]=='paintbrush' and _allow_texture_material
        and enabled(params.get('Texture/Pattern/Enabled'))
        and params.get('Texture/Pattern/TexturingMode','0')=='0'
        and all(not params.get('Texture/Pattern/'+field,'') for field in ('PatternMD5','PatternMD5Sum','PatternFileName','Name')))
    null_texture_mask_node=next((p for p in root.findall('param') if p.get('name')=='MaskingBrush/Enabled'),None) if null_texture_candidate else None
    null_texture_mask=_qt_guard_text(null_texture_mask_node) if null_texture_candidate else None
    null_texture=(engine=='paintbrush' and depth==0 and _SOURCE_SCOPE.get() is not None
        and _SOURCE_SCOPE.get()[0]=='paintbrush' and _allow_texture_material
        and (null_texture_mask is None or null_texture_mask.lower() in ('','0','false'))
        and enabled(params.get('Texture/Pattern/Enabled'))
        and params.get('Texture/Pattern/TexturingMode','0')=='0'
        and all(not params.get('Texture/Pattern/'+field,'') for field in ('PatternMD5','PatternMD5Sum','PatternFileName','Name')))
    if null_texture:params['Texture/Pattern/Enabled']='false'
    # A Time sensor reads the recorded stroke clock even without airbrushing.
    # Keep explicit legacy False and independent masking/host timers unchanged.
    source_clock_only=(_default_input_policy==DEFAULT_NATIVE_INPUT_POLICY and engine=='paintbrush'
        and depth==0 and _allow_texture_material and native_source_time
        and not enabled(params.get('MaskingBrush/Enabled'))
        and not any(enabled(params.get(k)) for k in ('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')))
    if source_clock_only:timed_input=True
    # Adapted paintops read the same KisPaintInformation::currentTime() through
    # their common sensor options; their private Pixel preset needs the clock.
    adapter_source_clock=(_default_input_policy==DEFAULT_NATIVE_INPUT_POLICY and engine!='paintbrush'
        and depth==0 and _allow_texture_material and native_source_time
        and not any(clock_enabled(params,k) for k in ('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')))
    # Only genuine root Pixel with its checked canonical native timer opts in.
    # The alias AirbrushOption alone, private PNG bridges and child descriptors
    # cannot activate this policy. Explicit True still retains its old breadth.
    if (_default_input_policy==DEFAULT_NATIVE_INPUT_POLICY and engine=='paintbrush'
            and depth==0 and _allow_texture_material and clock_enabled(params, 'PaintOpSettings/isAirbrushing')):
        timed_input=True
    eraser=params.get('CompositeOp') in ('erase','destination-out') or enabled(params.get('Krita/erase'))
    # The source Pixel preset's EraserMode takes precedence over CompositeOp.
    # Synthetic bridges and masking children do not own that source flag.
    if engine=='paintbrush' and depth==0 and not _masking_painter and _SOURCE_SCOPE.get() is not None and _SOURCE_SCOPE.get()[0]=='paintbrush':
        eraser=eraser or _pixel_eraser_mode(root)
    pattern_external = _pattern_bundle_resources(external)
    archive_external = _archive_resource_keys(external)
    abr_external = _abr_bundle_resources(external)
    gradient_external = getattr(external, 'gradient_resources', {})
    palette_external = getattr(external, 'palette_resources', {})
    if COMPONENT190.get():
        def native_resource190(key):
            value=external[key]
            return value()if callable(value)else value
        resources={key:(value if isinstance(value, _ArchiveResource) else lambda key=key:native_resource190(key))
                   for key, value in external.items()}
    else:resources=dict(external)
    resources = _BundleResources(resources, pattern_external, abr_external)
    resources.archive_keys.update(archive_external)
    resources.gradient_resources.update(gradient_external)
    resources.palette_resources.update(palette_external)
    reference_filter_resources = {}
    reference_resources = {}
    reference_resource_names = {}
    reference_resource_types = {}
    reference_resource_origins = {}
    checksum_mismatches = []
    external_hashes = {}
    matched_payloads = {}
    def in_namespace(key, resource_type):
        parts = PurePosixPath(key).parts
        source = external.get(key)
        if isinstance(source, _ArchiveResource):
            return source.name.partition('/')[0] == resource_type
        if key in archive_external or (len(parts) > 1 and parts[0] in ('patterns', 'brushes')):
            return parts[:1] == (resource_type,)
        return True

    def external_match(filename, md5, resource_type, name=''):
        pattern = resource_type == 'patterns'
        pool = {key: value for key, value in external.items() if not resource_type
                or in_namespace(key, resource_type)}
        if resource_type in ('gradients', 'palettes'):
            suffixes = ('.svg', '.ggr') if resource_type == 'gradients' else ('.gpl', '.kpl')
            pool = {key: value for key, value in pool.items()
                    if resource_type in PurePosixPath(key).parts[:-1] and PurePosixPath(key).suffix.lower() in suffixes}
            for key, value in (gradient_external if resource_type == 'gradients' else palette_external).items():
                pool.setdefault(key, value)
        if pattern:
            # Pattern lookup must not consider a brush, gradient, or other
            # typed bundle member just because it shares the checksum. A
            # bare explicitly supplied filename retains its legacy binding.
            pool={key:value for key,value in pool.items() if
                  (PurePosixPath(key).parts and PurePosixPath(key).parts[0].lower()=='patterns' and key.lower().endswith(('.png','.pat','.jpg','.jpeg','.webp','.bmp','.tif','.tiff')))
                  or (len(PurePosixPath(key).parts)==1 and key==PurePosixPath(filename).name and key not in archive_external and not isinstance(value,_ArchiveResource))}
            for key, value in pattern_external.items(): pool.setdefault(key, value)
        named = [key for key, source in pool.items()
                 if _registered_filename(source) == filename or (
                     _registered_filename(source) is None and (key == filename or PurePosixPath(key).name == PurePosixPath(filename).name))
                 or (not filename and name and _profile_resource_name(source) == name)]
        def match(keys):
            selected = None
            selected_registered = False
            selected_filename_penalty = 0
            for key in keys:
                source = pool[key]
                current_version = source.current_version if isinstance(source, _ArchiveResource) else None
                if current_version is not None and not md5:
                    continue
                identity = ('callable', id(source)) if callable(source) else ('key', key)
                if md5 and identity in external_hashes and not _matches_resource_digest(source, md5, external_hashes[identity]):
                    continue
                if md5 and isinstance(source,_ArchiveResource) and source.digest is not None and not _matches_resource_digest(source, md5, source.digest):
                    continue
                value = matched_payloads.get(identity)
                if value is None:
                    value = source() if callable(source) else source
                if md5:
                    digest = external_hashes.get(identity)
                    if digest is None:
                        digest = source.digest if isinstance(source,_ArchiveResource) else None
                        if digest is None:
                            digest = hashlib.md5(value).hexdigest()
                            if isinstance(source,_ArchiveResource):source.digest=digest
                        external_hashes[identity] = digest
                    if not _matches_resource_digest(source, md5, digest):
                        continue
                if current_version is not None:
                    key = current_version.name
                    value = current_version()
                if pattern and _unreadable_registered_png(current_version or source, value):
                    continue
                registered = _registered_filename(source) is not None
                if selected is not None and value != selected[0] and not (registered and selected_registered):
                    raise ValueError('Ambiguous Krita resource reference: '+filename)
                if registered and current_version is None:
                    key = source.name
                filename_penalty = _resource_penalty(current_version or source, filename, name)
                if (selected is None or registered and selected_registered and filename_penalty < selected_filename_penalty
                        or not registered and pattern and key.lower().endswith('.pat')):
                    selected = (value, key)
                    selected_registered = registered
                    selected_filename_penalty = filename_penalty
                # Only selected resources retain bytes. Unmatched archive entries
                # retain a digest, not an eagerly expanded archive in memory.
                if current_version is None:
                    matched_payloads[identity] = value
            return selected
        if md5 and pool and all(_registered_filename(source) is not None for source in pool.values()):
            return match(pool)
        if resource_type == 'brushes':
            exact_keys = {filename, 'brushes/' + filename}
            exact_keys.update(key for key in named if _registered_filename(pool[key]) == filename)
            selected = match(key for key in named if key in exact_keys)
            if selected is not None:
                return selected
        selected = match(named)
        if selected is None and md5:
            named_set = set(named)
            selected = match(key for key in pool if key not in named_set)
        return selected
    # Native 2.2 presets resolve linked resources externally; only 5.0
    # interprets the embedded resource element. Carry the root policy through
    # synthetic adapters and mask PNGs even if their metadata is absent/5.0.
    embedded_resources = _embedded_kpp_resources(root, image.info.get('version'))
    for resource in embedded_resources:
        filename = resource.get('filename') or resource.get('name', '')
        if not filename or len(resource.text or '') > MAX_XML:
            raise ValueError('Invalid embedded Krita resource')
        encoded = resource.text or ''
        md5 = resource.get('md5sum', '')
        if md5 and not re.fullmatch(r'[0-9a-fA-F]{32}', md5):
            raise ValueError('Invalid Krita resource reference checksum')
        # Native exactMatch runs BEFORE embedded decoding, even for a nonempty
        # payload. Supplied MD5 is authoritative; no filename fallback on miss.
        linked_filename = resource.get('filename', '')
        linked_name = resource.get('name', '')
        selected = external_match(linked_filename, md5.lower(), resource.get('type'), linked_name)
        if selected is None and not linked_filename and not md5:
            selected = external_match(filename, '', resource.get('type'))
        selected_name = filename
        if selected is not None:
            payload, selected_name = selected
        else:
            # KisPaintOpPreset uses Qt's non-aborting base64 decoder for
            # 5.0 side-loaded assets, just like embedded texture data.
            payload = qt_from_base64(encoded)
            if not payload:
                raise ValueError('Missing Krita resource reference: '+filename)
            if len(md5) == 32 and hashlib.md5(payload).hexdigest() != md5.lower():
                checksum_mismatches.append(filename)
        # Resource filenames are local to the type, including side-loaded
        # files forwarded to child presets through the external map.
        resource_type = resource.get('type')
        if resource_type in ('gradients', 'palettes'):
            key = resource_type + '/' + PurePosixPath(filename).name
            if key in reference_filter_resources and reference_filter_resources[key] != payload:
                raise ValueError('Conflicting Krita filter resource reference: ' + key)
            reference_filter_resources[key] = payload
            target = resources.gradient_resources if resource_type == 'gradients' else resources.palette_resources
            target[key] = payload
            continue
        key = filename
        if resource_type in ('patterns', 'brushes') and not filename.startswith(resource_type + '/'):
            key = resource_type + '/' + filename
        if key in reference_resources and reference_resources[key] != payload:
            raise ValueError('Conflicting Krita resource reference: '+filename)
        reference_resources[key] = payload
        reference_resource_names[key] = selected_name
        reference_resource_types.setdefault(key,set()).add(resource_type)
        reference_resource_origins[key] = selected_name if selected is not None else None
        resources[key] = payload
        if resource_type == 'brushes' and not PurePosixPath(filename).suffix and payload.startswith(b'\x89PNG\r\n\x1a\n'):
            alias = key+'.png'
            if alias in reference_resources and reference_resources[alias] != payload:
                raise ValueError('Conflicting Krita resource reference: '+alias)
            reference_resources[alias] = payload
            reference_resource_types.setdefault(alias,set()).add('brushes')
            resources[alias] = payload
    name_matched=False
    def resource(filename, *, brush=False, pattern=False, md5='', name='', resolved_brush=False):
        nonlocal name_matched
        # Texture bestMatch prefers checksum over filename, regardless of the
        # filename's extension. Only explicitly scoped pattern resources may
        # participate in this cross-name lookup.
        if pattern and md5:
            candidates = dict(pattern_external)
            for key, value in resources.items():
                if (PurePosixPath(key).parts and PurePosixPath(key).parts[0].lower() == 'patterns'
                    and (key not in reference_resource_types or 'patterns' in reference_resource_types[key])
                    and key.lower().endswith(('.png','.pat','.jpg','.jpeg','.webp','.bmp','.tif','.tiff'))):
                    candidates.setdefault(key, value)
            candidate_items=list(candidates.items())
            # KPP 5 side-loaded patterns enter Krita's resource DB before the
            # texture's bestMatch lookup, even if the texture has no filename.
            for key,payload in reference_resources.items():
                if 'patterns' not in reference_resource_types.get(key,set()):continue
                candidate_name=reference_resource_names.get(key,key)
                if not candidate_name.lower().endswith(('.png','.pat','.jpg','.jpeg','.webp','.bmp','.tif','.tiff')):continue
                if reference_resource_origins.get(key) in candidates:continue
                candidate_items.append((candidate_name,payload))
            matched = []
            for candidate_name, value in candidate_items:
                digest = value.digest if isinstance(value, _ArchiveResource) else None
                if digest is not None and not _matches_resource_digest(value, md5, digest): continue
                payload = value() if callable(value) else value
                if digest is None:
                    digest = hashlib.md5(payload).hexdigest()
                    if isinstance(value, _ArchiveResource): value.digest = digest
                if _matches_resource_digest(value, md5, digest):
                    source = value
                    if isinstance(value, _ArchiveResource) and value.current_version is not None:
                        source = value.current_version
                        candidate_name = source.name
                        payload = source()
                    if _registered_filename(value) is not None:
                        candidate_name = source.name
                    if _unreadable_registered_png(source, payload):
                        continue
                    matched.append((candidate_name, payload, value))
            if matched:
                if all(_registered_filename(source) is not None for _, _, source in matched):
                    matched.sort(key=lambda item: _resource_penalty(item[2].current_version or item[2], filename, name))
                    winner = matched[0]
                    return winner[1], winner[0]
                if any(value != matched[0][1] for _, value, _ in matched):
                    raise ValueError('Ambiguous Krita pattern checksum')
                # PAT bytes need the PAT decoder. Raster bytes with an invalid
                # PAT suffix must not outrank an otherwise identical PNG.
                pat_payload=len(matched[0][1])>=24 and matched[0][1][20:24]==b'GPAT'
                matched.sort(key=lambda item: item[0].lower().endswith('.pat') != pat_payload)
                return matched[0][1], matched[0][0]
        # Krita checks resource name only if filename is empty and MD5 did
        # not match. PAT uses its valid header name (or filename if empty);
        # PNG/BMP/TIFF/JPEG use the filename as initialized by KoResource.
        if pattern and not filename and name:
            if '\ufffd' in name or len(name.encode('utf-8'))>4096:
                raise ValueError('Unsupported Krita PAT name lookup encoding or length')
            named=None
            named_registered=False
            for candidate_name,value in pattern_external.items():
                if isinstance(value, _ArchiveResource) and value.current_version is not None:
                    continue
                payload=None
                suffix=PurePosixPath(candidate_name).suffix.lower()
                profile_name = _profile_resource_name(value)
                if profile_name is not None:
                    if profile_name != name:
                        continue
                elif suffix=='.pat':
                    pat_name=value.pattern_name if isinstance(value,_ArchiveResource) else ...
                    if pat_name is ...:
                        if isinstance(value,_ArchiveResource):
                            pat_name=_archive_pat_header_name(value);value.pattern_name=pat_name
                        else:
                            payload=value() if callable(value) else value
                            pat_name=_valid_pat_header_name(payload,len(payload),PurePosixPath(candidate_name).name)
                    if not pat_name or pat_name!=name:continue
                elif suffix not in ('.png','.bmp','.tif','.tiff','.jpg','.jpeg') or PurePosixPath(candidate_name).name!=name:
                    continue
                if _unreadable_registered_png(value, payload):
                    continue
                registered = _registered_filename(value) is not None
                if named is not None:
                    if not (registered and named_registered):
                        raise ValueError('Ambiguous Krita pattern name: '+name)
                    if _resource_penalty(value) >= _resource_penalty(named[1]):
                        continue
                named=(candidate_name,value,payload)
                named_registered=registered
            # KPP 5.0 side-loaded patterns are imported into Krita's memory
            # storage before linked resources are resolved. Only nonempty PAT
            # header names are stable when that import deduplicates filenames.
            for key,payload in reference_resources.items():
                if 'patterns' not in reference_resource_types.get(key,set()):continue
                candidate_name=reference_resource_names.get(key,key)
                if not candidate_name.lower().endswith('.pat'):continue
                if reference_resource_origins.get(key) in pattern_external:continue
                if _valid_pat_header_name(payload,len(payload))!=name:continue
                if named is not None:raise ValueError('Ambiguous Krita pattern name: '+name)
                named=(candidate_name,payload,payload)
            if named is not None:
                name_matched=True
                payload=named[2] if named[2] is not None else (named[1]() if callable(named[1]) else named[1])
                return payload,named[0]
            # The captured resources cannot resolve this link. Let the caller
            # use its embedded payload or report which name is missing.
            raise ValueError('Unsupported unresolved Krita pattern name: '+name)
        def pattern_filename_matches(keys):
            # KoResource::filename() retains the path below the type folder.
            # A root filename also has priority over nested basename aliases.
            exact=[]
            for key in keys:
                if (key==filename or key.startswith('patterns/') and key[len('patterns/'):]==filename
                        or _registered_filename(pattern_external.get(key)) == filename):
                    exact.append(key)
            return exact

        def prefer_pattern_display_name(candidates):
            if not name or len(candidates) < 2:
                return candidates
            named = []
            for key, payload in candidates:
                filename = PurePosixPath(key).name
                suffix = PurePosixPath(filename).suffix.lower()
                if suffix == '.pat':
                    display_name = _valid_pat_header_name(payload, len(payload), filename)
                elif suffix in ('.png', '.bmp', '.tif', '.tiff', '.jpg', '.jpeg'):
                    display_name = filename
                else:
                    continue
                if display_name == name:
                    named.append((key, payload))
            return named or candidates

        if brush and md5:
            selected = external_match(filename, md5, 'brushes', name)
            if selected is not None:
                payload, selected_name = selected
                if resolved_brush:
                    return payload, selected_name
                if PurePosixPath(selected_name).suffix.lower() != PurePosixPath(filename).suffix.lower():
                    raise ValueError('Krita brush checksum resolves to a different resource format: '+selected_name)
                return payload

        # Keep an exact resolved reference binding through the later basename
        # lookup, otherwise a valid MD5 selection could become ambiguous again.
        bound = [(value, reference_resource_names.get(key, key)) for key, value in reference_resources.items() if (key == filename or PurePosixPath(key).name == PurePosixPath(filename).name) and (not pattern or 'patterns' in reference_resource_types.get(key,set())) and (not brush or reference_resource_types[key] & {None, 'brushes'})]
        if bound:
            if pattern:
                exact=set(pattern_filename_matches(name for _,name in bound))
                if exact:
                    bound=[(value,key) for value,key in bound if key in exact]
                bound = [(payload, key) for key, payload in prefer_pattern_display_name(
                    [(key, payload) for payload, key in bound]
                )]
            if any(value != bound[0][0] for value, _ in bound):
                raise ValueError('Ambiguous Krita resource reference: '+filename)
            return bound[0] if pattern or resolved_brush else bound[0][0]
        pool = dict(resources)
        if brush:
            for key in list(pool):
                types = reference_resource_types.get(key)
                if (types is not None and not types & {None, 'brushes'}) or (
                        types is None and not in_namespace(key, 'brushes')) or (
                        isinstance(pool[key], _ArchiveResource) and pool[key].current_version is not None):
                    pool.pop(key)
        if pattern:
            for key,types in reference_resource_types.items():
                if 'patterns' not in types:pool.pop(key,None)
            for key,value in list(pool.items()):
                parts=PurePosixPath(key).parts
                if parts and ((len(parts)>1 and parts[0].lower()!='patterns' and 'patterns' not in reference_resource_types.get(key,set())) or (len(parts)==1 and (key in archive_external or isinstance(value,_ArchiveResource)) and key not in reference_resource_types)):
                    pool.pop(key,None)
            for key, value in pattern_external.items(): pool.setdefault(key, value)
            pool = {
                key: value for key, value in pool.items()
                if not (isinstance(value, _ArchiveResource) and value.current_version is not None)
            }
        matching_keys=pattern_filename_matches(pool) if pattern else []
        if brush:
            matching_keys = [key for key, source in pool.items()
                             if key in (filename, 'brushes/' + filename) or _registered_filename(source) == filename]
            matching_keys.sort(key=lambda key: _registered_filename(pool[key]) is None and key not in (filename, 'brushes/' + filename))
        if not matching_keys:
            matching_keys=[key for key in pool if _registered_filename(pool[key]) is None
                           and (key==filename or PurePosixPath(key).name==PurePosixPath(filename).name)]
        matches=[(key,pool[key]() if callable(pool[key]) else pool[key]) for key in matching_keys]
        if pattern:
            matches = [(key, payload) for key, payload in matches
                       if not _unreadable_registered_png(pool[key], payload)]
        if not filename or not matches:
            raise ValueError('Missing Krita resource: '+filename)
        if all(_registered_filename(pool[key]) is not None for key, _ in matches) and any(
                _profile_resource_name(pool[key]) is not None for key, _ in matches):
            matches.sort(key=lambda item: _resource_penalty(pool[item[0]], filename, name))
        elif pattern:
            matches = prefer_pattern_display_name(matches)
        if (not all(_registered_filename(pool[key]) is not None for key, _ in matches)
                and any(value != matches[0][1] for _, value in matches)):
            raise ValueError('Ambiguous Krita resource: '+filename)
        return (matches[0][1], matches[0][0]) if pattern or resolved_brush else matches[0][1]
    def with_resource_notes(result):
        # Krita uses the supplied checksum to look up an installed resource, but
        # loads embedded bytes if lookup fails, even when their checksum differs.
        if checksum_mismatches:
            detail='Embedded resource checksum differs from its reference; captured bytes were used: '+', '.join(sorted(set(checksum_mismatches)))
            if not any(n.get('feature')=='resourceChecksum' and n.get('detail')==detail for n in result.get('compatibility',[])):
                result.setdefault('compatibility',[]).append(compatibility('resourceChecksum',detail))
                result.setdefault('warnings',[]).append('resourceChecksum: '+detail)
        return result
    if engine == 'tangentnormal':
        if depth and _tangent_source_action(root)=='2':
            raise ValueError('Tangent Wash requires a root brush')
        from native_timing195 import _native_bool
        source_action = _SOURCE_SCOPE.get()[1]
        native_root = depth == 0 and _allow_texture_material
        if native_root and params.get('brush_definition'):
            brush_node = next(node for node in root.findall('param') if node.get('name') == 'brush_definition')
            definition = xml(_qt_guard_text(brush_node))
            filename = definition.get('filename', '')
            if definition.get('type') == 'gbr_brush' and filename.lower().endswith('.gih'):
                pipe = gih(resource(filename, brush=True, md5=definition.get('md5sum', '').lower(), name=definition.get('name', '')), preserve_color=True)
                application = brush_application(definition, pipe['frames'], resource_has_color=pipe.get('resourceHasColor'))
                del pipe
                if application in (1, 2, 3):
                    from native_ignored_options import strip_unused_native_flow
                    from native_mask190 import png_preset
                    flags = ('EraserMode', 'Krita/erase', 'Texture/Pattern/Enabled', 'MaskingBrush/Enabled',
                             'PaintOpSettings/isAirbrushing', 'AirbrushOption/isAirbrushing', 'PressureRatio',
                             'PressureSoftness', 'PressureSharpness', 'PressureDarken', 'PressureGradient',
                             'Pressureh', 'Pressures', 'Pressurev', 'PressureLightnessStrength')
                    captured = {node.get('name'): _qt_guard_text(node) for node in root.findall('param')
                                if node.get('name') in (*flags, 'CompositeOp', 'ColorSource/Type')}
                    if (captured.get('CompositeOp', 'normal') != 'normal'
                            or captured.get('ColorSource/Type', 'plain') != 'plain'
                            or any(_native_bool(captured, key) for key in flags)):
                        raise ValueError('Tangent color GIH requires ordinary compositing')
                    # Reuse the native GIH selector and frame packing. The
                    # normal contributes solid color only for Lightness.
                    root.set('paintopid', 'paintbrush')
                    for node in list(root):
                        if node.get('name') in ('paintop', 'PaintOpAction'):
                            root.remove(node)
                    ET.SubElement(root, 'param', name='PaintOpAction').text = '1'
                    # Tangent paintAt updates painter opacity; it never applies its Flow option.
                    strip_unused_native_flow(root)
                    ET.SubElement(root, 'param', name='FlowUseCurve').text = 'false'
                    ET.SubElement(root, 'param', name='FlowValue').text = '1'
                    token = _SOURCE_SCOPE.set(('paintbrush', '1'))
                    try:
                        result = _preset_impl(png_preset(root), name, catalog, external,
                                              _default_input_policy=_default_input_policy)
                    finally:
                        _SOURCE_SCOPE.reset(token)
                    tangent_descriptor = result['descriptor']
                    tip = tangent_descriptor['tip']
                    pigment = (tip.get('material', {}).get('kind') == 'lightness' if application == 2
                               else ('planes' if application == 1 else 'gradient') in tip.get('color', {}))
                    rendering = tangent_descriptor['behavior']['rendering']
                    if (not pigment
                            or rendering.get('accumulation') != 'directOver'
                            or any(note['status'] == 'unsupported' for note in result['compatibility'])):
                        raise ValueError('Unsupported Tangent color GIH dab policy')
                    result['compatibility'] = [note for note in result['compatibility']
                                               if note['feature'] != 'kritaEngine']
                    if application == 2:
                        from krita_tangent_normal import tangent_options
                        normal = tangent_options(params)
                        tangent_descriptor['tangentNormal'] = normal
                        tangent_descriptor['version'] = 216 if normal['direction'] == 'rotation' else max(56, tangent_descriptor['version'])
                        detail = 'The selected Lightness frame adjusts the generated normal and supplies dab alpha and geometry.'
                    else:
                        detail = 'The selected ImageStamp RGB or mapped Gradient supplies the dab color.'
                    if source_action != '1':
                        from tangent_wash136 import tangent_wash136_scope
                        tangent_descriptor['version'] = 273
                        # ImageStamp and Gradient supply their own RGB. Keep Tangent Wash compositing.
                        tangent_descriptor.setdefault('tangentNormal', {
                            'version': 1, 'direction': 'tilt', 'channels': [0, 2, 4],
                            'elevationSensitivity': 1, 'mix': .5,
                        })['alphaDarken'] = 'creamy'
                        rendering['accumulation'] = 'alphaDarken'
                        if not tangent_wash136_scope(tangent_descriptor):
                            raise ValueError('Unsupported Tangent color Wash dab policy')
                    note = compatibility('tangentColorGih', detail + ' Source filtering and ICC may differ.')
                    result['compatibility'].append(note)
                    result['warnings'] = [n['feature'] + ': ' + n['detail'] for n in result['compatibility']
                                          if n['status'] != 'supported']
                    result['descriptor'] = finalize_identity(tangent_descriptor, data)
                    result['preview'] = author_preview
                    return with_resource_notes(result)
        from krita_tangent_normal import tangent_normal_preset
        return with_resource_notes(tangent_normal_preset(data,root,params,name,catalog,external,source_clock=adapter_source_clock))
    if engine == 'mypaintbrush':
        from mypaint_import import mypaint_preset
        from native_timing195 import _native_bool
        if not TIMING195.get() and any(_native_bool(params,k) and not clock_enabled(params,k) for k in ('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')):raise ValueError('Unsupported MyPaint timer boolean')
        timer177=clock_enabled(params, 'PaintOpSettings/isAirbrushing')
        if clock_enabled(params, 'AirbrushOption/isAirbrushing')and not timer177:raise ValueError('Unsupported MyPaint composite/timing mode')
        if timer177 and(depth or not _allow_texture_material):raise ValueError('MyPaint177 requires root genuine KPP')
        # Missing JSON uses libmypaint's native defaults, including its default
        # pressure-opacity mapping. The runtime already initializes that kernel.
        mypaint_json=params.get('MyPaint/json', '')
        defaults_reason = None
        if 'MyPaint/json' not in params:
            defaults_reason = 'Missing MyPaint JSON'
        elif not mypaint_json.partition('\0')[0].strip(' \t\n\r'):
            # libmypaint returns false before touching the initialized brush.
            defaults_reason = 'Empty MyPaint JSON'
        if defaults_reason:
            mypaint_json = '{"version":3,"settings":{}}'
        erase_node=next((p for p in root.findall('param') if p.get('name')=='EraserMode'),None)
        reset_eraser=_native_bool({'value':_qt_guard_text(erase_node) if erase_node is not None else 'false'},'value')
        composite=params.get('CompositeOp','normal')
        # KisMyPaintSurface only reads the external operator for COMPOSITE_ERASE.
        # It calculates each pixel itself and writes with its own COPY painter.
        external_erase=reset_eraser or composite=='erase'
        result=mypaint_preset(
            mypaint_json.encode('utf-8'),name,catalog,data,external_erase,
            surface_policy='krita-legacy-v1',embedded=True,
            native_host_clock=_default_input_policy==DEFAULT_NATIVE_INPUT_POLICY or TIMING195.get(),
        )
        if not external_erase and composite!='normal':
            result['compatibility'].append(compatibility('mypaintSurfaceComposite','Krita MyPaint uses its own surface compositing for this external operator. The preset retains its native surface blending and timer.', 'supported'))
        if depth:
            result['descriptor']['mypaint'].pop('inputPolicy')
            result['descriptor']['mypaint'].pop('opacityPolicy')
            result['sourceDefaults']['opacity']=1
        if defaults_reason:
            detail = defaults_reason + ' uses pinned libmypaint defaults, including its initial pressure-opacity mapping.'
            result['compatibility'].append(compatibility('mypaintDefaults', detail))
            result['warnings'].append('mypaintDefaults: ' + detail)
        if timer177:
            if external_erase and not re.fullmatch(r'[ \t\r\n\v\f]*[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?[ \t\r\n\v\f]*',params.get('PaintOpSettings/rate','20')):
                raise ValueError('Unsupported MyPaint256 Qt host rate encoding')
            from mypaint_timer177 import apply_kpp_mypaint_timer177
            result=apply_kpp_mypaint_timer177(result,params,depth=depth)
        if external_erase and timer177 and not depth and result['descriptor']['version']==177:
            result['descriptor']['version']=256
            result['descriptor']['mypaint']['kritaEraseResetBase']=reset_eraser
            result['descriptor']['behavior']['timing']['ignoreDistanceSpacing']=_native_bool(params,'PaintOpSettings/ignoreSpacing')
            result['compatibility'].append(compatibility('mypaintExternalErase256','Krita external erase applies at each timed MyPaint dab; surface raster, timing jitter and colour-space rounding remain approximate.'))
            result['warnings'].append('mypaintExternalErase256: Native surface raster, timing jitter and colour-space rounding remain approximate.')
        if external_erase and not depth and TIMING195.get():
            result['descriptor']['mypaint'].update(
                surfacePolicy='krita-legacy-v1', kritaEraseResetBase=reset_eraser,
            )
        elif external_erase and not depth and not timer177 and result['descriptor']['version'] in (55,156):
            # The same legacy callback ignores paint_mode and applies external erase
            # for both movement and libmypaint's internal dabs_per_second.
            result['descriptor']['mypaint'].pop('surfacePolicy',None)
            result['descriptor']['version']=255
            result['descriptor']['mypaint']['kritaEraseResetBase']=reset_eraser
            result['compatibility'].append(compatibility('mypaintExternalErase255','Krita external erase is applied at each MyPaint dab; surface raster and native colour-space rounding remain approximate.'))
            result['warnings'].append('mypaintExternalErase255: Native surface raster and colour-space rounding remain approximate.')
        elif external_erase and depth:
            raise ValueError('Nested MyPaint external erase requires a supported surface compositor')
        elif not depth and not timer177 and result['descriptor']['version']==55 and 'timing' not in result['descriptor']['behavior']:
            result['descriptor']['version']=244
        if not depth:
            from mypaint_sampling257 import apply_krita_sampling
            apply_krita_sampling(result['descriptor'],result['compatibility'])
            if 'kritaSampling' in result['descriptor']['mypaint']:
                note=result['compatibility'][-1]
                result['warnings'].append(note['feature']+': '+note['detail'])
        result['name']=root.get('name')or result['name']
        result['descriptor']=finalize_identity(result['descriptor'],data)
        return with_resource_notes(result)
    if engine == 'duplicate':
        from krita_clone import clone_preset
        return with_resource_notes(clone_preset(data,root,params,name,catalog,external,allow_reset=depth==0 and _allow_texture_material and _SOURCE_SCOPE.get() is not None and _SOURCE_SCOPE.get()[0]=='duplicate',source_clock=adapter_source_clock))
    if engine == 'filter':
        from krita_filter import filter_preset
        return with_resource_notes(filter_preset(data,root,params,name,catalog,external,resolve_pattern=resource,filter_resources=resources))
    if engine == 'deformbrush':
        from krita_deform import deform_preset
        return with_resource_notes(deform_preset(data,root,params,name,catalog,external,source_clock=adapter_source_clock,root_brush=depth==0,native_clock=_default_input_policy==DEFAULT_NATIVE_INPUT_POLICY,timed_input=depth==0 and _allow_texture_material and (inherited_timed_input or _default_input_policy==DEFAULT_NATIVE_INPUT_POLICY)))
    if engine == 'dynabrush':
        if depth:raise ValueError('DynaDraw requires root preset')
        from krita_dyna import dyna_preset
        return with_resource_notes(dyna_preset(data,root,params,name,catalog,external))
    if engine == 'experimentbrush':
        if depth and numeric(params.get('Experiment/fillType'),0)==1:raise ValueError('Canvas Pattern158 requires root Experiment')
        from krita_experiment import experiment_preset
        result=experiment_preset(data,root,params,name,catalog,external)
        if depth:
            experiment=result['descriptor']
            if experiment['version']==292 or 'composite' in experiment['experiment'] or experiment['behavior']['rendering']['blendMode']!='normal':
                raise ValueError('Experiment Wash composition requires a root preset')
        return with_resource_notes(result)
    if engine == 'particlebrush':
        if enabled(params.get('MaskingBrush/Enabled')) and params.get('PaintOpAction','2')=='2':
            if depth:raise ValueError('Particle mask212 requires a root preset')
            from native_particle_mask212 import lower_particle_mask212
            return with_resource_notes(lower_particle_mask212(data,root,params,name,catalog,external))
        from krita_particle import particle_preset
        result=particle_preset(data,root,params,name,catalog,external,timed_input=depth==0 and _allow_texture_material and (inherited_timed_input or _default_input_policy==DEFAULT_NATIVE_INPUT_POLICY))
        if depth and result['descriptor']['version'] in (271,272,293):raise ValueError('Wide Particle and Particle Wash erase require a root preset')
        return with_resource_notes(result)
    if engine == 'gridbrush':
        from krita_grid import grid_preset
        result=grid_preset(data,root,params,name,catalog,external)
        if depth and result['descriptor']['version']==291:raise ValueError('Grid erase requires a root preset')
        return with_resource_notes(result)
    if engine == 'hatchingbrush':
        from krita_hatching import hatching_preset
        return with_resource_notes(hatching_preset(data,root,params,name,catalog,external,source_clock=adapter_source_clock))
    if engine == 'curvebrush':
        from krita_curve import curve_preset
        return with_resource_notes(curve_preset(data,root,params,name,catalog,external,source_clock=adapter_source_clock,root_brush=depth==0,timed_input=depth==0 and _allow_texture_material and (inherited_timed_input or _default_input_policy==DEFAULT_NATIVE_INPUT_POLICY)))
    if engine == 'hairybrush':
        if enabled(params.get('HairyInk/enabled'))and enabled(params.get('HairyInk/soak'))and(depth or not _allow_texture_material):raise ValueError('Bristle Soak139 requires genuine root native Bristle origin')
        from krita_bristle import bristle_preset
        return with_resource_notes(bristle_preset(data,root,params,name,catalog,external,_allow_initialization=depth==0 and _allow_texture_material,source_clock=adapter_source_clock))
    if engine in ('sketchbrush','spraybrush') and not COMPONENT194.get() and not any(clock_enabled(params, k)for k in ('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')):
        from native_sketch_spray194 import lower194
        return with_resource_notes(lower194(data,root,params,name,catalog,external,resource,source_clock=adapter_source_clock))
    if engine == 'sketchbrush':
        from krita_sketch import sketch_preset
        return with_resource_notes(sketch_preset(data,root,params,name,catalog,external,resource,source_clock=adapter_source_clock,timed_input=depth==0 and _allow_texture_material and (inherited_timed_input or _default_input_policy==DEFAULT_NATIVE_INPUT_POLICY)))
    if engine == 'spraybrush':
        from krita_spray import spray_preset
        return with_resource_notes(spray_preset(data,root,params,name,catalog,external,resource))
    if engine == 'roundmarker':
        from krita_round import roundmarker_preset
        return with_resource_notes(roundmarker_preset(data, root, params, name))
    from filter_mask192 import FILTER192
    definition = xml(params.get('brush_definition', ''))
    warnings = []
    notes = [compatibility('kritaEngine', 'Krita '+engine+' settings translated to Grafetto; vendor pixel equivalence is not claimed.')]
    if null_texture:notes.append(compatibility('nullTexture','Krita disables the empty texture identity before resource lookup; orphaned embedded bytes are ignored.','supported'))
    if source_clock_only:notes.append(compatibility('sourceClock','Time sensors use the author-recorded stroke clock without enabling an airbrush timer.','supported'))
    d = descriptor(data, '')
    d['version']=27
    child_drawing_angle=None
    source_size=None
    wide_random234=False
    source_metric=None
    empty_spacing_metric=None
    alignment_frames_equal=False
    application=0
    softness_value=1
    softness_controls=[]
    lightness_controls=[]
    gaussian_softness_noop=False
    radial_aa297=False
    radial_aa196=False
    radial_aa199=False
    kind = definition.get('type')
    thin_ratio=False
    if kind == 'auto_brush':
        generator = definition.find('MaskGenerator')
        if generator is None:
            generator = ET.Element('MaskGenerator')
            notes.append(compatibility('autoGeneratorFallback',
                'Missing MaskGenerator uses the native factory defaults.', 'supported'))
        source_size=auto_generator_diameter(generator,1)
        if source_size<0 or source_size>10000:
            # Krita accepts these values; the engine's source/default geometry
            # is bounded and silently clamping would change their behaviour.
            raise ValueError('Auto-generator diameter outside supported 0..10000')
        if legacy_radius_generator(generator):
            notes.append(compatibility('legacyRadius','Krita 2.2 "radius" attribute is the generator diameter and takes precedence over "diameter". Bounded German-locale decimal and grouping syntax is handled after the C-decimal path; other parsing and native output remain qualified.','supported'))
        shape_attribute = generator.get('type', 'circle')
        shape = 'circle' if shape_attribute == 'circle' else 'rect'
        generator_id = generator.get('id', 'default')
        if shape_attribute not in ('circle', 'rect', 'rct') or generator_id not in ('default', 'soft', 'gauss'):
            notes.append(compatibility('autoGeneratorFallback',
                f'Auto-generator ID {generator_id!r}, shape {shape_attribute!r}: '
                'unknown IDs use Gaussian, and unknown shapes use a rectangle in the pinned Krita preset factory.'))
        if generator_id not in ('default', 'soft', 'gauss'):
            generator_id = 'gauss'
        authored_ratio = dom_double(generator.get('ratio', '1.0'), 0)

    empty_auto_tip = kind == 'auto_brush' and authored_ratio == 0
    if empty_auto_tip:
        from native_timing195 import _native_bool
        source_engine = (_SOURCE_SCOPE.get() or ('',))[0]
        pixel_source = _allow_texture_material and source_engine == 'paintbrush'
        alpha_adapter = not _allow_texture_material and source_engine in ('duplicate', 'tangentnormal')
        sharpness_checked = _native_bool(params, 'PressureSharpness')
        # Tangent has a one-pixel Sharpness line path that bypasses the mask.
        sharpness_can_bypass_mask = sharpness_checked and (
            source_engine == 'tangentnormal' or _native_bool(params, 'Sharpness/alignoutline'))
        # All defined modes preserve zero alpha. Height and Linear Height
        # divide by the inverse of strength capped at .99, so zero stays zero.
        # Undefined modes hit KisTextureProperties::apply's default return.
        if (depth or not (pixel_source or alpha_adapter)
                or source_size == 0 or params.get('CompositeOp', 'normal') not in ('normal', 'erase')
                or sharpness_can_bypass_mask
                or _native_bool(params, 'MaskingBrush/Enabled')):
            raise ValueError('Unsupported empty Krita auto-generator (ratio=0)')
        # The native mask remains transparent at every scale. Use the ordinary
        # bitmap coverage path so resizing does not turn it into a visible tip.
        d['tip'] = {'kind':'bitmap','hardness':1,'aspect':1,'angle':0,'rotation':'fixed',
                    'mask':catalog.asset(Image.new('L', (2, 2)), warnings)}
        spikes = qt_text_int(generator.get('spikes', '2'), narrow=False)
        # The auto-brush constructor starts at integral dimensions of at
        # least one pixel and passes them through an identity image transform.
        native_width = max(1, int(source_size))
        native_height = 1 if spikes == 2 else native_width
        empty_spacing_metric = (native_width, native_height)
        notes.append(compatibility('autoGeneratorEmpty',
            'Krita ratio=0 produces a permanently transparent tip and retains the nominal size.'))
    elif kind == 'auto_brush':
        # KisAutoBrushFactory reads circle literally and uses the rectangle
        # model for any other value. Its default/soft ID checks precede Gaussian.
        horizontal_fade = dom_double(generator.get('hfade', '0.0'), 0)
        vertical_fade = dom_double(generator.get('vfade', '0.0'), 0)
        hardness = clamp((horizontal_fade + vertical_fade) / 2)
        if math.isfinite(authored_ratio) and 0<authored_ratio<.01:
            raise ValueError('Thin auto-mask ratio below Krita UI minimum')
        if math.isfinite(authored_ratio) and .01<=authored_ratio<.0625:
            ratio=authored_ratio;thin_ratio=True
        else:ratio=clamp(authored_ratio,0.0625,1)
        d['tip'] = {'kind':'round','hardness':hardness,'aspect':1/ratio,'angle':0,'rotation':'fixed'}
        spikes = qt_text_int(generator.get('spikes', '2'), narrow=False)
        if spikes < 2 and authored_ratio == 1:
            # Scalar generators fold only for spikes > 2. At ratio one the
            # otherwise-different native allocation is also square for two.
            spikes = 2
            notes.append(compatibility('autoSpikeCount',
                'Krita spike counts below two use unfolded scalar profiles. '
                'At ratio one the square allocation matches two spikes.'))
        elif not 2 <= spikes <= 20:
            # The native editor authors 2..20. Out-of-range XML can still
            # reach the native generator with a different allocation/fold.
            notes.append(compatibility('autoSpikeCount',
                'Authored spike count is outside Krita’s editor range of 2–20. '
                'Exact mask allocation and folding are unavailable for this preset.', 'unsupported'))
        # Both Soft generators size the lookup from max(width(), height()).
        curve_diameter = max(source_size, source_size*authored_ratio) if spikes==2 else source_size
        spikes_supported=(engine=='paintbrush'or (COMPONENT193.get()or COMPONENT194.get()))and math.isfinite(spikes)and spikes==int(spikes)and 3<=spikes<=20
        noise_density = dom_double(definition.get('density', '1.0'), 0)
        noise_randomness = dom_double(definition.get('randomness', '0.0'), 0)
        if noise_density < 0 or noise_density > 1:
            # The native density gate compares with a normalized random draw.
            notes.append(compatibility(
                'autoDensityBounds',
                'Out-of-range Krita density always rejects or always retains coverage. '
                'Native random draw ordering is not reproduced.',
            ))
            noise_density = clamp(noise_density, 0, 1)
        if (engine == 'paintbrush' or COMPONENT193.get() or COMPONENT194.get()) and not 0 <= noise_randomness <= 1:
            raise ValueError('Auto-mask randomness outside 0..1')
        noise_active=noise_density!=1 or noise_randomness!=0
        noise_supported=(engine=='paintbrush'or (COMPONENT193.get()or COMPONENT194.get()))
        noise_representable=not noise_active or noise_supported
        gaussian=generator_id=='gauss' and shape=='circle' and(spikes==2 or spikes_supported)
        gaussian_softness_noop=generator_id=='gauss'and (engine=='paintbrush'or (COMPONENT193.get()or COMPONENT194.get()))and enabled(params.get('PressureSoftness'))
        generator_antialias = bool(qt_text_int(generator.get('antialiasEdges', '0'), narrow=False))
        gaussian_aa = generator_antialias
        hf, vf = horizontal_fade, vertical_fade
        valid_fade=all(math.isfinite(v) and 0<=v<=1 for v in (hf,vf))
        native_fade=1-(hf+vf)/2 if valid_fade else math.nan
        if native_fade==0: native_fade=1e-6
        elif native_fade==1: native_fade=1-1e-6
        representable_fade=valid_fade and 1e-6<=native_fade<=1-1e-6
        hard_gaussian=hf==1 and vf==1
        procedural_gaussian=(gaussian and (engine=='paintbrush'or (COMPONENT193.get()or COMPONENT194.get())) and(ratio==1 or spikes_supported)
            and (gaussian_aa or representable_fade) and noise_representable)
        if procedural_gaussian:
            # Existing immutable Gaussian program/frame remains the round path.
            d['tip']['kind']='round'
            d['tip']['profile']={'kind':'gaussian','fade':clamp(1-hardness,1e-6,1-1e-6) if gaussian_aa else native_fade,'antialias':gaussian_aa}
            if not gaussian_aa: d['version']=29 if hard_gaussian else 30
            d['tip']['hardness']=1
            notes.append(compatibility('gaussianProcedural','Erf radial parameters retained with native AA flag; enabled AA uses scale-aware1px fringe/U8 stencil, disabled AA uses one native radial sample without a bitmap halo. GPU erf precision, subpixel placement and scalar/SIMD rounding require comparison.'))
        elif gaussian:
            mask=gaussian_circle(hf, vf, source_size, generator_antialias)
            d['tip']['kind']='bitmap';d['tip']['hardness']=1;d['tip']['mask']=catalog.asset(mask,warnings)
            notes.append(compatibility('gaussianGenerator','Gaussian erf radial profile retained in a static 256px tip; Krita regenerates scale-dependent edge antialiasing and subpixel masks per dab.'))
        # Existing radial lookup and spike shader also support the antialiased
        # circular root Pixel shape. Keep these combinations narrow: no masking
        # child, dynamic softness or threshold; the spiked variant excludes noise.
        radial_aa196=(engine=='paintbrush' and depth==0 and shape=='circle' and spikes_supported
            and generator_antialias and not noise_active
            and not enabled(params.get('MaskingBrush/Enabled'))
            and not enabled(params.get('PressureSoftness')) and not enabled(params.get('PressureSharpness'))
            and params.get('CompositeOp','normal')=='normal' and params.get('PaintOpAction','1')!='2'
            and not enabled(params.get('Texture/Pattern/Enabled'))
            and not clock_enabled(params,'PaintOpSettings/isAirbrushing'))
        radial_aa199=(engine=='paintbrush' and (_allow_texture_material or CLONE_RADIAL200.get()) and not COMPONENT190.get() and depth==0 and shape=='circle' and spikes==2
            and generator_antialias and (not noise_active or not CLONE_RADIAL200.get())
            and not enabled(params.get('MaskingBrush/Enabled'))
            and not enabled(params.get('PressureSoftness')) and not enabled(params.get('PressureSharpness'))
            and params.get('CompositeOp','normal') in ('normal','erase')
            and not enabled(params.get('Texture/Pattern/Enabled'))
            and not clock_enabled(params,'PaintOpSettings/isAirbrushing'))
        radial_aa297=(engine=='paintbrush' and depth==0 and _allow_texture_material and not COMPONENT190.get()
            and generator_id=='soft' and shape=='circle' and (spikes==2 or spikes_supported)
            and generator_antialias
            and (enabled(params.get('PressureSoftness')) or (spikes_supported and noise_active))
            and not any(enabled(params.get(key)) for key in ('MaskingBrush/Enabled','PressureSharpness','Texture/Pattern/Enabled'))
            and params.get('CompositeOp','normal') in ('normal','erase')
            and not clock_enabled(params,'PaintOpSettings/isAirbrushing'))
        soft=(generator_id=='soft' and shape=='circle' and(spikes==2 or spikes_supported)
              and ((FILTER192.get()or MASK_RADIAL190.get() or (COMPONENT193.get()or COMPONENT194.get()))or radial_aa196 or radial_aa199 or radial_aa297 or not generator_antialias) and noise_representable)
        if soft:
            curve=generator.get('softness_curve') or '0,1;1,0'
            # Missing checkable Softness means unchecked in native Krita.
            # Checked Pixel Softness uses its own affine basis capability.
            procedural_soft=((engine=='colorsmudge' or not enabled(params.get('PressureSoftness')))
                             and not enabled(params.get('PressureSharpness')))
            dynamic_soft=False
            if (engine=='paintbrush'or (COMPONENT193.get()or COMPONENT194.get()))and enabled(params.get('PressureSoftness'))and not enabled(params.get('PressureSharpness')):
                softness_value=numeric(params.get('SoftnessValue'),1)
                if not math.isfinite(softness_value)or not 0<=softness_value<=1:raise ValueError('Native Softness value outside0..1')
                dynamic_soft=True
                if enabled(params.get('SoftnessUseCurve','true')):
                    start=len(notes);softness_controls=size_like_controls(params,'Softness',notes,allow_time=timed_input)
                    dynamic_soft=bool(softness_controls)and not any(n['status']=='unsupported'for n in notes[start:])
            if dynamic_soft:
                from softness_curve import compile_softness_basis
                basis=compile_softness_basis(curve,curve_diameter)
                payload=basis['payload'];side=4
                while side*side<len(payload):side*=2
                lookup=catalog.asset(Image.frombytes('L',(side,side),payload+bytes(side*side-len(payload))),warnings,grain=True)
                d['tip']['kind']='procedural';d['tip']['hardness']=1
                d['tip']['profile']={'kind':'radialCurveSoftness','lookup':lookup,'resolution':basis['resolution'],'encoding':basis['encoding'],'minimum':basis['minimum'],'span':basis['span'],'antialias':radial_aa297}
                d['version']=max(d['version'],68)
                notes.append(compatibility('radialCurveSoftness','Native interior-knot softness retained in a bounded affine basis; mix and clamp precede radial interpolation. GPU rounding remains approximate.','supported'))
            elif procedural_soft:
                d['tip']['kind']='procedural';d['tip']['hardness']=1
                d['tip']['profile']=radial_curve_lookup(curve,curve_diameter,catalog,warnings)
                if (FILTER192.get()or MASK_RADIAL190.get() or (COMPONENT193.get()or COMPONENT194.get()) or radial_aa196 or radial_aa199 or radial_aa297):d['tip']['profile']['antialias']=generator_antialias
                d['version']=196 if radial_aa196 else 199 if radial_aa199 else 31
                notes.append(compatibility('radialCurveProfile','Native authored-diameter4x R+2 squared-radius LUT retained as packed UNORM32BE before mask quantization; physical geometry remains independent. GPU precision/subpixel and scalar/SIMD rounding require native comparison.'))
            else:
                mask=soft_circle(curve,curve_diameter)
                d['tip']['kind']='bitmap';d['tip']['hardness']=1;d['tip']['mask']=catalog.asset(mask,warnings)
                notes.append(compatibility('softCurveGenerator','Static256px source curve fallback; active softness or threshold combinations are outside radialCurve capability.','unsupported'))
            if engine!='colorsmudge' and enabled(params.get('PressureSoftness'))and not dynamic_soft:
                notes.append(compatibility('softnessDynamics','Native softness transforms interior curve knots per dab; static base curve retained.','unsupported'))
        if (generator_id != 'default' and not gaussian and not soft) or (spikes!=2 and not spikes_supported) or(noise_active and not noise_supported):
            notes.append(compatibility('autoBrush','Gaussian/curve generator, spikes, randomness and density are not reproduced.','unsupported'))
        default_generator=generator_id=='default'
        softness_checked=engine!='colorsmudge' and enabled(params.get('PressureSoftness'))
        constant_softness=(not softness_checked or
            (not enabled(params.get('SoftnessUseCurve','true')) and numeric(params.get('SoftnessValue'),1)==1))
        softness_supported=constant_softness
        if default_generator and (engine=='paintbrush'or (COMPONENT193.get()or COMPONENT194.get())) and softness_checked:
            softness_value=numeric(params.get('SoftnessValue'),1)
            if not math.isfinite(softness_value) or not 0<=softness_value<=1:
                raise ValueError('Native Softness value outside0..1')
            softness_supported=True
            if enabled(params.get('SoftnessUseCurve','true')):
                start=len(notes)
                softness_controls=size_like_controls(params,'Softness',notes,allow_time=timed_input)
                softness_supported=bool(softness_controls) and not any(n['status']=='unsupported'for n in notes[start:])
        standard=(default_generator and shape in ('circle','rect') and(spikes==2 or spikes_supported)
            and noise_representable and softness_supported)
        if standard:
            horizontal = horizontal_fade
            vertical = vertical_fade
            if not 0<=horizontal<=1 or not 0<=vertical<=1:
                raise ValueError('Native standard mask fade outside0..1')
            d['tip'].pop('mask',None)
            d['tip']['kind']='procedural'
            d['tip']['profile']={'kind':'standard','shape':'ellipse' if shape=='circle' else 'rectangle',
                'horizontalFade':horizontal,'verticalFade':vertical,'antialias':generator_antialias}
            notes.append(compatibility('standardMaskProfile','Independent axial fade and physical-size U8 scalar1/3/6 antialias sampling retained; scalar/SIMD rounding and undefined hard-circle boundary require comparison.'))
        elif default_generator:
            notes.append(compatibility('standardMaskProfile','Dynamic/nonunit softness, spikes, per-pixel density or randomness remain unsupported; legacy mask approximation retained.','unsupported'))
        if shape=='rect' and not standard:
            mask=Image.new('L',(256,256),255)
            d['tip']['kind']='bitmap';d['tip']['mask']=catalog.asset(mask,warnings)
        rectangle_profile=None
        new_gaussian=((engine=='paintbrush'or (COMPONENT193.get()or COMPONENT194.get()))and depth==0 and not enabled(params.get('MaskingBrush/Enabled'))and generator_id=='gauss'and(spikes==2 or spikes_supported)and noise_representable and valid_fade and(shape=='rect'or ratio!=1 and not spikes_supported))
        if new_gaussian:
            rectangle_profile={'kind':'gaussian2D','shape':'rectangle'if shape=='rect'else'ellipse','horizontalFade':hf,'verticalFade':vf,'antialias':gaussian_aa}
        new_curve=((engine=='paintbrush'or (COMPONENT193.get()or COMPONENT194.get()))and depth==0 and not enabled(params.get('MaskingBrush/Enabled'))and generator_id=='soft'and shape=='rect'and(spikes==2 or spikes_supported)and noise_representable and not enabled(params.get('PressureSharpness')))
        if new_curve:
            curve=generator.get('softness_curve') or '0,1;1,0'
            if not enabled(params.get('PressureSoftness')):
                rectangle_profile={**radial_curve_lookup(curve,curve_diameter,catalog,warnings,rectangle=True),'kind':'curveRectangle','antialias':generator_antialias}
            else:
                softness_value=numeric(params.get('SoftnessValue'),1)
                if not math.isfinite(softness_value)or not 0<=softness_value<=1:raise ValueError('Native Softness value outside0..1')
                start=len(notes)
                softness_controls=size_like_controls(params,'Softness',notes,allow_time=timed_input)if enabled(params.get('SoftnessUseCurve','true'))else[]
                if not any(n['status']=='unsupported'for n in notes[start:])and(not enabled(params.get('SoftnessUseCurve','true'))or softness_controls):
                    from softness_curve import compile_softness_basis
                    basis=compile_softness_basis(curve,curve_diameter,rectangle=True);payload=basis['payload'];side=4
                    while side*side<len(payload):side*=2
                    lookup=catalog.asset(Image.frombytes('L',(side,side),payload+bytes(side*side-len(payload))),warnings,grain=True)
                    rectangle_profile={'kind':'curveRectangleSoftness','lookup':lookup,'resolution':basis['resolution'],'encoding':basis['encoding'],'minimum':basis['minimum'],'span':basis['span'],'antialias':generator_antialias}
        if rectangle_profile:
            d['tip'].pop('mask',None);d['tip'].pop('maskBounds',None);d['tip']['kind']='procedural';d['tip']['hardness']=1;d['tip']['profile']=rectangle_profile
            d['version']=max(d['version'],{'gaussian2D':78,'curveRectangle':79,'curveRectangleSoftness':80}[rectangle_profile['kind']])
            notes[:]=[n for n in notes if n['feature']not in('autoBrush','gaussianGenerator')]
            notes.append(compatibility('autoRectangle','Separable Gaussian axes or complementary nearest-index curve products retained, with native 2D edge fade. GPU erf, curve and edge rounding may differ.','supported'))
        if spikes_supported and d['tip'].get('profile'):
            d['tip']['kind']='procedural';d['tip']['autoShape']={'version':1,'spikes':int(spikes)}
            d['version']=max(d['version'],71)
            notes.append(compatibility('autoSpikes','Native angular sector folding retains source ratio and independent square allocation. Scalar/GPU edge rounding may differ.','supported'))
        if noise_active and noise_supported and d['tip'].get('profile'):
            d['tip']['kind']='procedural';d['tip']['autoNoise']={'version':1,'density':noise_density,'randomness':noise_randomness}
            noise_revision=74
            if d['tip']['profile']['kind'] in ('gaussian2D','curveRectangle','curveRectangleSoftness'):
                native_component=COMPONENT190.get() or COMPONENT193.get() or COMPONENT194.get() or FILTER192.get()
                noise_revision=296 if d['tip'].get('autoShape') and not native_component else 98
            d['version']=max(d['version'],noise_revision)
            notes.append(compatibility('autoMaskNoise','Per-pixel attenuation and density use a captured-seed functional D16/R8 law on a canonical full-dab grid. Native random sequence and pixels differ.','supported'))
        if noise_active and noise_supported and not d['tip'].get('autoNoise'):notes.append(compatibility('autoMaskNoise','Per-pixel density/randomness are not implemented for this fallback generator.','unsupported'))
        if gaussian_softness_noop:notes.append(compatibility('gaussianSoftness','Native Gaussian generator stores but does not use Softness; saved controls do not affect the mask.','supported'))
        if enabled(definition.get('useAutoSpacing')):
            notes.append(compatibility('autoSpacing','Krita adaptive spacing coefficient retained; anisotropic axis metrics and spacing sensors require separate calibration.'))
    elif kind in ('gbr_brush', 'png_brush', 'svg_brush', 'abr_brush'):
        filename = definition.get('filename','')
        image_erase262=False
        material_gray=[]; gradient_gray=[];stamp_images=[];variable_gih_bounds=None;equal_gradient_gih125=False;unequal_gradient_gih126=False;unadjusted_mask=False;packed_image=False
        resolved_tip = None
        abr_image = None
        abr_pool = {}
        digest = definition.get('md5sum', '').lower()
        if kind == 'abr_brush':
            abr_pool = {**{key: value for key, value in external.items() if key.lower().endswith('.abr')}, **abr_external}
            if abr_pool and re.fullmatch(r'[0-9a-f]{32}', digest):
                from native_abr_samples import krita_abr_checksum_sample

                sample_name = PurePosixPath(filename).name
                for key, source in abr_pool.items():
                    raw = source() if callable(source) else source
                    try:
                        match = krita_abr_checksum_sample(raw, PurePosixPath(key).stem, digest, sample_name)
                    except ValueError:
                        continue
                    if match is None:
                        continue
                    matched_name, matched_image = match
                    if abr_image is None or matched_name == sample_name:
                        abr_image = matched_image
                    if matched_name == sample_name:
                        break
                if abr_image is not None:
                    notes.append(compatibility('abrNativeSample', 'Krita ABR sample resolved by Qt5 PNG MD5.'))
        if abr_image is None:
            try:
                resolved_tip = resource(filename, brush=True, md5=digest, name=definition.get('name', ''), resolved_brush=True)
            except ValueError as error:
                if kind != 'abr_brush' or not str(error).startswith('Missing Krita resource: '):
                    raise
        if resolved_tip is not None:
            payload, selected_name = resolved_tip
            suffix = PurePosixPath(selected_name).suffix.lower()
            if suffix in ('.gbr', '.gih', '.png', '.svg') and suffix != PurePosixPath(filename).suffix.lower():
                filename = selected_name
                kind = {'.gbr': 'gbr_brush', '.gih': 'gbr_brush', '.png': 'png_brush', '.svg': 'svg_brush'}[suffix]
        if resolved_tip is not None and filename.lower().endswith('.gih'):
            pipe=gih(payload,preserve_color=True)
            bristle_image_pipe = (
                _bristle_source_capture is not None
                and brush_application(definition, pipe['frames'], resource_has_color=pipe.get('resourceHasColor')) in (0, 1)
            )
            if bristle_image_pipe:
                # The Hairy constructor samples the current pipe brush once.
                # It never calls prepareForSeqNo, so the index stays at zero.
                pipe = {**pipe, 'mode': 'constant', 'frames': pipe['frames'][:1]}
                for key in ('rankZeroDemotion', 'overwrittenAngular', 'nativePipeCells'):
                    pipe.pop(key, None)
                notes.append(compatibility(
                    'bristleGihInitialization',
                    'Bristle builds its hair population from the first GIH frame once. '
                    'Initial frame filtering and color-space rounding may differ.',
                    'approximate'))
            wide_random234=(pipe['mode']=='random' and len(pipe['frames'])>256 and
                engine=='paintbrush' and not depth and _allow_texture_material and not COMPONENT190.get()
                and _SOURCE_SCOPE.get() is not None and _SOURCE_SCOPE.get()[0]=='paintbrush')
            # sanitize() demotes rank-zero Angular to Constant but the
            # parasite keeps needsMovement. Reuse the existing functional
            # Angular gate with a single retained first frame, for plain root
            # alpha Pixel only. Freehand distance starts at the stroke origin.
            from native_timing195 import _native_bool
            rank_zero_angular=pipe.get('rankZeroDemotion',{}).get('declaredMode')=='angular'
            overwritten_angular=pipe.get('overwrittenAngular',False)
            needs_constant_gate=rank_zero_angular or overwritten_angular=='constant'
            restricted_flags=('MaskingBrush/Enabled','Texture/Pattern/Enabled','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing','EraserMode','Krita/erase')
            # getBool uses QVariant: nonempty values such as yes/no are true.
            # Do not fall back to a constant pipe after losing a mask or clock.
            if needs_constant_gate and engine=='paintbrush' and not depth and any(_native_bool(params,k) for k in restricted_flags):
                raise ValueError('Unsupported rank-zero Angular GIH with active mask, texture, timer or erase')
            rank_zero_gate=(needs_constant_gate and engine=='paintbrush' and not depth and _allow_texture_material
                and not pipe['coloured'] and not eraser and params.get('CompositeOp','normal')=='normal')
            if rank_zero_gate:
                pipe={**pipe,'mode':'dimensions','dimensions':[{'mode':'angular','rank':1},{'mode':'constant','rank':1}],'frames':pipe['frames'][:1]}
            from filter_mask192 import FILTER192,image_coverage192
            source_engine = (_SOURCE_SCOPE.get() or ('',))[0]
            alpha8_image_pipe = not depth and source_engine in ('duplicate', 'hatchingbrush')
            if FILTER192.get() or alpha8_image_pipe:
                native_application = brush_application(
                    definition, pipe['frames'], resource_has_color=pipe.get('resourceHasColor'))
                if FILTER192.get() and native_application not in (0, 1):
                    raise ValueError('Filter UI excludes HSL brush applications')
                if native_application == 1:
                    # These engines use the ImageStamp dab as an Alpha8
                    # selection. Indexed GBR contains inverse opaque gray.
                    pipe['frames'] = [
                        ImageChops.invert(frame) if frame.mode == 'L' else image_coverage192(frame)
                        for frame in pipe['frames']
                    ]
                    pipe['coloured'] = False
                    definition.set('brushApplication', '0')
                    definition.set('ColorAsMask', '1')
                    notes.append(compatibility(
                        'gihImageStampAlpha8',
                        'ImageStamp frames become selection coverage from gray times opacity. '
                        'Uses default sRGB and converts before resampling; native ICC and resampling order may differ.',
                        'approximate'))
            adjustment_active=any(frame.mode=='RGBA' for frame in pipe['frames'])
            application=brush_application(definition,pipe['frames'], resource_has_color=pipe.get('resourceHasColor'))
            if application==0 and adjustment_active:
                pipe['frames']=[alpha_mask_image(frame,definition) if frame.mode=='RGBA' else frame for frame in pipe['frames']]
            pixel_gbr_material = (engine == 'paintbrush' and not depth and _allow_texture_material
                                  and _SOURCE_SCOPE.get() is not None and _SOURCE_SCOPE.get()[0] == 'paintbrush')
            native_mask_pipe = COMPONENT190.get() and _masking_painter
            native_gbr_colour = (
                pixel_gbr_material or engine == 'colorsmudge' or COMPONENT194.get()
                or bristle_image_pipe or native_mask_pipe
            )
            if application == 1 and (engine == 'colorsmudge' or engine == 'paintbrush' and not eraser):
                if all(frame.mode == 'RGBA' for frame in pipe['frames']):
                    stamp_images = pipe['frames']
                elif native_gbr_colour:
                    # Krita loads indexed GBR as opaque gray, inverse to the
                    # file coverage. ImageStamp uses that image verbatim.
                    stamp_images = [
                        frame if frame.mode == 'RGBA' else ImageChops.invert(frame).convert('RGBA')
                        for frame in pipe['frames']
                    ]
            lightness_supported = native_gbr_colour or all(frame.mode == 'RGBA' for frame in pipe['frames'])
            if ((application == 2 and engine in ('paintbrush', 'colorsmudge') and lightness_supported)
                    or (application == 3 and engine in ('paintbrush', 'colorsmudge'))):
                planes = [
                    # Krita's indexed MASK uses its native opaque gray and
                    # skips KisColorfulBrush's image-only adjustment.
                    (ImageChops.invert(frame), Image.new('L', frame.size, 255))
                    if native_gbr_colour and frame.mode == 'L' else lightness_planes(frame, definition)
                    for frame in pipe['frames']
                ]
                if application==3:gradient_gray=[gray for gray,alpha in planes]
                else:material_gray=[gray for gray,alpha in planes]
                frames=[alpha for gray,alpha in planes]
            elif stamp_images:
                frames=[frame.getchannel('A') for frame in stamp_images]
            else:
                frames=[frame if frame.mode=='L' else image_coverage(frame,application) for frame in pipe['frames']]
            if _native_sampling_candidate is not None and pipe['mode']=='random'and 2<=len(frames)<=1024 and all(frame.mode=='L'for frame in pipe['frames'])and numeric(definition.get('BrightnessAdjustment'),0)==0 and numeric(definition.get('ContrastAdjustment'),0)==0 and numeric(definition.get('AdjustmentMidPoint'),127)==127 and not material_gray and not gradient_gray and not stamp_images and application==0 and len({frame.size for frame in frames})==1:
                candidates=[integer_image_sampling(frame,application,512)for frame in pipe['frames']]
                if all(candidates)and all(v==candidates[0]for v in candidates):_native_sampling_candidate.update({'width':frames[0].width,'height':frames[0].height})
            if _native_sampling_candidate is not None and depth and pipe['mode']in('constant','incremental','pressure','random'):
                _native_sampling_candidate['animatedAlpha184']=bool(application==0 and not pipe['coloured'] and all(frame.mode=='L'for frame in pipe['frames']) and 2<=len(frames)<=1024 and len({frame.size for frame in frames})==1 and all(max(frame.size)<=512 for frame in frames))
            unequal=len({frame.size for frame in frames})!=1
            alignment_frames_equal=not unequal
            unequal_lightness_gih124=bool(unequal and len(frames)>=2 and material_gray and application==2 and pipe['mode']!='constant'and _allow_texture_material and engine=='paintbrush'and not depth and not eraser)
            unequal_gradient_gih126=bool(unequal and len(frames)>=2 and gradient_gray and application==3 and pipe['mode']!='constant'and all(max(v.size)<=512 for v in pipe['frames'])and _allow_texture_material and engine=='paintbrush'and not depth and not eraser)
            if unequal:
                if not (COMPONENT193.get()or COMPONENT194.get())and(engine!='paintbrush' or material_gray and not unequal_lightness_gih124 or gradient_gray and not unequal_gradient_gih126 or (pipe['coloured'] and application!=0 and not stamp_images and not unequal_lightness_gih124 and not unequal_gradient_gih126)):
                    raise ValueError('Unequal GIH material/colour combination is unsupported')
                if any(max(frame.size)>2048 for frame in frames):raise ValueError('Unequal GIH original dimensions exceed 2048; resizing is forbidden')

            assets=[tip_asset(frame,catalog,warnings) for frame in frames]
            mask=frames[0]
            # The first frame defines the pipe's nominal source scale; do not
            # infer it from the padded, power-of-two asset.
            if _hatching_source_capture is not None and all(1<=v<=10000 for v in mask.size):
                _hatching_source_capture.update(width=mask.width,height=mask.height)
            d['tip']['mask'],d['tip']['maskBounds']=assets[0]
            original_sensor_rgba119=bool(unequal and stamp_images and application==1 and len(stamp_images)==len(frames)and _allow_texture_material and engine=='paintbrush'and not depth and not eraser)
            original_sensor_rgba121=bool(not unequal and len(frames)>=2 and stamp_images and application==1 and len(stamp_images)==len(frames)and all(max(v.size)<=2048 for v in pipe['frames'])and _allow_texture_material and engine=='paintbrush'and not depth and not eraser)
            equal_lightness_gih123=bool(not unequal and len(frames)>=2 and material_gray and application==2 and all(max(v.size)<=2048 for v in pipe['frames'])and _allow_texture_material and engine=='paintbrush'and not depth and not eraser)
            equal_gradient_gih125=bool(not unequal and len(frames)>=2 and gradient_gray and application==3 and all(max(v.size)<=512 for v in pipe['frames'])and _allow_texture_material and engine=='paintbrush'and not depth and not eraser)
            # Application is authoritative: an RGBA resource explicitly in
            # ALPHAMASK mode has already been converted to scalar coverage.
            hatching_sensor=(_hatching_source_capture is not None and engine=='paintbrush' and not depth and application==0)
            if not(FILTER192.get()or COMPONENT190.get() or (COMPONENT193.get()or COMPONENT194.get()))and pipe['mode']=='angular' and not hatching_sensor and (not _allow_texture_material or engine!='paintbrush' or depth or(application!=0 and not(original_sensor_rgba119 or original_sensor_rgba121 or equal_lightness_gih123 or unequal_lightness_gih124 or equal_gradient_gih125 or unequal_gradient_gih126))or not unequal and len({tuple(sorted(bounds.items()))for aid,bounds in assets})!=1):raise ValueError('GIH angular requires root equal alpha Pixel frames')
            if not(FILTER192.get()or COMPONENT190.get() or (COMPONENT193.get()or COMPONENT194.get()))and pipe['mode']in('xtilt','ytilt')and not hatching_sensor and(not _allow_texture_material or engine!='paintbrush' or depth or(application!=0 and not(original_sensor_rgba119 or original_sensor_rgba121 or equal_lightness_gih123 or unequal_lightness_gih124 or equal_gradient_gih125 or unequal_gradient_gih126))or not unequal and len({tuple(sorted(bounds.items()))for aid,bounds in assets})!=1):raise ValueError('GIH tilt requires root equal alpha Pixel frames')
            if not(FILTER192.get()or COMPONENT190.get() or (COMPONENT193.get()or COMPONENT194.get()))and pipe['mode']=='dimensions'and not hatching_sensor and(not _allow_texture_material or engine!='paintbrush' or depth or(application!=0 and not(original_sensor_rgba119 or original_sensor_rgba121 or equal_lightness_gih123 or unequal_lightness_gih124 or equal_gradient_gih125 or unequal_gradient_gih126))or not unequal and len({tuple(sorted(bounds.items()))for aid,bounds in assets})!=1):raise ValueError('GIH dimensions require native root equal alpha Pixel frames')
            native_root_pixel = (source_engine == 'paintbrush' and engine == 'paintbrush'
                                 and not depth and _allow_texture_material)
            # These native paintAt paths check canPaintFor before requesting the dab.
            native_root_adapter = not depth and (
                FILTER192.get() or hatching_sensor
                or source_engine in ('duplicate', 'tangentnormal')
                or engine == 'colorsmudge' and COMPONENT193.get()
            )
            use_stroke_origin = native_root_pixel or native_root_adapter or rank_zero_gate
            angular_cursor_policy = 'stroke-origin-v1' if use_stroke_origin else 'first-request-v1'
            if len(assets)>1 or pipe['mode']in('angular','dimensions'):
                d['tip']['animation']={'mode':pipe['mode'],'frames':[asset[0] for asset in assets]}
                if pipe['mode']in('pressure','velocity','angular','xtilt','ytilt') or pipe['mode'] in ('random','incremental') and 'nativePipeCells' in pipe:
                    d['tip']['animation']['rank']=pipe.get('selectorRank',pipe['declaredCount'])
                if 'nativePipeCells' in pipe:d['tip']['animation']['nativePipeCells']=pipe['nativePipeCells']
                if pipe['mode']=='angular':d['tip']['animation']['cursorPolicy']=angular_cursor_policy
                if pipe['mode']=='dimensions':
                    d['tip']['animation']['dimensions']=pipe['dimensions']
                    if gih_uses_mode(d['tip']['animation'],'random'):d['tip']['animation']['randomPolicy']='grafetto-dim-stream-v1'
                    if gih_uses_mode(d['tip']['animation'],'angular'):d['tip']['animation']['cursorPolicy']=angular_cursor_policy
                    if gih_uses_mode(d['tip']['animation'],'xtilt')or gih_uses_mode(d['tip']['animation'],'ytilt'):d['tip']['animation']['roundingPolicy']='qt5-half-up-v1'
                if pipe['mode']in('xtilt','ytilt'):d['tip']['animation']['roundingPolicy']='qt5-half-up-v1'
                if unequal:
                    variable_gih_bounds=[bounds for aid,bounds in assets]
                    d['tip']['animation']['geometry']={'version':1,'frames':[{'sourceWidth':frame.width,'sourceHeight':frame.height,'maskBounds':bounds}for frame,(aid,bounds)in zip(frames,assets)]}
                    d['version']=max(d['version'],118 if pipe['mode']in('angular','xtilt','ytilt','dimensions')else 86)
                    notes.append(compatibility('gihOriginalGeometry','Original per-frame dimensions/padding retained without resize; first-frame nominal size/spacing and selected-frame hotspot placement use browser functional filtering.','supported'))
            if pipe['mode'] in ('constant','pressure'):d['version']=max(d['version'],91)
            if pipe['mode']=='velocity':d['version']=max(d['version'],92)
            if pipe['declaredCount']!=pipe['decodedCount']:
                notes.append(compatibility('gihFrameCount',f"Header declares {pipe['declaredCount']} frames, but exactly {pipe['decodedCount']} valid frames end at EOF; " + ('strided selector references those actual frames.' if pipe.get('selectorRank') else 'retained actual frames as Krita does.')))
            if pipe.get('zeroStrideSelection'):
                reason='The missing ncells defaults to 0' if pipe['zeroStrideMissingCells'] else 'Krita clamps ncells:0 to 1'
                notes.append(compatibility('gihZeroStride',reason+'; integer division by the declared rank gives a zero frame stride, so this pipe selects its first frame.','supported'))
            if 'nativePipeCells' in pipe:
                notes.append(compatibility('gihEquivalentDimensionStride','Captured ncells supplies the native integer stride before unsigned accumulation and modulo the actual decoded frames.','supported'))
            if pipe.get('defaultSelection'):
                # No active selection means either Constant or zero axes.
                notes.append(compatibility('gihDefaultSelection','The header has no active first-axis selection (absent, before dim, or no dim); Krita and Grafetto both paint the first frame of the pipe.','supported'))
            if pipe.get('unknownSelection'):
                # Krita's pipe parasite parser only knows a fixed set of
                # selection names and maps everything else to Constant, so
                # both Krita and Grafetto paint the first frame of the pipe.
                notes.append(compatibility('gihUnknownSelection',f"The header declares the unrecognized sel0 \"{pipe['unknownSelection']}\"; Krita's pipe parasite parser falls back to Constant, so Krita and Grafetto both paint the first frame of the pipe.",'supported'))
            if 'selectorRank' in pipe:
                notes.append(compatibility('gihSelectorRank',f"Declared selector rank {pipe['selectorRank']} with ncells {pipe['cells']}; selected frames retain Krita's integer stride and EOF modulo." + (' Native signed index times stride overflow is undefined; those inputs are outside the supported index domain.' if pipe['mode'] in ('pressure','xtilt','ytilt') else ''),'approximate' if pipe['mode'] in ('xtilt','ytilt') else 'supported'))
            if overwritten_angular == 'selector':
                notes.append(compatibility('gihOverwrittenAngular','Krita retains the Angular movement gate after another selector takes over frame choice; the pipe retains both the final selector and the gate.','supported'))
            elif overwritten_angular == 'constant':
                notes.append(compatibility('gihOverwrittenAngular',('Krita keeps its Angular movement gate after Constant overwrites the selector; the first frame uses Grafetto per-attempt gate with a stroke-origin movement threshold.' if rank_zero_gate else 'Overwritten Angular movement gate is not implemented in this scope.'),'approximate' if rank_zero_gate else 'unsupported'))
            if 'rankZeroDemotion' in pipe:
                # Krita's zero-rank sanitize() demotes the selection to constant.
                # The frame choice then matches, but the angular parasite keeps
                # needsMovement=true, so Krita still withholds painting until the
                # pointer moves; Grafetto's constant pipe has no such gate.
                if pipe['rankZeroDemotion']['declaredMode']=='angular':
                    notes.append(compatibility('gihRankZeroAngular',('Krita demotes rank0 Angular to Constant but retains its movement gate; Grafetto retains the first frame and requires movement from the stroke origin, then from the preceding attempt.' if rank_zero_gate else 'Krita retains an Angular movement gate, while this unsupported scope emits a constant pipe without that gate.'),'approximate' if rank_zero_gate else 'unsupported'))
                elif pipe['rankZeroDemotion']['declaredMode']=='velocity':
                    notes.append(compatibility('gihRankZeroVelocity','For finite nonnegative native drawing speed Qt5 rounds the rank-zero velocity selector to zero; the first frame is retained without an Angular movement gate. Native precision and pixels remain unverified.','supported'))
                elif pipe['rankZeroDemotion']['declaredMode']=='pressure':
                    notes.append(compatibility('gihRankZeroPressure','For finite native pressure in 0..1 truncation makes the rank-zero pressure selector zero; the first frame is retained without an Angular movement gate. Native precision and pixels remain unverified.','supported'))
                elif pipe['rankZeroDemotion']['declaredMode'] in ('xtilt','ytilt'):
                    notes.append(compatibility('gihRankZeroTilt','For finite native tilt Qt5 rounds the rank-zero tilt selector to zero; the first frame is retained without an Angular movement gate. Native precision and pixels remain unverified.','supported'))
                else:
                    notes.append(compatibility('gihRankZeroSelection','Declared rank0 is 0 or absent, so Krita sanitize() demotes the incremental selection to constant to avoid a divide by zero; both Krita and Grafetto then retain the first frame.','approximate'))
            selection_note=('Tilt selection collapses to the single actual EOF frame; no selector policy is emitted.'if pipe['mode']in('xtilt','ytilt')and len(frames)==1 else'Captured degree-axis F32 chooses Qt5 half-up round(tilt/2*rank)+integer(rank/2), uint32 then actual frame modulo; explicit qt5-half-up-v1, not normalized or native-device precision identity.'if pipe['mode']in('xtilt','ytilt')else'All pipe frames retained; random selection uses deterministic Grafetto per-dab randomness rather than Krita RNG.' if pipe['mode']=='random' else 'Incremental pipe selection uses dab sequence modulo actual frame count.' if pipe['mode']=='incremental' else 'Constant pipe selection retains the first frame.' if pipe['mode']=='constant' else 'Pressure pipe selection uses captured float32 pressure, native signed-int truncation and uint32 modulo actual frame count; declared rank is retained. Native input precision is not claimed.' if pipe['mode']=='pressure' else 'Angular pipe selection uses captured DrawingAngle and explicit per-attempt movement policy; see gihAngular qualification.' if pipe['mode']=='angular' else 'Velocity pipe selection uses captured normalized float32 drawing speed and round(min(log(1+speed),3)/3*(declared rank-.5)), modulo actual frames; declared rank uses the native positive int range. Live input uses the Krita default history estimator with browser event timestamps.')
            if pipe['mode']=='dimensions':selection_note='Versioned row-major GIH dimensions use signed raw sensor indices, uint32 sum and one final actual-EOF modulo; explicit Angular movement and Qt5 tilt policies retained. Incremental axes share the logical attempt ordinal (LCM correlation, not odometer); random axes use captured strokeSeed with dimension salts under grafetto-dim-stream-v1, not native RNG sequence identity. Native first-point/filter/input rounding remains qualified.'
            if 'nativePipeCells' in pipe and pipe['mode'] in ('random','incremental'):
                selection_note = ('Declared selector rank and integer cell stride select from the actual decoded frames.'
                                  + (' Random slots use the recorded Grafetto stream.' if pipe['mode']=='random' else ''))
            notes.append(compatibility('gihSelection',selection_note))
            if pipe['mode']=='dimensions' and any(x['mode']=='velocity' and x['rank']==1 for x in pipe['dimensions']):notes.append(compatibility('gihRankOneVelocity','Rank-one velocity retains index 0 for normalized drawing speed in 0..1. Grafetto uses browser event timestamps for speed smoothing.','approximate'))
            if pipe['coloured'] and application!=0 and not material_gray and not gradient_gray and not stamp_images:
                notes.append(compatibility('gihColour','RGBA pipe colour is approximated as alpha coverage; coloured stamp pixels are not retained.','unsupported'))
        else:
            if resolved_tip is None and abr_image is None:
                from native_abr_samples import krita_abr_named_sample, krita_abr_sample

                sample_name = PurePosixPath(filename).name
                pool = abr_pool
                match = re.fullmatch(r'(.+)_([1-9][0-9]*)', sample_name)
                generated = []
                if match:
                    collection_name, number = match.groups()
                    generated = [key for key in pool if PurePosixPath(key).name.lower() == (collection_name + '.abr').lower()]
                if len(generated) > 1:
                    raise ValueError('Ambiguous Krita ABR collection')
                if generated:
                    source = pool[generated[0]]
                    raw = source() if callable(source) else source
                    abr_image = krita_abr_named_sample(raw, sample_name)
                    if abr_image is None:
                        abr_image = krita_abr_sample(raw, int(number))
                else:
                    for source in pool.values():
                        raw = source() if callable(source) else source
                        candidate = krita_abr_named_sample(raw, sample_name)
                        if candidate is not None:
                            if abr_image is not None:
                                raise ValueError('Ambiguous named Krita ABR sample')
                            abr_image = candidate
                if abr_image is None:
                    raise ValueError('Missing Krita ABR sample')
                notes.append(compatibility('abrNativeSample', 'Krita 8-bit ABR sample resolved by stored name or collection and ordinal.'))
                if definition.get('md5sum'):
                    notes.append(compatibility(
                        'abrSampleChecksum',
                        'Krita bestMatch falls back to filename when no resource matches the MD5. '
                        'The supplied samples did not match using the Qt5 PNG encoder. PNG byte identity can vary across Qt or libpng builds.',
                        'approximate',
                    ))
            if abr_image is not None:
                payload=b''
            captured_svg_source=kind=='svg_brush'and not payload.startswith(b'\x89PNG\r\n\x1a\n')
            if kind == 'png_brush' and filename.lower().endswith('.png') and payload.startswith(b'\x89PNG\r\n\x1a\n') and len(payload) >= 24 and payload[12:16] == b'IHDR':
                width, height = struct.unpack_from('>II', payload, 16)
                if max(width, height) > 2048 and (max(width, height) > 10000 or width * height > 2048**2):
                    raise ValueError(f'Native tip {width}×{height} exceeds packed plane limits')
            rgb16_png=(kind=='png_brush' and filename.lower().endswith('.png') and len(payload)>=26
                       and payload.startswith(b'\x89PNG\r\n\x1a\n') and payload[24]==16 and payload[25] in (2,4,6)
                       and engine in ('paintbrush','colorsmudge'))
            if rgb16_png:
                # Decode the original samples once. Pillow discards their low
                # bytes; the bounded decoder checks dimensions before inflation.
                from png_rgb16 import decode_rgb16
                image=decode_rgb16(payload)
                notes.append(compatibility('rgb16PngSamples','Bounded gray-alpha/RGB/RGBA16 samples and transparency, including Adam7, are rounded to 8-bit using the checked Qt5 law. PNG color profiles, other Qt builds and native/GPU pixels remain unverified.','approximate'))
            elif abr_image is not None:
                image=abr_image
            elif filename.lower().endswith('.gbr'):
                image=gbr(payload,preserve_color=True)
            else:
                image=raster(payload,filename,svg_policy='krita-mask-v1' if kind=='svg_brush' else None)
            # Pillow's I;16 -> RGBA saturates grayscale samples and loses PNG
            # tRNS alpha. Krita keeps the original key until RGBA64 -> ARGB32.
            # For ALPHAMASK, opaque gray is also converted to the same 8-bit
            # MASK source before coverage and optional image adjustments.
            gray16_mask=(kind=='png_brush' and filename.lower().endswith('.png') and len(payload)>=26
                         and payload.startswith(b'\x89PNG\r\n\x1a\n') and payload[24:26]==b'\x10\x00'
                         and image.mode in ('I','I;16','I;16B','I;16L') and 'transparency' not in image.info
                         and engine in ('paintbrush','colorsmudge') and brush_application(definition,[image])==0)
            if gray16_mask:
                image=Image.frombytes('L',image.size,bytes((v+128)//257 for v in image.get_flattened_data()))
                notes.append(compatibility('gray16PngAlphaMask','Opaque gray16 PNG MASK uses the checked Qt5 8-bit conversion before coverage. Color profiles, other Qt builds and native/GPU pixels remain unverified.','approximate'))
            gray16_trns=(kind=='png_brush' and filename.lower().endswith('.png') and len(payload)>=26
                         and payload.startswith(b'\x89PNG\r\n\x1a\n') and payload[24:26]==b'\x10\x00'
                         and image.mode in ('I','I;16','I;16B','I;16L') and 'transparency' in image.info
                         and engine in ('paintbrush','colorsmudge') and brush_application(definition,[image]) in (0,2,3))
            if gray16_trns:
                transparent=image.info['transparency']
                if type(transparent) is not int or not 0<=transparent<=65535:raise ValueError('Unsupported grayscale16 PNG transparency key')
                gray=Image.frombytes('L',image.size,bytes((v+128)//257 for v in image.get_flattened_data()))
                alpha=Image.frombytes('L',image.size,bytes(0 if v==transparent else 255 for v in image.get_flattened_data()))
                image=Image.merge('RGBA',(gray,gray,gray,alpha))
                notes.append(compatibility('gray16PngTransparency','Gray16 samples and PNG transparency key are captured before Qt-style 8-bit conversion. Color profiles, other Qt builds and native/GPU pixels remain unverified.','approximate'))
            from filter_mask192 import FILTER192,image_coverage192
            indexed_gbr = filename.lower().endswith('.gbr') and image.mode == 'L'
            fixed_gray_mask = indexed_gbr or kind in ('svg_brush', 'abr_brush')
            application = brush_application(definition, [image], resource_has_color=False if fixed_gray_mask else None)
            native_application = application
            if FILTER192.get():
                if application not in (0, 1):
                    raise ValueError('Filter UI excludes HSL brush applications')
                if application == 1:
                    image = ImageChops.invert(image) if indexed_gbr else image_coverage192(image)
                    application = 0
            elif indexed_gbr and application != 0:
                # The importer keeps original coverage bytes for ALPHAMASK.
                # Other applications receive Krita's opaque grayscale image.
                image = ImageChops.invert(image)
            adjustment_active = not fixed_gray_mask and (
                image.mode == 'RGBA' if filename.lower().endswith('.gbr')
                else has_color(image) or image.convert('RGBA').getchannel('A').getextrema()[0] < 255
            )
            original_sampling_image=image
            if application==0 and adjustment_active:
                image=alpha_mask_image(image,definition)
            from image_stamp_erase262 import is_png_native_image
            if (application==1 and eraser and engine=='paintbrush' and not depth
                    and kind=='png_brush' and filename.lower().endswith('.png') and len(payload)>=26 and payload[:8]==b'\x89PNG\r\n\x1a\n'
                    and payload[24:26] in (b'\x08\x02',b'\x08\x06') and image.mode in ('RGB','RGBA') and is_png_native_image(image)):
                from native_timing195 import _native_bool
                composite_node=next((p for p in reversed(root.findall('param')) if p.get('name')=='CompositeOp'),None)
                composite_text=_qt_guard_text(composite_node) if composite_node is not None else 'normal'
                legacy_erase=enabled(params.get('Krita/erase'))
                native_erase=_pixel_eraser_mode(root)
                clock_flags=('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')
                if (not (native_erase or composite_text=='erase' or legacy_erase)
                        or not native_erase and composite_text not in ('normal','erase')
                        or any(_native_bool(params,k) for k in ('MaskingBrush/Enabled','Texture/Pattern/Enabled'))
                        or not TIMING195.get() and any(_native_bool(params,k) for k in clock_flags)):
                    raise ValueError('Unsupported IMAGESTAMP erase source scope')
                image_erase262=True
            if application==1 and engine in('paintbrush','colorsmudge') and (not eraser or engine=='colorsmudge' or image_erase262) and(engine=='colorsmudge'or fixed_gray_mask or image.mode in('RGB','RGBA')):stamp_images=[image.convert('RGBA')]
            unadjusted_mask=fixed_gray_mask or kind=='png_brush' and filename.lower().endswith('.png') and not adjustment_active
            if (application==2 and engine in ('paintbrush','colorsmudge') and (adjustment_active or unadjusted_mask)) or (application==3 and engine in('paintbrush','colorsmudge')):
                if unadjusted_mask:
                    # SVG, ABR and opaque gray PNG are MASK resources. An explicit
                    # LIGHTNESSMAP or GRADIENTMAP still reaches its dab path, but
                    # KisColorfulBrush ignores adjustments for MASK resources.
                    # Qt5 draws an opaque Grayscale16 image and converts the
                    # result to Grayscale8 with nearest /257, whereas Pillow's
                    # I-to-L conversion saturates almost all 16-bit values.
                    # Limit this to actual gray16 PNG without a transparency
                    # chunk; colored/alpha formats have different Qt paths.
                    gray16=(not fixed_gray_mask and len(payload)>=26 and payload.startswith(b'\x89PNG\r\n\x1a\n')
                            and payload[24:26]==b'\x10\x00' and image.mode in ('I','I;16','I;16B','I;16L')
                            and 'transparency' not in image.info)
                    if gray16:
                        values=image.get_flattened_data()
                        gray=Image.frombytes('L',image.size,bytes((v+128)//257 for v in values))
                        notes.append(compatibility('gray16PngLightness','Opaque grayscale16 MASK is converted to 8-bit with the checked Qt5 nearest-/257 law; PNG color profiles, other Qt builds and native/GPU pixels remain unverified.','approximate'))
                    else:
                        gray=image.convert('L')
                    mask=Image.new('L',image.size,255)
                else:
                    gray,mask=lightness_planes(image,definition)
                if application==3:gradient_gray=[gray]
                else:material_gray=[gray]
            elif stamp_images:
                mask=stamp_images[0].getchannel('A')
            else:
                mask=image if filename.lower().endswith('.gbr') and image.mode=='L' or FILTER192.get()and native_application==1 else image_coverage(image,application)
            longest = max(mask.size)
            needs_rectangular_plane = longest > 2048 or (longest == 2048 and min(mask.size) % 2 != 0)
            packed_image = kind == 'png_brush' and filename.lower().endswith('.png') and needs_rectangular_plane
            if packed_image:
                if engine != 'paintbrush' or depth or not _allow_texture_material or COMPONENT190.get():
                    raise ValueError('Large PNG tips require a standalone Pixel brush')
                d['tip']['mask'] = catalog.packed_tip_plane(mask)
                d['tip']['packedImage'] = {'width': mask.width, 'height': mask.height}
                notes.append(compatibility('packedPngTip',
                    'Original PNG dimensions and converted plane samples retained. GPU admission checks the physical rectangle; native filtering requires comparison.'))
            else:
                d['tip']['mask'],d['tip']['maskBounds']=tip_asset(mask,catalog,warnings)
            if _hatching_source_capture is not None and kind in ('png_brush','gbr_brush','svg_brush','abr_brush') and all(1<=v<=10000 for v in mask.size):
                _hatching_source_capture.update(width=mask.width,height=mask.height)
            if _bristle_source_capture is not None and kind in('png_brush','gbr_brush') and max(mask.size)<=1024:
                _bristle_source_capture.update(width=mask.width,height=mask.height,angle=numeric(definition.get('angle'),0))
            if not packed_image and not (COMPONENT193.get()or COMPONENT194.get())and kind in ('png_brush','gbr_brush') and filename.lower().endswith(('.png','.gbr')) and not material_gray and not gradient_gray and not stamp_images:
                sampling=integer_image_sampling(original_sampling_image,application,catalog.assets[d['tip']['mask']]['size'])
                if sampling:
                    d['tip']['imageSampling']=sampling
                    notes.append(compatibility('integerImagePyramid','Opaque grayscale source grid uses integer pyramid levels and separate quantized brightness and alpha at transformed edges. Qt scanline coordinate and SIMD rounding may differ.'))
            if kind=='svg_brush':
                notes.append(compatibility('svgRasterizer','Captured SVG mask rasterized on white at1000px by bounded librsvg policy; Qt edge/indexed-gray rounding may differ. Local use and simple text are supported. Text uses installed fonts. Bounded local filters are supported. External resources are rejected.'if captured_svg_source else'Pinned official stock SVG rasterized on white at native1000px using librsvg; Qt SVG edge antialiasing may differ. General SVG uploads remain unsupported.'))
        # The predefined factory doubles the model scale; fromXMLLoadResult
        # doubles the resulting resource scale again on the live brush.
        legacy_scale=4 if definition.get('BrushVersion','1')=='1' else 1
        scale=dom_double(definition.get('scale','1'),0)
        source_size=max(mask.size)*scale*legacy_scale
        if not .01<=source_size<=10000:
            raise ValueError('Predefined brush size outside supported .01..10000')
        source_metric=mask.size
        if (COMPONENT193.get()or COMPONENT194.get())and d['tip'].get('kind')=='bitmap'and 'animation'not in d['tip']:
            if any(type(v)is not int or not 1<=v<=2048 for v in source_metric):raise ValueError('Smudge193 static source geometry exceeds existing2048 bound')
            d['tip']['sourceGeometry']={'version':1,'width':source_metric[0],'height':source_metric[1]}
        d['tip']['aspect']=1/clamp(numeric(definition.get('ratio'),1),0.0625,1)
        def predefined_plane(plane):
            if packed_image:
                if plane.size != mask.size:
                    raise ValueError('Packed tip planes have different dimensions')
                return catalog.packed_tip_plane(plane), None
            return tip_asset(plane, catalog, warnings)

        if stamp_images:
            channels=[]
            for frame in stamp_images:
                planes=[predefined_plane(frame.getchannel(channel)) for channel in 'RGB']
                if any(bounds!=(variable_gih_bounds[len(channels)] if variable_gih_bounds is not None else d['tip'].get('maskBounds')) for asset,bounds in planes):raise ValueError('Colour/alpha bounds differ')
                channels.append([asset for asset,bounds in planes])
            d['tip']['color']={'planes':channels[0]}
            if len(channels)>1:d['tip']['color']['frames']=channels
            notes.append(compatibility('pixelOriginalRgba'if engine=='paintbrush'else'colorSmudgeStamp','Original RGB/alpha planes retained; one premultiplied RGBA texture per frame. Bounded source texture filtering differs from native.'))
        elif gradient_gray:
            gray_assets=[predefined_plane(gray) for gray in gradient_gray]
            if any(bounds!=(variable_gih_bounds[index]if variable_gih_bounds is not None else d['tip'].get('maskBounds'))for index,(asset,bounds)in enumerate(gray_assets)):raise ValueError('Gradient/alpha plane bounds mismatch')
            d['tip']['color']={'gradient':{'gray':gray_assets[0][0]}}
            if not COMPONENT194.get()and engine=='paintbrush' and (len(gray_assets)!=1 and not(equal_gradient_gih125 or unequal_gradient_gih126) or len(gray_assets)>1 and any(catalog.assets[asset]['size']>512 for asset,bounds in gray_assets)):raise ValueError('Animated Pixel gradient requires a supported GIH and frames with side<=512')
            if engine=='paintbrush':d['tip']['color']['gradient']['sampling']='filteredGray-v1'
            if len(gray_assets)>1:d['tip']['color']['gradient']['grayFrames']=[asset for asset,bounds in gray_assets]
            gradient_note='Independent adjusted gray and alpha are filtered before lookup in the captured 256-sample canvas palette; palette alpha is multiplied once by filtered source alpha. Native QImage filtering kernel, ICC and colour-space rounding may differ.' if engine=='paintbrush' else 'Adjusted gray and alpha retained;256-sample captured canvas palette is packed once per frame into premultiplied RGBA. Native maps the filtered gray dab, whereas Grafetto filters the mapped resource; nonlinear gradients and colour-space rounding may differ.'
            if unadjusted_mask:gradient_note=gradient_note.replace('adjusted gray','unadjusted gray').replace('Adjusted gray','Unadjusted gray')
            notes.append(compatibility('gradientTip',gradient_note))
        elif material_gray:
            gray_assets=[predefined_plane(gray) for gray in material_gray]
            if any(bounds!=(variable_gih_bounds[index]if variable_gih_bounds is not None else d['tip'].get('maskBounds'))for index,(asset,bounds)in enumerate(gray_assets)):
                raise ValueError('Lightness/alpha plane bounds mismatch')
            strength=clamp(numeric(params.get('LightnessStrengthValue'),1)) if engine!='colorsmudge' and enabled(params.get('PressureLightnessStrength')) else 1
            d['tip']['material']={'kind':'lightness','gray':gray_assets[0][0],'strength':strength}
            if len(gray_assets)>1: d['tip']['material']['grayFrames']=[asset for asset,bounds in gray_assets]
            if engine=='colorsmudge' and enabled(params.get('PressureLightnessStrength')):
                notes.append(compatibility('lightnessStrength','Native Color Smudge uses Paint Thickness and projects accumulated height with strength1; the saved Pixel Lightness Strength option is ignored.','supported'))
            elif enabled(params.get('PressureLightnessStrength')) and enabled(params.get('LightnessStrengthUseCurve','true')):
                local=[]
                controls=size_like_controls(params,'LightnessStrength',local,allow_time=timed_input)
                if controls and not any(n['status']=='unsupported' for n in local):
                    lightness_controls=controls
                    d['version']=max(d['version'],90)
                    notes.extend(local)
                    notes.append(compatibility('lightnessStrength','Checked native size-like response controls RGB lightness transfer per logical dab, independently of alpha/flow.','supported'))
                else:
                    notes.extend(local)
                    notes.append(compatibility('lightnessStrength','Unsupported active native lightness-strength sensors; constant strength retained.','unsupported'))
            notes.append(compatibility('lightnessMaterial','Adjusted straight gray and source alpha retained as paired planes; native premultiplied filtering, RGB lightness tone mapping and U8 rounding require renderer comparison.'))
        elif application!=0:
            application_name={1:'IMAGESTAMP',2:'LIGHTNESSMAP',3:'GRADIENTMAP'}[application]
            notes.append(compatibility('brushApplication',application_name+' resolved from native/legacy flags; its material is unsupported and retains the alpha-mask approximation.','unsupported'))
        elif adjustment_active and (any(numeric(definition.get(key),default)!=default for key,default in [('AdjustmentMidPoint',127),('BrightnessAdjustment',0),('ContrastAdjustment',0)]) or enabled(definition.get('AutoAdjustMidPoint'))):
            notes.append(compatibility('alphaMaskAdjustments','Native image-type gray adjustment is compiled once before inverse-gray times original alpha; MASK resources ignore these controls.','supported'))
    else:
        raise ValueError('Unsupported Krita brush definition: '+str(kind))
    # KisPredefinedBrushFactory uses 0.25 when the preset omits spacing.
    default_spacing=0.25 if kind in ('png_brush','gbr_brush','svg_brush','abr_brush') else 0.1
    d['spacing']=clamp(numeric(definition.get('spacing'),default_spacing),0.000001,2)
    # Native brush angles are counterclockwise: pyramid negates the sum,
    # and auto brushes rotate destination coordinates back into the mask.
    d['tip']['angle']=math.remainder(-numeric(definition.get('angle')),2*math.pi)
    sharpness_controls=[]
    # Thresholding never promotes zero coverage. Sharpness alignment, which
    # can still affect placement, is checked separately for the empty tip.
    if enabled(params.get('PressureSharpness')) and not empty_auto_tip:
        value=numeric(params.get('SharpnessValue',params.get('Sharpness/factor',1)),1)
        softness=numeric(params.get('Sharpness/softness'),0)/100
        if 'SharpnessValue' not in params and 'Sharpness/factor' in params:
            softness=value
        if not 0<=value<=1 or not 0<=softness<=1:
            raise ValueError('Native Sharpness value/softness outside0..1')
        dynamic=enabled(params.get('SharpnessUseCurve','true'))
        if dynamic:
            start=len(notes)
            sharpness_controls=size_like_controls(params,'Sharpness',notes,allow_time=timed_input)
            if not sharpness_controls or any(n['status']=='unsupported' for n in notes[start:]):
                sharpness_controls=[]
                notes.append(compatibility('maskThreshold','Unsupported native Sharpness sensors; no constant threshold substituted.','unsupported'))
        if not dynamic or sharpness_controls:
            d['tip']['alphaThreshold']={'value':value,'softness':softness}
            notes.append(compatibility('maskThreshold','Native U8 alpha threshold retained before texture; supported sensor product evaluated per dab. Subpixel/filter quantization remains approximate.'))
            if sharpness_controls: d['version']=max(d['version'],28)
        if enabled(params.get('Sharpness/alignoutline')):
            notes.append(compatibility('maskThresholdAlignment','Native outline pixel alignment is unsupported.','unsupported'))
    d['flow']=clamp(numeric(params.get('FlowValue'),1))
    d['opacity']=clamp(numeric(params.get('OpacityValue'),1))
    behavior={'version':2,'speedInput':{'version':1,'space':'view','maximum':30,'estimator':'grafettoEMA30ms'},'rendering':{'opacityCeiling':'uniform','mode':'buildUp','blendMode':'normal','wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'}}
    if lightness_controls:behavior.setdefault('modulations',{})['lightnessStrength']=lightness_controls
    if sharpness_controls: behavior.setdefault('modulations',{})['sharpness']=sharpness_controls
    if engine=='paintbrush' and d['tip'].get('profile',{}).get('kind')in('standard','radialCurveSoftness','curveRectangleSoftness') and enabled(params.get('PressureSoftness')):
        behavior['softness']=softness_value
        if softness_controls:behavior.setdefault('modulations',{})['softness']=softness_controls
        d['version']=max(d['version'],64)
        notes.append(compatibility('maskSoftness','Native mask generator responds per dab; no opacity substitution.','supported'))
    spacing_checked=enabled(params.get('PressureSpacing'))
    auto_spacing=enabled(definition.get('useAutoSpacing'))
    isotropic=enabled(params.get('Spacing/Isotropic'))
    # Every source brush spaces against its own actual axes, including plain
    # pressure size. A nominal fallback loses native Fade's emitted-dab clock.
    raw_coefficient=definition.get('autoSpacingCoeff','1') if auto_spacing else definition.get('spacing',str(d['spacing']))
    try:
        coefficient=float(raw_coefficient)
        strength=float(params.get('SpacingValue',1)) if spacing_checked else 1
    except (TypeError,ValueError): raise ValueError('Invalid native spacing coefficient/strength')
    if not math.isfinite(coefficient) or not 0<=coefficient<=100 or not math.isfinite(strength) or not 0<=strength<=1:
        raise ValueError('Native spacing coefficient/strength outside bounded range')
    coefficient*=strength
    if coefficient==0:
        # Any zero axis law reaches the same native .5px floor. This
        # ordinary diameter profile avoids a synthetic fifth control.
        profile={'mode':'diameter','coefficient':0}
        if auto_spacing: notes.append(compatibility('spacingZero','Zero auto spacing represented by equivalent zero diameter law before native distance floor.','supported'))
    else:
        profile={'mode':'kritaAuto' if auto_spacing else 'diameter','coefficient':max(.001,coefficient) if auto_spacing else coefficient}
        if auto_spacing and coefficient<.001:
            notes.append(compatibility('spacingCoefficient','Positive auto coefficient below bounded.001 was raised; native step may differ.','unsupported'))
    if spacing_checked and (coefficient != 0 or engine == 'paintbrush' and depth == 0 and not _masking_painter):
        controls=size_like_controls(params,'Spacing',notes,allow_time=timed_input)
        if controls: profile['dynamics']=controls
    if isotropic: profile['isotropic']=True
    behavior['spacing']=profile
    spacing_metric = empty_spacing_metric or source_metric
    if spacing_metric is not None:
        # Native spacing uses the unpadded characteristic rectangle, including
        # the static brush angle, before applying the dynamic option rotation.
        # maskBounds is a square UV crop and cannot recover these dimensions.
        width,height=spacing_metric
        angle=d['tip']['angle'];c,s=abs(math.cos(angle)),abs(math.sin(angle))
        longest = max(.01, source_size) if empty_spacing_metric is not None else max(width, height)
        axes = {'x': (c*width+s*height)/longest, 'y': (s*width+c*height)/longest}
        if max(axes.values()) > 2:
            notes.append(compatibility('autoGeneratorEmptySpacing',
                'The transparent tip has native one-pixel allocation, but its spacing exceeds the descriptor axis scale limit.', 'unsupported'))
        elif width != longest or height != longest or angle != 0:
            profile['axisScale'] = axes
            if angle!=0: profile['angleOffset']=-angle
    if _legacy_round_smudge_spacing(definition, engine):
        # The auto mask uses the authored diameter, but the inherited
        # characteristic size applies the BrushVersion 1 scale.
        profile['axisScale'] = {'x': 2, 'y': 2}
    if spacing_checked or isotropic:
        notes.append(compatibility('spacingDynamics','Native spacing strength/response retained after fixed/auto law and before distance floor; update-between-dabs clock, rotated characteristic dimensions and subpixel accumulation still require calibration.'))
    modes={'normal':'normal','multiply':'multiply','screen':'screen','overlay':'overlay','darken':'darken','lighten':'lighten','burn':'colorBurn','dodge':'colorDodge','linear_burn':'linearBurn','linear_dodge':'add','add':'add','subtract':'subtract','diff':'difference','exclusion':'exclusion','soft_light':'softLight','soft_light_svg':'softLight','hard_light':'hardLight','divide':'divide','hue':'hue','saturation':'saturation','color':'color','luminosity':'luminosity','linear light':'linearLight','vivid_light':'vividLight','pin_light':'pinLight','hard mix':'kritaHardMix' if engine=='paintbrush' else 'hardMix','hard_mix_photoshop':'hardMixPhotoshop' if engine=='paintbrush' else 'hardMix','darker color':'darkerColor','lighter color':'lighterColor'}
    from pixel_binary import BINARY_MODES, pixel_binary_scope
    from pixel_modulo import MODULO_MODES, pixel_modulo_scope
    from pixel_rgb_modes import PIXEL_RGB_MODES
    if engine=='paintbrush':
        modes.update(PIXEL_RGB_MODES)
        if depth==0:
            modes.update({'copy_red':'pixelCopyRed','copy_green':'pixelCopyGreen','copy_blue':'pixelCopyBlue',
                          'combine_normal':'pixelCombineNormal','tangent_normalmap':'pixelTangentNormalMap','copy':'pixelCopy',
                          'behind':'pixelBehind','destination-in':'pixelDestinationIn',
                          'destination-atop':'pixelDestinationAtop','alphadarken':'pixelAlphaDarken',
                          'marker':'pixelMarker','in':'pixelIn','out':'pixelOut','bumpmap':'pixelBumpmap'})
            if params.get('PaintOpAction')!='2':
                modes['greater']='pixelGreater'
    if eraser: behavior['erase']=True
    mode='normal' if eraser else params.get('CompositeOp','normal')
    equivalence_requested=engine=='paintbrush' and params.get('CompositeOp','normal')=='equivalence'
    if mode in modes:
        behavior['rendering']['blendMode']=modes[mode]
    else:
        notes.append(compatibility('blendMode','Unsupported Krita blend '+mode+'; normal used.','unsupported'))
    if mode=='hard_mix_photoshop' and engine!='paintbrush':notes.append(compatibility('hardMixPhotoshop','Photoshop Hard Mix requires a foreground-specific strategy; legacy Hard Mix fallback is not equivalent.','unsupported'))
    if mode=='hard_mix_photoshop' and engine=='paintbrush':
        d['version']=max(d['version'],102)
        notes.append(compatibility('hardMixPhotoshop','Strict source-plus-destination channel threshold (>1; equality black), composed through the existing premultiplied blend shell. Native colour-space and quantization differences remain.'))
    if mode=='hard mix' and engine=='paintbrush':
        d['version']=max(d['version'],104)
        notes.append(compatibility('kritaHardMix','Destination-selected Color Dodge/Color Burn (SDR clamped) through the existing premultiplied blend shell. Normalized float half and division may differ from native U8 half127 and staged integer rounding.'))
    # Native checked Size keeps its constant even when UseCurve=false.
    # Missing PressureSize is unchecked; stale UseCurve/Value do not enable it.
    size_checked=enabled(params.get('PressureSize','false'))
    size_strength=1.0
    if size_checked:
        try: size_strength=float(params.get('SizeValue',1))
        except (TypeError,ValueError): raise ValueError('Invalid native SizeValue')
        if not math.isfinite(size_strength) or not 0<=size_strength<=1:
            raise ValueError('Native SizeValue outside supported0..1')
    for option,target in [('Size','size'),('Opacity','opacity'),('Flow','flow'),('Scatter','scatter')]:
        checked=size_checked if option=='Size' else _canonical_not_checkable(params,option) or enabled(params.get('Pressure'+option,params.get(option+'UseCurve','false')))
        if not checked:
            continue
        controls=sensor_controls(params,option,notes,allow_recorded_pen=engine=='paintbrush'and depth==0 and option in('Size','Opacity','Flow')and not enabled(params.get('MaskingBrush/Enabled')),allow_time=timed_input or(_primary_clock_read and option=='Size'),allow_scatter_policy=option=='Scatter'and (engine=='paintbrush'or engine=='colorsmudge'and COMPONENT193.get())and depth==0 and (_allow_texture_material or _SOURCE_SCOPE.get() in (('tangentnormal',None),('tangentnormal','1'))) and not enabled(params.get('MaskingBrush/Enabled')),allow_pressure_in=engine=='paintbrush' and depth==0 and option in ('Size','Opacity','Flow') and not COMPONENT190.get() and not enabled(params.get('MaskingBrush/Enabled')) and _SOURCE_SCOPE.get() is not None and _SOURCE_SCOPE.get()[0]=='paintbrush')
        if controls:
            # Keep pressure in the canonical curves so dab spacing sees size
            # pressure before sampling; remaining sensors modulate the stamps.
            field={'Size':'sizeByPressure','Opacity':'opacityByPressure','Flow':'flowByPressure'}.get(option)
            pressure=next((control for control in controls if control['control']=='pressure'),None)
            if field and pressure:
                d[field]=pressure['curve'];controls=[control for control in controls if control is not pressure]
            if controls: behavior.setdefault('modulations',{})[target]=controls
            notes.append(compatibility(option+'Curve','Native natural-cubic response compiled to256-sample float transfer with linear lookup; sensor normalization still requires vendor calibration.'))
    if size_checked and size_strength!=1:
        # Supported normalized size factors are0..1. Bake bounded strength
        # once into the canonical factor, retaining other independent inputs.
        d['sizeByPressure']=scaled_curve(d['sizeByPressure'],size_strength)
        notes.append(compatibility('SizeStrength','Checked native SizeValue retained once as per-dab size multiplier, including constant UseCurve=false.','supported'))
    color_decoded=[]
    tilt_sensors=('xtilt','ytilt','declination')
    for option,target in [('h','hue'),('s','saturation'),('v','value')]:
        hsv_nodes={p.get('name'):p for p in root.findall('param') if p.get('name') in ('Pressure'+option,option+'UseCurve',option+'Value')}
        simple_hsv_types=all(p.get('type') in (None,'string','internal') for p in hsv_nodes.values())
        typed_hsv=any(p.get('type')=='bytearray' for p in hsv_nodes.values())
        byte_hsv=typed_hsv and all(p.get('type') in (None,'string','internal','bytearray') for p in hsv_nodes.values())
        static_scope=(engine=='paintbrush' and depth==0 and not COMPONENT190.get()
                and _SOURCE_SCOPE.get()==('paintbrush','1')
                and str(params.get('MaskingBrush/Enabled','')).lower() in ('','0','false')
                and not any(clock_enabled(params,k) for k in ('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing','EraserMode','Krita/erase'))
                and params.get('CompositeOp','normal')=='normal' and not d['tip'].get('color'))
        decoded_hsv={}
        if byte_hsv:
            try: decoded_hsv={key:_qt_guard_text(node) for key,node in hsv_nodes.items()}
            except ValueError: byte_hsv=False
        if static_scope and typed_hsv and not byte_hsv and (enabled(params.get('Pressure'+option)) or hsv_nodes.get('Pressure'+option) is not None and hsv_nodes['Pressure'+option].get('type')=='bytearray'):
            raise ValueError('Unsupported typed HSV encoding: '+option)
        byte_checked=byte_hsv and decoded_hsv.get('Pressure'+option,'').lower() not in ('','false','0')
        checked_node=hsv_nodes.get('Pressure'+option)
        qt_checked=(static_scope and simple_hsv_types and checked_node is not None
                    and checked_node.get('type') in (None,'string')
                    and (checked_node.text or '').lower() not in ('','false','0'))
        if static_scope and byte_hsv and not byte_checked:continue
        if not enabled(params.get('Pressure'+option)) and not byte_checked and not qt_checked: continue
        # With a checked option and UseCurve=false Krita evaluates no sensors.
        # Hue's rotation-like result is zero; S/V use the stored strength in
        # sizeLikeValue and once more around neutral in KisHSVOption::apply.
        curve_value=params.get(option+'UseCurve') if simple_hsv_types else decoded_hsv.get(option+'UseCurve')
        if (static_scope and (simple_hsv_types or byte_checked)
                and isinstance(curve_value,str) and curve_value.lower() in ('','false','0')):
            raw_strength=params.get(option+'Value',1) if simple_hsv_types else decoded_hsv.get(option+'Value','1')
            newly_normalized=not simple_hsv_types or not enabled(params.get('Pressure'+option)) or curve_value not in ('false','0')
            if newly_normalized and option+'Value' in hsv_nodes and (not isinstance(raw_strength,str) or not re.fullmatch(r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?',raw_strength.strip())):raw_strength=None
            try: strength=float(raw_strength)
            except (TypeError,ValueError): strength=float('nan')
            if math.isfinite(strength) and 0<=strength<=1:
                value=.5 if option=='h' else (1-strength)/2+strength*strength
                behavior.setdefault('colorAdjustment',{})[target]={'control':'off','minimum':0,'jitter':0,'curve':[[0,value],[1,value]]}
                color_decoded.append('Pressure'+option)
                notes.append(compatibility('hsvStatic.'+option,'Checked HSV with disabled curve uses the native constant response; RGB/U8 and ICC differences remain approximate.'))
                continue
        if static_scope and byte_hsv and byte_checked:
            raise ValueError('Unsupported active typed HSV outside static scope: '+option)
        curve_node=hsv_nodes.get(option+'UseCurve')
        qt_curve=(static_scope and simple_hsv_types and curve_node is not None
                  and curve_node.get('type') in (None,'string')
                  and (curve_node.text or '').lower() in ('yes','no')
                  and (qt_checked or enabled(params.get('Pressure'+option))))
        if qt_curve or qt_checked and not enabled(params.get('Pressure'+option)):
            # Admit a single ordinary pressure sensor through the existing HSV
            # curve machinery. Other noncanonical dynamic cases stay rejected.
            relevant={option+'UseCurve',option+'Value',option+'Sensor',option+'UseSameCurve',option+'commonCurve',option+'curveMode','Curve'+option,'Custom'+option}
            nodes=[p for p in root.findall('param') if p.get('name') in relevant]
            raw=params.get(option+'Value','1')
            safe_types=all(p.get('type') in (None,'string','internal') for p in nodes)
            numeric_text=isinstance(raw,str) and re.fullmatch(r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?',raw.strip()) is not None
            if safe_types and numeric_text and (qt_curve or params.get(option+'UseCurve') in ('true','1')):
                strength=float(raw)
                node=xml(params.get(option+'Sensor') or '<params id="pressure"/>')
                if node.get('id') in tilt_sensors and math.isfinite(strength) and 0<=strength<=1 and sensor_curve_mode(params.get(option+'curveMode'))==0:
                    local=[]
                    controls=sensor_controls({**params,option+'UseCurve':'true'},option,local)
                    if len(controls)==1 and not any(n['status']=='unsupported' for n in local):
                        if strength!=1:controls[0]['strength']=strength
                        behavior.setdefault('colorAdjustment',{})[target]=controls[0]
                        color_decoded.append('Pressure'+option)
                        notes.extend(local)
                        continue
                if math.isfinite(strength) and 0<=strength<=1 and node.get('id')=='pressure' and sensor_curve_mode(params.get(option+'curveMode'))==0:
                    curve_params={**params,option+'UseCurve':'true'} if qt_curve else params
                    local=[];controls=sensor_controls(curve_params,option,local)
                    if len(controls)==1 and controls[0].get('control')=='pressure' and not any(n['status']=='unsupported' for n in local):
                        curve=controls[0].get('curve')
                        if isinstance(curve,dict):
                            curve['samples']=[.5+strength*(x-.5) if option=='h' else (1-strength)/2+strength*strength*x for x in curve['samples']]
                        elif isinstance(curve,list):
                            controls[0]['curve']=[[x,.5+strength*(y-.5) if option=='h' else (1-strength)/2+strength*strength*y] for x,y in curve]
                        else:raise ValueError('Unsupported pressure HSV curve: '+option)
                        behavior.setdefault('colorAdjustment',{})[target]=controls[0]
                        color_decoded.append('Pressure'+option);notes.extend(local)
                        notes.append(compatibility('hsvQtPressure.'+option,'Qt-true checked/curve flags retain single pressure HSV response; native U8/ICC color remains approximate.'))
                        continue
            raise ValueError('Unsupported noncanonical active HSV outside static scope: '+option)
        if not enabled(params.get('Pressure'+option)):continue
        sensors=sensor_nodes(params, option, xml)
        pixel_tilt=engine=='paintbrush' and (_SOURCE_SCOPE.get() or ('',))[0]=='paintbrush'
        has_tilt=pixel_tilt and any(node.get('id') in tilt_sensors for node in sensors)
        single_tilt=has_tilt and len(sensors)==1
        supported_color_sensors=('fuzzy','fuzzystroke','pressure','distance')+(('speed',) if option in ('s','v') or option=='h' and engine=='paintbrush' and depth==0 and not COMPONENT190.get() and _SOURCE_SCOPE.get() is not None and _SOURCE_SCOPE.get()[0]=='paintbrush' and str(params.get('MaskingBrush/Enabled','')).lower() in ('','0','false') else ())+(('time',) if timed_input else ())
        strength=numeric(params.get(option+'Value'),1)
        pixel_root=engine=='paintbrush' and depth==0 and not COMPONENT190.get() and _SOURCE_SCOPE.get() is not None and _SOURCE_SCOPE.get()[0]=='paintbrush' and str(params.get('MaskingBrush/Enabled','')).lower() in ('','0','false')
        if (pixel_root and not has_tilt and enabled(params.get(option+'UseCurve','true')) and math.isfinite(strength) and 0<=strength<=1 and sensors
                and any(node.get('id') in ('pressurein','fade','drawingangle','ascension','perspective','rotation','tangentialpressure') or node.get('id')=='time' and option=='h' and strength!=1 for node in sensors)):
            # KisHSVOption: hue is rotation-like, saturation/value size-like.
            local=[];controls=sensor_controls(params,option,local,allow_time=timed_input,allow_pressure_in=True,allow_recorded_pen=True)
            if len(controls)==1 and not any(n['status']=='unsupported' for n in local):
                control=controls[0]
                if 'combine' not in control:
                    additive=control['control'] in ('random','strokeRandom')
                    control={'control':'off','minimum':0,'jitter':0,'combine':{'mode':'product','scaling':[] if additive else [control],'additive':[control] if additive else []}}
                control['combine'].update(policy='native-hue-v1' if option=='h' else 'native-hsv-strength-v1',constant=strength)
                notes.extend(local)
                behavior.setdefault('colorAdjustment',{})[target]=control
                color_decoded.append('Pressure'+option)
                notes.append(compatibility('hsvAdjustment.'+option,'Native '+('rotation' if option=='h' else 'size')+'-like HSV sensor composition retained; U8 colorspace quantization and vendor random sequence remain approximate.'))
            continue
        if (enabled(params.get(option+'UseCurve','true')) and math.isfinite(strength) and 0<=strength<=1
                and (strength==1 or has_tilt or option in ('s','v') or (option=='h' and len(sensors)==1 and (sensors[0].get('id') in ('fuzzy','fuzzystroke') or sensors[0].get('id') in ('pressure','speed','distance') and engine=='paintbrush' and depth==0 and not COMPONENT190.get() and _SOURCE_SCOPE.get() is not None and _SOURCE_SCOPE.get()[0]=='paintbrush' and str(params.get('MaskingBrush/Enabled','')).lower() in ('','0','false'))))
                and (has_tilt or sensor_curve_mode(params.get(option+'curveMode'))==0) and sensors
                and all(sensor.get('id') in supported_color_sensors or pixel_tilt and sensor.get('id') in tilt_sensors for sensor in sensors)):
            local=[];controls=sensor_controls(params,option,local,allow_time=timed_input)
            if len(controls)==1 and not any(n['status']=='unsupported' for n in local):
                tilt_group=controls[0].get('combine') if has_tilt else None
                if tilt_group is not None:
                    tilt_group['policy']='native-hue-v1' if option=='h' else 'native-hsv-strength-v1'
                    tilt_group['constant']=strength
                    from krita_tilt215 import OLD, DEGREES
                    for member in tilt_group['scaling']:
                        if member['control'] in OLD:
                            member['control']=DEGREES[OLD.index(member['control'])]
                elif option=='h' and len(sensors)>1:
                    combination=controls[0].get('combine')
                    if not combination or combination.get('mode')!='product' or len(combination['scaling'])>1 or not combination['additive'] or any(c['control']not in ('pressure','time','distance') for c in combination['scaling']) or any(c['control']not in ('random','strokeRandom') for c in combination['additive']):continue
                    combination['policy']='native-hue-v1'
                if strength!=1 and single_tilt:
                    controls[0]['strength']=strength
                elif strength!=1 and tilt_group is None and option=='h':
                    curve=controls[0].get('curve')
                    if isinstance(curve,dict):curve['samples']=[.5+strength*(x-.5) for x in curve['samples']]
                    elif isinstance(curve,list):controls[0]['curve']=[[x,.5+strength*(y-.5)] for x,y in curve]
                    else:continue
                elif strength!=1 and tilt_group is None:
                    # KisHSVOption applies the stored strength twice around
                    # neutral for saturation/value after sizeLikeValue().
                    if 'combine' in controls[0]:
                        combination=controls[0]['combine']
                        if (combination['mode']!='product' or len(combination['scaling'])!=1 or len(combination['additive'])!=1 or combination['scaling'][0]['control'] not in ('pressure','speed','time','distance') or combination['additive'][0]['control'] not in ('random','strokeRandom')):continue
                        combination['policy']='native-hsv-strength-v1';combination['constant']=strength
                        curve=None
                    else:curve=controls[0]['curve']
                    if curve is None:pass
                    elif isinstance(curve,dict):curve['samples']=[(1-strength)/2+strength*strength*x for x in curve['samples']]
                    else:controls[0]['curve']=[[x,(1-strength)/2+strength*strength*y]for x,y in curve]
                notes.extend(local)
                behavior.setdefault('colorAdjustment',{})[target]=controls[0]
                color_decoded.append('Pressure'+option)
                notes.append(compatibility('hsvAdjustment.'+option,'Per-dab signed HSV adjustment retains supported sensor combinations; U8 colorspace quantization and vendor random sequence remain approximate.'))
    ratio_decoded=False
    if enabled(params.get('PressureRatio')):
        controls=size_like_controls(params,'Ratio',notes,allow_time=timed_input)
        value=clamp(numeric(params.get('RatioValue'),1))
        # Existing local-Y roundness divides the tip aspect, preserving the
        # native base generator ratio rather than applying it to diameter.
        controls.append({'control':'off','minimum':0,'jitter':0,'curve':[[0,value],[1,value]]})
        if len(controls)<=4:
            behavior.setdefault('modulations',{})['roundness']=controls
            ratio_decoded=True
            notes.append(compatibility('ratioDynamics','Native local-Y ratio and independent sensors retained; Grafetto minimum roundness .02 and maximum aspect20 approximate near-zero native ratios.'))
    rotation_decoded=False
    rotation_static=False
    ordered_rotation_pressure_in = False
    single_fuzzy_rotation = None
    root_pixel_pen = engine == 'paintbrush' and depth == 0 and not enabled(params.get('MaskingBrush/Enabled'))
    if enabled(params.get('PressureRotation'))and not enabled(params.get('RotationUseCurve','true')):
        # Native checked Rotation with UseCurve=false has no sensor components:
        # rotationLikeValue returns zero, apply maps it to a half-turn.
        d['tip']['angle']=math.remainder(d['tip']['angle']-math.pi,2*math.pi)
        rotation_decoded=True;rotation_static=True
        notes.append(compatibility('RotationConstant','Checked Rotation with a disabled sensor curve retains its native constant half-turn; saved sensor data is inactive.','supported'))
    if enabled(params.get('PressureRotation')) and enabled(params.get('RotationUseCurve','true')):
        rotation_sensors=sensor_nodes(params, 'Rotation', xml)
        rotation_sensor_ids = {node.get('id') for node in rotation_sensors}
        ordered_rotation_pressure_in = root_pixel_pen and {'fuzzy', 'pressurein'} <= rotation_sensor_ids
        rotation_pressure_in = root_pixel_pen and ('fuzzy' not in rotation_sensor_ids or ordered_rotation_pressure_in)
        strength=numeric(params.get('RotationValue'),1)
        # A single additive direction sensor: C(u) is evaluated BEFORE the
        # native additive conversion and strength. Angle offsets are modulo2pi.
        if (not _DEFORM_ROTATION.get() and len(rotation_sensors)==1 and rotation_sensors[0].get('id')=='ascension'
                and -1<=strength<=1):
            rotation_notes=[]
            controls=sensor_controls(params,'Rotation',rotation_notes,allow_time=timed_input)
            notes.extend(note for note in rotation_notes if note['status']=='unsupported')
            if len(controls)==1:
                control=controls[0];curve=control['curve']
                transform=lambda value:.5+strength*(value-.5)
                if isinstance(curve,list):
                    mapped=[[x,transform(y)] for x,y in curve]
                else:
                    mapped={**curve,'samples':[transform(value) for value in curve['samples']]}
                    # Direction input is normalized unsigned0..1; the mapped
                    # additive output must not restore a signed sensor value.
                    mapped.pop('preserveInputSign',None)
                behavior.setdefault('dynamics',{})['angle']={**control,'control':'tiltDirection','curve':mapped}
                rotation_decoded=True
                notes.append(compatibility('RotationCurve','Single additive tilt-direction response compiled before native angle strength; raw tilt direction includes neutral zero-tilt orientation.'))
    def single_rotation_curve(node):
        definition=params.get('RotationSensor') or ''
        return effective_curves(params,'Rotation',definition,[node])[0]

    # Native fuzzy is additive [-1,1]. C(u) is evaluated in unsigned space,
    # then mapped back before RotationValue. Physical Qt rotation is
    # -pi + strength*pi*(2*C(u)-1); do not turn a shaped distribution into
    # an uncurved jitter or use a pressure controller as its random source.
    if (not rotation_decoded and enabled(params.get('PressureRotation'))
            and enabled(params.get('RotationUseCurve','true'))
            and not _DEFORM_ROTATION.get() and len(rotation_sensors)==1 and rotation_sensors[0].get('id')=='fuzzy'
            and -1<=strength<=1):
        node=rotation_sensors[0]
        curve=single_rotation_curve(node)
        transfer=native_sensor_transfer(curve)
        transform=lambda value:.5+strength*(value-.5)
        if isinstance(transfer,list): mapped=[[x,transform(y)] for x,y in transfer]
        else:
            mapped={**transfer,'samples':[transform(value) for value in transfer['samples']]}
            mapped.pop('preserveInputSign',None)
        behavior.setdefault('dynamics',{})['angle']={'control':'random','minimum':0,'jitter':0,'curve':mapped}
        if root_pixel_pen:
            single_fuzzy_rotation = {
                'strength': strength,
                'additive': [{'control': 'random', 'minimum': 0, 'jitter': 0, 'curve': transfer}],
            }
        rotation_decoded=True
        notes.append(compatibility('RotationFuzzy','Native per-dab additive random angle and response curve retained; deterministic Grafetto RNG differs from Krita random sequence.'))
    if (not rotation_decoded and enabled(params.get('PressureRotation'))
            and enabled(params.get('RotationUseCurve','true')) and len(rotation_sensors)==1
            and not _DEFORM_ROTATION.get() and rotation_sensors[0].get('id')=='drawingangle'):
        node=rotation_sensors[0]
        curve=single_rotation_curve(node)
        if native_sensor_transfer(curve)==[[0,0],[1,1]] and not drawing_angle_flag(node,'lockedAngleMode')and not(COMPONENT190.get()and drawing_angle_flag(node,'fanCornersEnabled')):
            offset=drawing_angle_offset(node)
            if -360<=offset<=360:
                d['tip']['angle']=math.remainder(d['tip']['angle']+math.radians(offset),2*math.pi)
                behavior['rotation']={'follow':1,'random':'none'}
                rotation_decoded=True
                notes.append(compatibility('RotationDrawingAngle','Absolute drawing direction and angle offset retained for identity sensor curve; corner fanning and locked-angle mode are not reproduced.'))
    if (not rotation_decoded and enabled(params.get('PressureRotation'))
            and enabled(params.get('RotationUseCurve','true'))
            and -1<=strength<=1 and 1<=len(rotation_sensors)<=16
            and all(node.get('id') in ('fuzzy','fuzzystroke','ascension','pressure','declination','xtilt','ytilt','speed','time','fade','distance')+ (('rotation','tangentialpressure','pressurein','perspective')if COMPONENT190.get()or _ADAPTER_SENSORS.get()and not depth else('rotation','tangentialpressure','perspective')if root_pixel_pen else()) + (('pressurein',) if rotation_pressure_in else ()) for node in rotation_sensors)):
        controls=sensor_controls(params,'Rotation',notes,allow_time=timed_input,allow_recorded_pen=root_pixel_pen,allow_pressure_in=rotation_pressure_in)
        if len(controls)==len(rotation_sensors):
            ordered = ordered_sensor_controls((node.get('id') for node in rotation_sensors), controls)
            additive = [{**c, **({'control':'tiltDirection'} if name == 'ascension' else {})}
                        for name, c in ordered if name in ('fuzzy','fuzzystroke','ascension','rotation')]
            scaling = [c for name, c in ordered if name not in ('fuzzy','fuzzystroke','ascension','rotation')]
            behavior['rotation']={'follow':0,'random':'none','composition':{'strength':strength,'additive':additive,**({'scaling':scaling} if scaling else {})}}
            curve_mode=sensor_curve_mode(params.get('RotationcurveMode'))
            if curve_mode:behavior['rotation']['composition']['scalingMode']={1:'sum',2:'max',3:'min',4:'difference'}[curve_mode]
            rotation_decoded=True
            notes.append(compatibility('RotationComposition','Native signed additive minus scaling rotation retained; per-stroke random is option-keyed, deterministic Grafetto random sequences differ from Krita.'))
    if (not rotation_decoded and depth==0 and enabled(params.get('PressureRotation'))and enabled(params.get('RotationUseCurve','true'))
            and -1<=strength<=1
            and 1<=len(rotation_sensors)<=16 and sum(node.get('id')=='drawingangle'for node in rotation_sensors)==1
            and all(node.get('id')in('drawingangle','fuzzy','fuzzystroke','ascension','pressure','declination','xtilt','ytilt','speed','time','fade','distance')+(('rotation','tangentialpressure','pressurein','perspective')if COMPONENT190.get() or _DEFORM_ROTATION.get() else('rotation','tangentialpressure','perspective') if root_pixel_pen else('perspective',))+(('pressurein',) if rotation_pressure_in else ()) for node in rotation_sensors)):
        local=[];controls=sensor_controls(params,'Rotation',local,allow_time=timed_input,allow_recorded_pen=root_pixel_pen,allow_pressure_in=rotation_pressure_in)
        if len(controls)==len(rotation_sensors)and not any(n['status']=='unsupported'for n in local):
            index=next(i for i,node in enumerate(rotation_sensors)if node.get('id')=='drawingangle');node=rotation_sensors[index]
            offset=drawing_angle_offset(node);locked=drawing_angle_flag(node,'lockedAngleMode')
            if not -360<=offset<=360:raise ValueError('Invalid DrawingAngle offset')
            composition={'strength':strength,'additive':[],'scaling':[],'absolute':{'locked':locked,'angleOffset':offset,'curve':controls[index]['curve']}}
            for sensor_name, c in ordered_sensor_controls((node.get('id') for node in rotation_sensors), controls):
                if sensor_name == 'drawingangle':
                    continue
                group = 'additive' if sensor_name in ('fuzzy','fuzzystroke','ascension','rotation') else 'scaling'
                composition[group].append({**c, **({'control':'tiltDirection'} if sensor_name == 'ascension' else {})})
            mode=sensor_curve_mode(params.get('RotationcurveMode'))
            if mode:composition['scalingMode']={1:'sum',2:'max',3:'min',4:'difference'}[mode]
            policy={'version':1,'initialDirection':'cursorHistory'}
            fan = None if _DEFORM_ROTATION.get() else drawing_angle_fan(node)
            if fan is not None:
                policy['fanCorners'] = fan
            behavior['rotation']={'follow':0,'random':'none','composition':composition};behavior['strokeInput']=policy
            rotation_decoded=True;notes.extend(local)
            notes.append(compatibility('RotationAbsolute','Drawing-angle curve, offset and locked initial direction combine with additive/scaling groups. Author cursor history and optional raw-angle fan requests are recorded; replay never reads peer cursor/UI state.'))
    mirror_axes=[clock_enabled(params, key)for key in ('HorizontalMirrorEnabled','VerticalMirrorEnabled')]
    if enabled(params.get('PressureMirror')) and any(mirror_axes):
        mirror_notes=[]
        controls=size_like_controls(params,'Mirror',mirror_notes,allow_time=timed_input)
        notes.extend(mirror_notes)
        value=numeric(params.get('MirrorValue'),1)
        if not math.isfinite(value)or not 0<=value<=1:raise ValueError('Invalid MirrorValue')
        if not enabled(params.get('MirrorUseCurve','true'))or controls and not any(n['status']=='unsupported'for n in mirror_notes):
            behavior['mirror']={'horizontal':mirror_axes[0],'vertical':mirror_axes[1],'value':value}
            if controls:behavior['mirror']['dynamics']=controls
            notes.append(compatibility('mirror','One size-like response controls enabled horizontal/vertical mask flips at threshold0.5, before texture. Original mask/material channels retained; subpixel hot-spot rounding can differ.'))
    if enabled(params.get('PressureScatter')):
        amount=clamp(numeric(params.get('ScatterValue',params.get('Scattering/Amount')),5),0,5)
        x=enabled(params.get('Scattering/AxisX','true'));y=enabled(params.get('Scattering/AxisY','true'))
        if x or y:
            d['scatter']={'count':1,'radius':amount,'scale':1,'sizeJitter':0,'angleJitter':0,'flowJitter':0}
            if amount==0 and enabled(params.get('OpacityUseCurve','true')) and 'fuzzy' in params.get('OpacitySensor',''):
                notes.append(compatibility('scatterRandomOrder','Checked zero scatter consumes native random draws before fuzzy opacity. Grafetto random streams can produce different samples.'))
            behavior['scatter']={'countJitter':0,'bothAxes':x and y,'placement':'xyUniform' if x and y else 'pathUniform' if x else 'normalUniform'}
            notes.append(compatibility('scatter','Native axis-selected uniform placement and full diameter amplitude retained; deterministic Grafetto RNG and nominal diameter differ from native RNG and integer dab-bbox diameter.'))
        else:
            behavior.get('modulations',{}).pop('scatter',None)
    texture_mode=qt_text_int(params.get('Texture/Pattern/TexturingMode','0'))
    textured=enabled(params.get('Texture/Pattern/Enabled'))
    if textured and texture_mode not in range(16):
        # The default switch branch leaves the dab unchanged.
        notes.append(compatibility('textureApplication',f'Native texturing mode {texture_mode} is outside the Krita enum; no texture is applied.','supported'))
    elif textured:
        # KisEmbeddedTextureData::read takes QFileInfo::fileName before lookup.
        filename=params.get('Texture/Pattern/PatternFileName','').rsplit('/',1)[-1]
        try:
            # Krita matches md5sum case-sensitively against lowercase hex and
            # decodes PatternMD5 with lenient QByteArray::fromBase64.
            pattern_md5=params.get('Texture/Pattern/PatternMD5Sum','')
            if not pattern_md5:
                pattern_md5=qt_from_base64(params.get('Texture/Pattern/PatternMD5','')).hex()
            if not re.fullmatch(r'[0-9a-f]{32}',pattern_md5):pattern_md5=''
            payload, resolved_name=resource(filename, pattern=True, md5=pattern_md5, name=params.get('Texture/Pattern/Name',''))
            mask=_texture_raster(payload,resolved_name)
            if name_matched:notes.append(compatibility('patternNameLookup','Name matched a captured bundle or KPP pattern; Krita global resources and registration may select differently.','approximate'))
            if resolved_name.lower().endswith(('.jpg','.jpeg')):
                notes.append(compatibility('patternJpegCodec','JPEG decoded with Pillow; Qt codec, color profile, and rounding may differ.','approximate'))
            if resolved_name.lower().endswith(('.bmp','.tif','.tiff')):
                notes.append(compatibility('patternRasterFormat','BMP/TIFF pattern decoded with Pillow; Qt codec, color profile, alpha and multipage behavior may differ from Krita.','approximate'))
        except ValueError as error:
            # KisEmbeddedTextureData::loadLinkedPattern falls back to the
            # embedded payload on FailedLink, including a name-only miss.
            embedded=params.get('Texture/Pattern/Pattern','')
            missing_link = str(error).startswith((
                'Missing Krita resource:', 'Unsupported unresolved Krita pattern name:'
            ))
            if not missing_link:
                raise
            if embedded:
                if len(embedded)>MAX_XML:
                    raise ValueError('Embedded Krita pattern exceeds limit')
                payload=qt_from_base64(embedded)
                embedded_name = 'embedded.pat' if payload[20:24] == b'GPAT' else 'embedded.png'
                mask = raster(payload, embedded_name)
            elif (engine == 'paintbrush' and depth == 0 and _allow_texture_material
                  and not COMPONENT190.get() and not archive_external
                  and root.find('resources') is None
                  and texture_mode == 0 and not clock_enabled(params, 'MaskingBrush/Enabled')
                  and (filename or params.get('Texture/Pattern/Name'))):
                # The native stroke keeps painting when KisTextureProperties
                # cannot resolve a linked pattern and has no embedded fallback.
                textured = False
                params['Texture/Pattern/Enabled'] = 'false'
                notes.append(compatibility('missingTexture', 'Linked Krita pattern unavailable; the Pixel stroke uses an untextured tip.', 'supported'))
            else:
                raise
    if textured and texture_mode in range(16):
        # Native Color Smudge passes textureFlags=None. This substitution is
        # BEFORE preserveAlpha/tone/cutoff selection, not a colour-texture mode.
        if engine=='colorsmudge' and texture_mode in (2,3):
            captured_texture_mode=texture_mode
            texture_mode=1
            notes.append(compatibility('nativeTextureModeFallback','Native Color Smudge does not enable Lightness/Gradient texture flags; captured raw mode '+str(int(captured_texture_mode))+' uses SUBTRACT before scalar pattern preprocessing. No palette is read by this texture mode.','supported'))
        # KisStrengthOption is checkable: unchecked (also the missing-key
        # default) returns1 before reading strength or sensors. UseCurve is
        # independent: stale enabled curves must not revive an unchecked option.
        texture_strength_enabled=enabled(params.get('PressureTexture/Strength/'))
        texture_strength=clamp(numeric(params.get('Texture/Strength/Value'),1)) if texture_strength_enabled else 1
        texture_modes={0:'multiply',1:'subtract',4:'darken',5:'overlay',6:'colorDodge',7:'colorBurn',8:'linearDodge',9:'linearBurn',10:'hardMixPhotoshop',11:'hardMixSofterPhotoshop'}
        if COMPONENT191.get() or COMPONENT190.get() and _masking_painter:texture_modes.update({12:'height',13:'linearHeight',14:'heightPhotoshop',15:'linearHeightPhotoshop'})
        texture_supported=texture_mode in (0,1)or(engine=='paintbrush'and _allow_texture_material and texture_mode in(2,3))or(engine in('paintbrush','colorsmudge')and texture_mode in texture_modes)
        if texture_supported:
            prefix='Texture/Pattern/'
            material = texture_mode in (2,3)
            source_has_alpha = material and pattern_has_alpha(mask)
            scale=numeric(params.get(prefix+'Scale'),1)
            if scale<0: raise ValueError('Negative Krita texture scale')
            grid=native_pattern_size(mask.size,scale)
            if max(grid)>8192: raise ValueError('Krita texture native period exceeds8192')
            native_width=grid[0]
            target=grid
            if max(grid)>2048:
                ratio=2048/max(grid);target=tuple(max(2,math.floor(v*ratio+.5)) for v in grid)
                warnings.append('Krita scaled pattern exceeds2048; downsampled preserving aspect and native world period')
                notes.append(compatibility('textureResolution','Scaled pattern downsampled to2048; native detail and rounded aspect differ.','unsupported'))
            if target!=mask.size:
                mask=resample_pattern(mask,target)
            authored_pattern=mask
            tone={'brightness':numeric(params.get(prefix+'Brightness'),0),
                  'contrast':numeric(params.get(prefix+'Contrast'),1),
                  'neutral_point':numeric(params.get(prefix+'NeutralPoint'),.5),
                  'invert':enabled(params.get(prefix+'Invert')),
                  'cutoff_policy':int(numeric(params.get(prefix+'CutoffPolicy'),0)),
                  'cutoff_left':int(numeric(params.get(prefix+'CutoffLeft'),0)),
                  'cutoff_right':int(numeric(params.get(prefix+'CutoffRight'),255))}
            compiled=preprocess_texture(authored_pattern, **tone, preserve_alpha=material, source_has_alpha=source_has_alpha)
            pattern_alpha=(compiled.getchannel('A') if compiled.mode=='RGBA'else Image.new('L',compiled.size,255)) if texture_mode in(2,3) else None
            mask=compiled.getchannel('R') if compiled.mode=='RGBA' else compiled
            erase_pattern=preprocess_texture(authored_pattern,**{**tone,'invert':not tone['invert']}) if (engine=='paintbrush'and texture_mode not in(2,3)or engine=='colorsmudge'and _allow_texture_material and depth==0 and eraser and enabled(params.get('SmudgeRateUseNewEngine','false'))and numeric(params.get(prefix+'TexturingMode'),0)in(0,1)) and enabled(params.get(prefix+'AutoInvertOnErase')) else None
            if COMPONENT191.get()and engine=='colorsmudge'and texture_mode not in(2,3)and enabled(params.get(prefix+'AutoInvertOnErase')):
                erase_pattern=preprocess_texture(authored_pattern,**{**tone,'invert':not tone['invert']})
            erase_alpha=None
            if (COMPONENT191.get() or COMPONENT190.get() and _masking_painter) and texture_mode in (2,3) and enabled(params.get(prefix+'AutoInvertOnErase')):
                erase_compiled=preprocess_texture(authored_pattern,**{**tone,'invert':not tone['invert']}, preserve_alpha=True, source_has_alpha=source_has_alpha)
                # Opaque grayscale/RGB patterns have no alpha channel and the
                # preserving preprocessor returns an L image. Mirror the
                # normal material path's implicit-opaque representation.
                erase_pattern=erase_compiled.getchannel('R') if erase_compiled.mode=='RGBA' else erase_compiled
                erase_alpha=erase_compiled.getchannel('A') if erase_compiled.mode=='RGBA' else Image.new('L',erase_compiled.size,255)
            width,height=mask.size
            pot=max(2,1<<(max(width,height)-1).bit_length())
            padded=Image.new('L',(pot,pot));padded.paste(mask,(0,0))
            aid=catalog.asset(padded,warnings,grain=True)
            alpha_id=None
            if pattern_alpha is not None:
                alpha_padded=Image.new('L',(pot,pot));alpha_padded.paste(pattern_alpha,(0,0));alpha_id=catalog.asset(alpha_padded,warnings,grain=True)
            offset={axis:clamp(numeric(params.get(prefix+'Offset'+axis.upper()),0),-8192,8192) for axis in ('x','y')}
            offset.update(randomX=enabled(params.get(prefix+'isRandomOffsetX')),randomY=enabled(params.get(prefix+'isRandomOffsetY')))
            d['texture']={'id':aid,'strength':texture_strength,
                          'periodPx':native_width,'patternSize':{'width':width,'height':height},
                          **({'material':{'kind':'gradient'if texture_mode==3 else'lightness','alpha':alpha_id}}if texture_mode in(2,3) else{'application':{'mode':texture_modes[texture_mode],'soft':enabled(params.get(prefix+'UseSoftTexturing'))}}),'offset':offset}
            if erase_pattern is not None:
                erase_padded=Image.new('L',(pot,pot));erase_padded.paste(erase_pattern,(0,0))
                d['texture']['eraseId']=catalog.asset(erase_padded,warnings,grain=True);d['version']=max(d['version'],77)
                if erase_alpha is not None:
                    alpha_padded=Image.new('L',(pot,pot));alpha_padded.paste(erase_alpha,(0,0));d['texture']['material']['eraseAlpha']=catalog.asset(alpha_padded,warnings,grain=True)
                notes.append(compatibility('textureEraseInvert','Paired normal/erase pattern is compiled before neutral-point remap and cutoff; recorded effective erasing selects the resource.','supported'))
            if texture_mode not in (0,1):d['version']=max(d['version'],75)
            if any(abs(numeric(params.get(prefix+'Offset'+axis),0))>8192 for axis in ('X','Y')):
                notes.append(compatibility('textureOffset','Native offset exceeds bounded8192 and was clamped.','unsupported'))
            if offset['randomX'] or offset['randomY']:
                notes.append(compatibility('textureRandomOffset','Per-stroke pattern phase uses deterministic Grafetto RNG rather than Krita RNG.'))
            if enabled(params.get(prefix+'AutoInvertOnErase'))and erase_pattern is None:
                notes.append(compatibility('textureEraseInvert','Automatic texture inversion on erasing is not implemented.','unsupported'))
            texture_pressurein=(engine=='paintbrush' and depth==0 and not COMPONENT190.get() and _SOURCE_SCOPE.get() is not None and _SOURCE_SCOPE.get()[0]=='paintbrush' and not eraser and texture_mode in (0,1,4,5,6,7,8,9,10,11) and str(params.get('MaskingBrush/Enabled','')).lower() in ('','0','false'))
            controls=sensor_controls(params,'Texture/Strength/',notes,allow_time=timed_input,allow_pressure_in=texture_pressurein) if texture_strength_enabled else []
            if controls: behavior.setdefault('modulations',{})['grainDepth']=controls
            if texture_mode in(2,3) and any('combine'in c for c in controls):d['texture']['strength']=1
            if texture_mode in(2,3) and any(n['status']=='unsupported'and n['feature'].startswith('Texture/Strength/') for n in notes):raise ValueError('Unsupported Texture Lightness108 strength sensors')
            notes.append(compatibility('texture','Native pattern grid, phase and strength retained; texture Lightness108 consumes independent gray/alpha planes.'if texture_mode==2 else'Native pattern grid, phase and strength retained; texture Gradient111 consumes independent gray/alpha with gesture-captured CurrentGradient.'if texture_mode==3 else'Native alpha-operation parameters and grid retained; GPU filtering/byte quantization require native comparison.'))
        else:
            aid=catalog.asset(mask,warnings,grain=True)
            d['texture']={'id':aid,'strength':texture_strength,'periodPx':clamp(mask.width*numeric(params.get('Texture/Pattern/Scale'),1),1,4096)}
            notes.append(compatibility('textureApplication','Unsupported native texturing mode '+str(texture_mode)+'; previous grain approximation retained.','unsupported'))
    gradient_decoded=False
    if engine=='colorsmudge':
        # KisBrushBasedPaintOpSettings::paintIncremental(): a present non-BUILDUP
        # PaintOpAction makes the stroke indirect even though the Color Smudge UI has no switch.
        action_node=next((p for p in root.findall('param') if p.get('name')=='PaintOpAction'),None)
        if depth==0 and action_node is not None:
            from brush_numeric import qt_paintop_action
            if qt_paintop_action(_qt_guard_text(action_node) or '',bytearray=action_node.get('type')=='bytearray')=='2':
                notes.append(compatibility('colorSmudgePaintingMode','Saved Wash needs the whole native Color Smudge193 stroke-scratch lowering; this direct path smudges the layer.','unsupported'))
        # Krita's checkable rate options default unchecked. A disabled colour
        # rate contributes no foreground paint; disabled smudge means full pickup.
        # Source semantics (independent mapping, no vendor implementation copied):
        # KDE/krita plugins/paintops/colorsmudge/kis_colorsmudgeop.cpp,
        # libpaintop/KisKritaSensorPack.cpp and KisCurveOptionData.h.
        # Enabled but missing Value defaults to the option range maximum (1).
        try:
            raw_color_rate=float(params.get('ColorRateValue',1))
        except (ValueError,TypeError):
            raise ValueError('Invalid raw native ColorRateValue')
        if not math.isfinite(raw_color_rate) or enabled(params.get('PressureColorRate')) and not 0<=raw_color_rate<=1:
            raise ValueError('Raw native ColorRateValue outside0..1')
        color_rate=raw_color_rate if enabled(params.get('PressureColorRate')) else 0
        try:
            raw_smudge_rate=float(params.get('SmudgeRateValue',1))
        except (ValueError,TypeError):
            raise ValueError('Invalid raw native SmudgeRateValue')
        # Unchecked Smudge Rate sends effective rate=1, but its saved strength
        # also enters legacy colorRateOpacity. That extra value is inert only
        # in this bounded case where Color Rate is also unchecked (zero).
        inactive_rates=not enabled(params.get('PressureSmudgeRate')) and not enabled(params.get('PressureColorRate'))
        if not math.isfinite(raw_smudge_rate) or not inactive_rates and not 0<=raw_smudge_rate<=1:
            raise ValueError('Raw native SmudgeRateValue outside0..1')
        smudge_rate=raw_smudge_rate if enabled(params.get('PressureSmudgeRate')) else 1
        d['model']='mixer';d['mixer']={'load':color_rate,'pickup':smudge_rate,'strength':1,
                                    'initialLoad':color_rate,'smearAlpha':enabled(params.get('SmudgeRateSmearAlpha','true'))}
        # Both pure and foreground canvas paths require this same native
        # canvas ALPHAMASK strategies. Material/interstroke/overlay need separate sources.
        merged_paint = enabled(params.get('MergedPaint'))
        use_new_engine = enabled(params.get('SmudgeRateUseNewEngine'))
        modern = use_new_engine or 'color' in d['tip'] or 'material' in d['tip']
        foreground_modes={'grain_merge':'grainMerge','grain_extract':'grainExtract','negation':'negation'}
        legacy_foreground=not modern and mode in('multiply','screen','overlay','darken','lighten','add','linear_dodge','subtract','dodge','burn')
        previous_canvas=(numeric(params.get('SmudgeRateMode'),0) in (0,1)
                         and (application==0 or 'color' in d['tip'] or 'material' in d['tip'])
                         and (eraser or params.get('CompositeOp','normal')=='normal' or (modern and (mode in modes or mode in foreground_modes)) or legacy_foreground))
        if previous_canvas:
            d['mixer'].update(source='projectionCanvas' if merged_paint and 'material' not in d['tip'] else 'previousCanvas',load=0,initialLoad=0)
            if d['mixer']['source']=='projectionCanvas':notes.append(compatibility('mergedPaint','Captured visible-layer order/opacity and historical source reads; a gesture-local RGBA8 overlay retains dab feedback for both Build-up and Wash.'))
            if modern: d['mixer']['algorithm']='krita-stamp' if 'color' in d['tip'] else 'krita-mask'
            if modern and mode=='hard_mix_photoshop':
                notes=[note for note in notes if note['feature']!='hardMixPhotoshop']
                d['mixer']['colorRateComposite']='hardMixPhotoshop'
                behavior['rendering']['blendMode']='normal'
                d['version']=max(d['version'],65)
                notes.append(compatibility('colorRateComposite','Native strict U8 Photoshop Hard Mix is applied only to foreground paint; canvas feedback and final transfer keep their own strategy.','supported'))
            if (modern and mode in foreground_modes) or legacy_foreground:
                notes=[note for note in notes if note['feature']!='blendMode']
                d['mixer']['colorRateComposite']=foreground_modes[mode] if modern else 'add' if mode=='linear_dodge' else mode
                behavior['rendering']['blendMode']='normal'
                notes.append(compatibility('colorRateComposite','Foreground-only composition; feedback and final transfer retain the selected modern/legacy strategy. U8 colour-profile and native byte rounding differ.','supported'))
            if eraser:
                d['mixer']['colorRateComposite']='erase'
                behavior['rendering']['blendMode']='normal'
                notes.append(compatibility('colorRateComposite','Foreground erase preserves smear/dull feedback and final transfer; zero Color Rate remains a pure blender. Native byte/colour-profile differences remain.','supported'))
            if 'material' in d['tip']:
                checked=enabled(params.get('PressurePaintThickness'))
                thickness=numeric(params.get('PaintThicknessValue'),1) if checked else 1
                if not 0<=thickness<=1:raise ValueError('Native Paint Thickness outside0..1')
                d['mixer']['paintThickness']={'value':thickness,'mode':'overwrite' if not checked or numeric(params.get('PaintThicknessThicknessMode'),2)==1 else 'overlay'}
                if checked:
                    controls=size_like_controls(params,'PaintThickness',notes,allow_time=timed_input)
                    if controls:d['mixer']['paintThickness']['dynamics']=controls
                if merged_paint:notes.append(compatibility('materialMergedPaint','Native LIGHTNESSMAP ignores the MergedPaint option and reads its own unshaded layer.','supported'))
                notes.append(compatibility('colorSmudgeMaterial','Separate unshaded colour and height persist in tile state, checkpoints and network snapshots; native16-bit colour, height/mask byte rounding and colour profile differ.'))

            # Native has no FlowOption in Color Smudge. Opacity is already in
            # dab.opacity, and is used in two distinct native composition stages.
            d['flow']=1;d['flowByPressure']=[[0,1],[1,1]]
            behavior.get('modulations',{}).pop('flow',None)
            if color_rate>0:
                foreground={'rate':color_rate if modern else clamp(max(1-raw_smudge_rate,.2)*color_rate)}
                controls=size_like_controls(params,'ColorRate',notes,allow_time=timed_input)
                if controls: foreground['dynamics']=controls
                if enabled(params.get('PressureGradient')) and 'color' not in d['tip']:
                    position=numeric(params.get('GradientValue'),1)
                    if not 0<=position<=1:raise ValueError('Native gradient position outside0..1')
                    foreground.update(value=position)
                    position_controls=size_like_controls(params,'Gradient',notes,allow_time=timed_input)
                    if position_controls:foreground['positionDynamics']=position_controls
                    foreground={'gradient':foreground}
                    notes.append(compatibility('foregroundGradient','Gradient position and alpha use a gesture-captured 256-sample canvas resource before HSV; the default is Foreground to Transparent. Canvas selection is external to KPP.'))
                d['mixer']['foreground']=foreground
            if enabled(params.get('PressureGradient')):
                gradient_decoded=True
                if 'color' in d['tip']:notes.append(compatibility('foregroundGradient','Native RGB stamp pigment does not use the foreground paintColor gradient.','supported'))
            if numeric(params.get('SmudgeRateMode'),0)==1:
                radius = numeric(params.get('SmudgeRadiusValue'), 3)
                if numeric(params.get('SmudgeRadiusVersion'), 1) < 2:
                    radius /= 100
                # Krita reads the option bound from the saved engine flag, even
                # when the actual stamp or lightness strategy is always modern.
                maximum = 1 if use_new_engine else 3
                sampling = {'mode': 'maskMean' if modern else 'adaptiveMean', 'radius': 0}
                d['mixer']['sampling'] = sampling
                if enabled(params.get('PressureSmudgeRadius')):
                    radius = clamp(radius, 0, maximum)
                    # Generic size-like combinations clamp to [0,1] and return
                    # a multiplier. Normalize the constant by the native bound,
                    # so multiplying by radius restores the original units.
                    radius_params = {**params, 'SmudgeRadiusValue': str(radius / maximum)}
                    controls = size_like_controls(radius_params, 'SmudgeRadius', notes, allow_time=timed_input)
                    if controls:
                        sampling.update(radius=radius, radiusDynamics=controls)
                    else:
                        sampling['radius'] = min(radius, 1) if modern else radius
                notes.append(compatibility('colorSmudge','Legacy normal ALPHAMASK dulling uses adaptive uniform Halton sampling and optional foreground:1024-tap cap, bounded512px gather and premultiplied RGBA8/convergence metric differ from native colours.'))
            else:
                notes.append(compatibility('colorSmudge','Legacy normal ALPHAMASK smearing samples previous canvas with optional foreground; native mask/byte quantization require calibration.'))
            if modern:
                notes=[note for note in notes if note.get('feature')!='colorSmudge']
                notes.append(compatibility('colorSmudge','New ALPHAMASK feedback composition, squared dynamic Color Rate, Smearing/Dulling and mask-weighted mean. Adaptive mask-weighted Halton sampling with64/2% initial batch,16-tap convergence and radius retries;1024 taps/attempt and512px gather cap plus RGBA8 colour-space differences remain.'))
        else:
            d['tip'].pop('color',None)
            d['tip'].pop('material',None)
            notes.append(compatibility('colorSmudge','Unsupported native non-ALPHAMASK, overlay, non-normal or unknown-mode strategy; carried-pigment approximation retained.','unsupported'))
        if enabled(params.get('PressureSmudgeRate')):
            controls=size_like_controls(params,'SmudgeRate',notes,allow_time=timed_input)
            if controls:
                d['mixer']['pickupDynamics']=controls
                notes.append(compatibility('SmudgeRateCurve','Native smudge-rate natural-cubic response compiled to256-sample transfer; sensor normalization remains subject to calibration.'))
    if engine=='colorsmudge' and enabled(params.get('PressureSoftness')):
        notes.append(compatibility('softnessDynamics','Native Color Smudge requests dab softness1.0; saved Pixel Softness controls do not modify its mask.','supported'))
    source_type=params.get('ColorSource/Type','plain')
    source_has_plain_fallback=source_type in ('pattern','lockedpattern')
    darken_decoded=False;darken230=None
    # Root230 is closed to other colour options; combinations use the native policy.
    darken_combined=bool(behavior.get('colorAdjustment')) or source_has_plain_fallback or source_type in ('uniform_random','gradient')
    if engine=='paintbrush' and depth==0 and not COMPONENT190.get() and enabled(params.get('PressureDarken')) and not enabled(params.get('DarkenUseCurve','true')):
        strength=numeric(params.get('DarkenValue'),1)
        if 0<=strength<=1 and not d['tip'].get('color') and not behavior.get('dynamics',{}).get('brightness'):
            if darken_combined:
                behavior.setdefault('dynamics',{})['brightness']={'control':'off','minimum':0,'jitter':0,'combine':{'mode':'product','scaling':[],'additive':[],'policy':'native-darken-v1','constant':strength}}
                notes.append(compatibility('darken','Constant native darkening combined with other colour options; color space and byte rounding remain approximate.'))
            else:darken230=({'control':'off','minimum':0,'jitter':0},strength,[])
            darken_decoded=True
    if engine=='paintbrush' and enabled(params.get('PressureDarken')) and enabled(params.get('DarkenUseCurve','true')):
        strength=numeric(params.get('DarkenValue'),1);local=[]
        controls=size_like_controls(params,'Darken',local,allow_time=timed_input)
        # Native darkening multiplies RGB by 1 - computeSizeLikeValue() with
        # the full sensor composition; single plain curves keep root230.
        simple=(len(controls)==1 and controls[0].get('control') in ('pressure','speed','distance') and controls[0].get('jitter')==0 and 'combine' not in controls[0] and 'strength' not in controls[0])
        if (0<=strength<=1 and len(controls)==1 and (('combine' in controls[0]) if COMPONENT190.get() else not (simple and depth==0 and not darken_combined)) and not any(n['status']=='unsupported' for n in local) and not d['tip'].get('color') and not behavior.get('dynamics',{}).get('brightness')):
            control=controls[0]
            if 'combine' not in control:
                leaf='additive' if control.get('control') in ('random','strokeRandom') else 'scaling'
                control={'control':'off','minimum':0,'jitter':0,'combine':{'mode':'product','scaling':[],'additive':[],leaf:[control]}}
            control['combine'].update(policy='native-darken-v1',constant=strength)
            behavior.setdefault('dynamics',{})['brightness']=control
            notes.extend(local);darken_decoded=True
            notes.append(compatibility('darken','Krita sensor composition drives native darkening; random stream, color space and byte rounding remain approximate.'))
        elif (depth==0 and not COMPONENT190.get() and 0<=strength<=1 and len(controls)==1 and controls[0].get('control') in ('pressure','speed','distance') and controls[0].get('jitter')==0 and not any(n['status']=='unsupported' for n in local) and 'combine' not in controls[0] and 'strength' not in controls[0] and not d['tip'].get('color') and not behavior.get('dynamics',{}).get('brightness')):
            darken230=(controls[0],strength,local)
            darken_decoded=True
        elif (COMPONENT190.get() and 0<=strength<=1 and len(controls)==1 and not any(n['status']=='unsupported' for n in local)
                and 'combine' not in controls[0] and 'strength' not in controls[0]
                and not d['tip'].get('color') and not behavior.get('dynamics',{}).get('brightness')):
            controls[0]['strength']=-strength
            behavior.setdefault('dynamics',{})['brightness']=controls[0]
            notes.extend(local);darken_decoded=True
            notes.append(compatibility('darken','Native darkening uses captured input and stored strength and changes the selected colour before HSV; ICC/U8 rounding differs.'))
    active=[k for k in params if k.startswith('Pressure') and clock_enabled(params, k) and k not in ('PressureSize','PressureOpacity','PressureFlow','PressureScatter','PressureSmudgeRate') and not (k=='PressureSmudgeRadius' and 'sampling' in d.get('mixer',{})) and not (k=='PressureColorRate' and d.get('mixer',{}).get('source') in ('previousCanvas','projectionCanvas')) and not (k=='PressureTexture/Strength/' and (not enabled(params.get('Texture/Pattern/Enabled')) or (d.get('texture',{}).get('application')or d.get('texture',{}).get('material')))) and not (k=='PressureSpacing' and 'spacing' in behavior) and not (k=='PressureDarken' and darken_decoded) and not (k=='PressureRotation' and rotation_decoded) and not (k=='PressureRatio' and ratio_decoded) and not (k=='PressureMirror'and('mirror'in behavior or not any(mirror_axes))) and not (k=='PressureSharpness' and (d['tip'].get('alphaThreshold') or empty_auto_tip)) and k not in color_decoded and not (k=='PressureGradient' and gradient_decoded) and not (k=='PressurePaintThickness' and (d.get('mixer',{}).get('paintThickness') or engine=='colorsmudge')) and not (k=='PressureLightnessStrength' and (d['tip'].get('material') or engine=='colorsmudge')) and not (k=='PressureSoftness' and (engine=='colorsmudge' or 'softness'in behavior or gaussian_softness_noop)) and not (k=='PressureSmudgeRadius' and engine=='colorsmudge' and numeric(params.get('SmudgeRateMode'),0)==0)]
    # KisStrengthOptionData names its switch PressureTexture/Strength/ (with
    # the final slash). The old unsuffixed property is not read by Krita.
    if 'PressureTexture/Strength' in active:
        active.remove('PressureTexture/Strength')
        notes.append(compatibility('ignoredLegacyTextureStrength','The unsuffixed legacy texture-strength switch is not read by the native strength option.','supported'))
    # Pixel Brush does not construct ColorRate (a Color Smudge option), and
    # Rotation_previous is saved UI state, not a live rotation sensor switch.
    if engine=='paintbrush':
        active=[k for k in active if k not in ('PressureColorRate','PressureRotation_previous')]
        # KisBrush ignores softnessFactor for image tips; image-pipe frames use
        # the same image brush implementation, unlike auto-brush generators.
        if definition.get('type') in ('gbr_brush','png_brush') and 'PressureSoftness' in active:
            active.remove('PressureSoftness')
            notes.append(compatibility('ignoredBitmapSoftness','Krita image brush masks do not consume the Softness factor.','supported'))
        # Alpha-mask/auto tips do not use the Lightness Strength passed to
        # KisBrush; only the preserve-lightness material path consumes it.
        if (kind in ('auto_brush','gbr_brush','png_brush') and application==0
                and 'PressureLightnessStrength' in active):
            active.remove('PressureLightnessStrength')
            notes.append(compatibility('ignoredMaskLightness','Krita alpha-mask and auto-brush tips do not consume Lightness Strength.','supported'))
    # Plain Pixel Mix selects foreground/background before Darken and HSV.
    # KisColorSourceOptionData::read maps unknown IDs to PLAIN, but known
    # non-plain IDs retain their own behavior and must not enter this gate.
    source_known=source_type in ('plain','gradient','uniform_random','total_random','pattern','lockedpattern')
    source_is_plain=source_type=='plain' or not source_known
    mask_component_mix=COMPONENT190.get() and application==0
    if (engine=='paintbrush' and depth==0 and (not COMPONENT190.get() or mask_component_mix) and not radial_aa196 and not radial_aa199 and not radial_aa297 and enabled(params.get('PressureMix'))
            and (source_is_plain or source_has_plain_fallback)
            and params.get('CompositeOp','normal')=='normal' and not eraser
            and not enabled(params.get('MaskingBrush/Enabled')) and not clock_enabled(params,'PaintOpSettings/isAirbrushing')
            and not any(k in d for k in ('wet','texture','mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'))
            and not any(k in d['tip'] for k in ('color','material','animation','imageSampling'))):
        use_curve=sensor_flag(params.get('MixUseCurve','true'))
        mix_notes=[];controls=size_like_controls(params,'Mix',mix_notes)
        try:mix_value=float(params.get('MixValue','1'))
        except(ValueError,TypeError):mix_value=float('nan')
        if ((not use_curve or len(controls)==1) and math.isfinite(mix_value) and 0<=mix_value<=1
                and not any(n['status']=='unsupported' for n in mix_notes)):
            # An off control reads 1, so checked Mix with no curve uses its stored strength.
            control=controls[0] if use_curve else {'control':'off','minimum':0,'jitter':0}
            if set(control)=={'control','minimum','jitter','curve'} and control['control']=='pressure':
                behavior['colorMix']={'version':1,'value':mix_value,'pressure':control['curve']}
            else:
                if 'combine' not in control and control.get('control') in ('random','strokeRandom'):
                    control={'control':'off','minimum':0,'jitter':0,'combine':{'mode':'product','scaling':[],'additive':[control]}}
                if 'combine' in control:control['combine']['constant']=mix_value
                behavior['colorMix']={'version':2,'value':mix_value,'dynamic':control}
            active=[k for k in active if k!='PressureMix']
            notes.extend(mix_notes)
            if mask_component_mix and _masking_painter:
                notes.append(compatibility('maskingColorMix', 'Krita mixes the masking painter’s white foreground and black background before compositing the grayscale mask.', 'supported'))
            else:
                notes.append(compatibility('pixelColorMix197','Foreground/background mixing captures the author background for replay; native ICC and integer colour rounding may differ.'))
            if source_has_plain_fallback:
                notes.append(compatibility('patternColorSourceFallback','Krita uses plain foreground/background Mix when the canvas pattern is missing.','supported'))
            elif not source_known:
                notes.append(compatibility('nativeColorSourceFallback','The unrecognized ColorSource/Type resolves to PLAIN in Krita; the captured foreground/background mix uses this native fallback.','supported'))
    # KisGradientColorSource reads KisMixOption: unchecked means position 1.0.
    gradient_mix290=None;gradient_mix290_ok=True
    if source_type=='gradient' and 'PressureMix' in active:
        mix_notes=[];controls=size_like_controls(params,'Mix',mix_notes)
        try:mix_value=float(params.get('MixValue','1'))
        except(ValueError,TypeError):mix_value=float('nan')
        use_curve=sensor_flag(params.get('MixUseCurve','true'))
        if (math.isfinite(mix_value) and 0<=mix_value<=1 and (not use_curve or len(controls)==1)
                and not any(n['status']=='unsupported' for n in mix_notes)):
            gradient_mix290={'value':mix_value}
            if use_curve:
                control=controls[0]
                if set(control)=={'control','minimum','jitter','curve'} and control['control']=='pressure':
                    gradient_mix290['pressure']=control['curve']
                else:
                    if 'combine' not in control and control.get('control') in ('random','strokeRandom'):
                        control={'control':'off','minimum':0,'jitter':0,'combine':{'mode':'product','scaling':[],'additive':[control]}}
                    if 'combine' in control:control['combine']['constant']=mix_value
                    gradient_mix290['dynamic']=control
            active=[k for k in active if k!='PressureMix'];notes.extend(mix_notes)
        else:gradient_mix290_ok=False
    if engine=='paintbrush' and 'planes' in d['tip'].get('color',{}):
        ignored=[k for k in ('PressureDarken','PressureMix') if k in active]
        if ignored:
            active=[k for k in active if k not in ignored]
            notes.append(compatibility('imageStampColorOptions','Native IMAGESTAMP dabs use the brush image instead of the selected colour, so '+', '.join(k[8:] for k in ignored)+' has no effect.','supported'))
    if engine=='paintbrush' and COMPONENT190.get() and _masking_painter and application==0 and source_type in ('uniform_random','total_random'):
        active=[key for key in active if key!='PressureMix']
    if active:
        notes.append(compatibility('activeDynamics',', '.join(sorted(active)),'unsupported'))
    if enabled(params.get('MaskingBrush/Enabled')):
        child_root=ET.Element('Preset',{'paintopid':'paintbrush','name':'Masking component'})
        prefix='MaskingBrush/Preset/'
        for key,value in params.items():
            if key.startswith(prefix): ET.SubElement(child_root,'param',{'name':key[len(prefix):]}).text=value
        child_png=io.BytesIO();meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',ET.tostring(child_root,encoding='unicode'),zip=True)
        Image.new('L',(1,1)).save(child_png,format='PNG',pnginfo=meta)
        child_sampling_candidate={}
        child_result=preset(child_png.getvalue(),name,catalog,resources,depth+1,stroke_input=False,timed_input=inherited_timed_input,_allow_texture_material=False,_native_sampling_candidate=child_sampling_candidate)
        notes.extend({**note,'feature':'masking.'+note['feature']} for note in child_result['compatibility'])
        if stroke_input:
            child_params={key[len(prefix):]:value for key,value in params.items() if key.startswith(prefix)}
            try:
                if stroke_input_policy(child_params,xml,native_sensor_transfer) is not None:
                    notes.append(compatibility('masking.strokeInput','Independent child input law is not executed; source policy not emitted.','unsupported'))
            except ValueError as error:
                notes.append(compatibility('masking.strokeInput',str(error),'unsupported'))
        child=child_result['descriptor']
        #120 default API opt-in only when BOTH native components use checked
        # identity/unlocked/no-fan DrawingAngle. Never invent a root carrier.
        child_params={key[len(prefix):]:value for key,value in params.items()if key.startswith(prefix)}
        try:
            root_policy=stroke_input_policy(params,xml,native_sensor_transfer)
            child_policy=stroke_input_policy(child_params,xml,native_sensor_transfer)
        except ValueError:
            root_policy=child_policy=None
        identity_policy={'version':1,'initialDirection':'cursorHistory'}
        if depth==0 and engine=='paintbrush'and _allow_texture_material and root_policy==identity_policy and child_policy==identity_policy and behavior.get('rotation')=={'follow':1,'random':'none'}and child.get('behavior',{}).get('rotation')=={'follow':1,'random':'none'}:
            child_drawing_angle=child_png.getvalue()
        from native_mask190 import native_master_coefficient
        from native_timing195 import _native_bool
        master_enabled=enabled(params.get('MaskingBrush/UseMasterSize','true'))
        if _native_bool({'value':params.get('MaskingBrush/UseMasterSize','true')},'value') != master_enabled:
            raise ValueError('Unsupported native master size boolean')
        ratio=native_master_coefficient(root) if master_enabled else numeric(params.get('MaskingBrush/MasterSizeCoeff'),1)
        if master_enabled and not .01<=ratio<=8:
            # The old curve path cannot represent the native final-size cap.
            # Do not silently clamp a serialized coefficient into this range.
            raise ValueError('Native master size coefficient outside existing.01..8 bound')
        if not enabled(params.get('MaskingBrush/UseMasterSize','true')):
            child_definition=xml(params.get(prefix+'brush_definition',''))
            parent_generator=definition.find('MaskGenerator');child_generator=child_definition.find('MaskGenerator')
            if parent_generator is not None and child_generator is not None:
                ratio=auto_generator_diameter(child_generator,50)/max(1,auto_generator_diameter(parent_generator,50))
            else:
                notes.append(compatibility('maskingSize','Absolute size of linked masking tip requires calibration; saved master ratio used.'))
        ratio=clamp(ratio,.01,8)
        child['sizeByPressure']=scaled_curve(child['sizeByPressure'],ratio)
        if master_enabled and child.get('tip',{}).get('generatorSize')=={'version':1,'authoredDiameter':0}:
            child['tip']['generatorSize'].update(masterCoefficient=ratio,maxDiameter=3000)
            notes.append(compatibility('masking.zeroGeneratorMaster','Assumes the default Krita maximum masking size of 3000; native setting and replay need verification.'))
        child=finalize_identity(child,child_png.getvalue())
        if child['version']==31: d['version']=31
        mode=params.get('MaskingBrush/MaskingCompositeOp','multiply')
        combine='hardMixPhotoshopAlpha'if mode=='hard_mix_photoshop'else'hardMixSofterPhotoshop'if mode=='hard_mix_softer_photoshop'else modes.get(mode,'multiply')
        if mode not in modes and mode!='hard_mix_softer_photoshop': notes.append(compatibility('maskingBlend','Unsupported Krita masking mode '+mode+'; multiply used.','unsupported'))
        behavior['dual']={'brush':child,'blendMode':combine,'sampling':'independent'}
        notes.append(compatibility('maskingBrush','Independent masking spacing, dynamics and grain retained. Krita-specific edge/colour mixing formulas remain approximate.'))
    # The default policy stays the same public entry; no private bridge or child
    # inherits root timing authority. Sensor parsing above keeps historical paths.
    legacy_refresh129=(engine=='colorsmudge' and depth==0 and _allow_texture_material
                       and (legacy_smudge_timing_core({**d,'behavior':behavior},False,True)if COMPONENT191.get()else legacy_smudge_timing_scope({**d,'behavior':behavior},False))
                       and not clock_enabled(params, 'PressureRate')
                       and not enabled(params.get('PaintOpSettings/ignoreSpacing')))
    try:legacy_rate129=float(params.get('PaintOpSettings/rate',20))
    except(ValueError,TypeError):legacy_rate129=float('nan')
    if (_default_input_policy==DEFAULT_NATIVE_INPUT_POLICY and legacy_refresh129
            and math.isfinite(legacy_rate129)and 0<=legacy_rate129<=1000
            and clock_enabled(params, 'PaintOpSettings/isAirbrushing')):timed_input=True
    if clock_enabled(params, 'PaintOpSettings/isAirbrushing', params.get('AirbrushOption/isAirbrushing')):
        if timed_input and depth==0 and clock_enabled(params, 'PaintOpSettings/isAirbrushing'):
            try:rate=float(params.get('PaintOpSettings/rate',20))
            except(ValueError,TypeError):rate=float('nan')
            refresh_random=[]
            for option in ('Size','Rotation','Mirror','Spacing'):
                # KisBrushBasedPaintOp::effectiveSpacing evaluates Mirror BEFORE
                # Spacing, on both paint and non-painting refresh. Mirror.apply
                # skips its sensors unless at least one native axis is enabled.
                if option=='Mirror' and not (enabled(params.get('HorizontalMirrorEnabled'))or enabled(params.get('VerticalMirrorEnabled'))):continue
                if not enabled(params.get('Pressure'+option))or not enabled(params.get(option+'UseCurve','true')):continue
                sensors=sensor_nodes(params, option, xml)
                if any(node.get('id')=='fuzzy'for node in sensors):refresh_random.append(option)
            rate_notes=[]
            controls=size_like_controls(params,'Rate',rate_notes,allow_time=False) if clock_enabled(params, 'PressureRate') else []
            try:value=float(params.get('RateValue',1)) if clock_enabled(params, 'PressureRate') else 1
            except(ValueError,TypeError):value=float('nan')
            if value!=1:controls.append({'control':'off','minimum':0,'jitter':0,'curve':[[0,value],[1,value]]})
            functional_refresh=engine=='paintbrush' or legacy_refresh129
            valid=(not refresh_random or functional_refresh)and math.isfinite(value) and 0<=value<=1 and len(controls)<=4 and math.isfinite(rate) and 0<=rate<=1000 and not any(n['status']=='unsupported'for n in rate_notes)
            valid=valid and (not clock_enabled(params, 'PressureRate') or not enabled(params.get('RateUseCurve','true')) or bool(controls))
            def refresh_control(c):
                combine=c.get('combine')
                return functional_refresh and any(leaf['control']=='random'for leaf in combine['scaling']+combine['additive'])and all(refresh_control(leaf)for leaf in combine['scaling']+combine['additive']) if combine else c['control']in(('pressure','off','random')if functional_refresh else('pressure','off'))and c.get('jitter',0)==0
            valid=valid and all(refresh_control(c)for c in controls)
            if valid:
                behavior['timing']={'version':1,'rate':rate,'ignoreDistanceSpacing':enabled(params.get('PaintOpSettings/ignoreSpacing'))}
                if controls:behavior['timing']['rateDynamics']=controls
                if functional_refresh:
                    source_time_random=[False]
                    def time_random(node,path):
                        if isinstance(node,dict):
                            if node.get('control')=='random':
                                node['randomSource']={'kind':'grafettoSourceTime-v1','key':path};source_time_random[0]=True
                            for key,value in node.items():
                                if key not in('brush','randomSource'):time_random(value,path+'/'+key)
                        elif isinstance(node,list):
                            for index,value in enumerate(node):time_random(value,path+'/'+str(index))
                    time_random(behavior,'behavior')
                    if source_time_random[0]:
                        d['version']=max(d['version'],81)
                        notes.append(compatibility('airbrushFuzzyRefresh','Stationary and emitted queries use captured F64 sourceTime, gesture seed and sensor role. No refresh-event network history is needed; native random order and sequence differ.','supported'))
                for note in notes:
                    if note['feature']=='activeDynamics':
                        remaining=[part for part in note['detail'].split(', ')if part!='PressureRate']
                        note['detail']=', '.join(remaining)
                notes[:]=[note for note in notes if note['feature']!='activeDynamics'or note['detail']]
                notes.append(compatibility('airbrush','Native distance/time author request policy retained.'))
            else:
                detail='Native random '+', '.join(refresh_random)+' spacing-refresh queries require a canonical non-painting RNG event contract; timed policy not enabled.'if refresh_random else 'Unsupported native Rate value or controls; timed policy not enabled.'
                notes.append(compatibility('airbrush',detail,'unsupported'))
        elif (timed_input or engine=='paintbrush') and not clock_enabled(params, 'PaintOpSettings/isAirbrushing'):
            notes.append(compatibility('airbrush','Legacy alias does not enable timed painting in pinned native settings reader.'))
        else:notes.append(compatibility('airbrush','Timed spraying is not reproduced.','unsupported'))
    if engine=='paintbrush':
        wash=depth>0 or params.get('PaintOpAction')=='2'
        if not wash:
            behavior['rendering']['accumulation']='directOver'
        else:
            behavior['rendering']['accumulation']='alphaDarken'
    d['behavior']=behavior
    if (rotation_static and root_pixel_pen and not COMPONENT190.get()
            and 'drawingangle' in (params.get('RotationSensor') or '')
            and not d['tip'].get('animation') and not behavior.get('timing')):
        # KisRotationOption configures fanning from the active DrawingAngle
        # sensor even when UseCurve is off. Keep the static half-turn while
        # capturing the additional requests at source corners.
        try:
            node = next((node for node in sensor_nodes(params, 'Rotation', xml) if node.get('id') == 'drawingangle'), None)
            fan = drawing_angle_fan(node) if node is not None else None
        except (ET.ParseError, ValueError) as error:
            fan = None
            notes.append(compatibility('strokeInput', str(error), 'unsupported'))
        if fan is not None:
            behavior['rotation'] = {'follow': 0, 'random': 'none'}
            behavior['strokeInput'] = {'version': 1, 'initialDirection': 'cursorHistory', 'fanCorners': fan}
            notes.append(compatibility('strokeInput', 'Checked Rotation retains fan requests even with its rotation curve disabled.', 'supported'))
    if stroke_input:
        try:
            input_policy=stroke_input_policy(params,xml,native_sensor_transfer)
            if input_policy is not None:
                # Do not opt in when the existing rendering lowering did not retain this source sensor.
                if behavior.get('rotation') != {'follow':1,'random':'none'}:
                    raise ValueError('Identity DrawingAngle rendering lowering is not available')
                behavior['strokeInput']=input_policy
                notes.append(compatibility('strokeInput','Explicit source input metadata retained; cursor-history/fan execution requires the matching engine capability.'))
        except ValueError as error:
            notes.append(compatibility('strokeInput',str(error),'unsupported'))
    if gih_uses_mode(d['tip'].get('animation',{}),'angular'):
        # GIH selection uses DrawingAngle even without an active Rotation sensor.
        # Enable the existing author capture by default, never a test-only CLI opt-in.
        if not COMPONENT190.get()and enabled(params.get('PressureRotation')):
            policy=stroke_input_policy(params,xml,native_sensor_transfer)
            if policy is None or policy.get('fanCorners') or behavior.get('rotation')!={'follow':1,'random':'none'}:raise ValueError('Angular GIH active rotation requires identity unlocked DrawingAngle without fan')
        behavior.setdefault('strokeInput',{'version':1,'initialDirection':'cursorHistory'})
        notes.append(compatibility('gihAngular','Captured DrawingAngle chooses floor(normalize(angle+135deg)/360deg*rank), modulo actual frames. Movement >=.5 is measured per logical attempt, including rejected attempts. The recorded cursor policy controls the first request; input interpolation and float-vector threshold rounding may differ.','supported'))
    # Krita's IMAGESTAMP takes its own pixels, not the selected color source.
    # Unknown IDs fall back to plain in KisColorSourceOptionData.
    color_source=source_type;color_source290=None
    if engine=='paintbrush' and application!=1 and not source_is_plain:
        # setupMaskingBrushPainter creates a separate white-on-black GrayA
        # painter. Unlike setupPainter, it assigns neither pattern nor gradient.
        if (depth or _masking_painter) and color_source in ('pattern','lockedpattern'):
            notes.append(compatibility('colorSource', 'Krita masking painter has no pattern; '+color_source+' resolves to its plain white foreground / black background source.', 'supported'))
        elif (COMPONENT190.get() and _masking_painter and application==0
              and color_source in ('uniform_random','total_random')):
            random_kind='uniformRandom' if color_source=='uniform_random' else 'totalRandom'
            behavior['colorSource']={'version':1,'kind':random_kind}
            notes.append(compatibility('colorSource',
                'Retains the separate masking painter’s random RGB per '+('dab' if random_kind=='uniformRandom' else 'pixel')+
                '; native GrayA ICC conversion and random samples may differ.'))
        elif (depth or _masking_painter) and color_source=='gradient':
            notes.append(compatibility('colorSource', 'Krita masking painter supplies no gradient to the gradient color source. Its constructor asserts in debug builds and selectColor skips the lookup without a gradient; this source is not retained.', 'unsupported'))
        elif application==3 and color_source in ('gradient','uniform_random'):
            notes.append(compatibility('colorSource', 'With a valid canvas gradient Krita GRADIENTMAP ignores the uniform '+color_source+' source; without one Krita uses a red fallback. The canvas gradient is selected at stroke time, so this condition cannot be resolved at import.'))
        elif (application in (0, 2) and (color_source in ('uniform_random','total_random','pattern','lockedpattern')
                                   or color_source=='gradient' and gradient_mix290_ok)
              or application==3 and color_source in ('total_random','pattern','lockedpattern')) and not depth and not _masking_painter:
            color_source290={'version':1,'kind':{'uniform_random':'uniformRandom','total_random':'totalRandom','pattern':'pattern','lockedpattern':'lockedPattern','gradient':'gradient'}[color_source]}
            if gradient_mix290:color_source290['mix']=gradient_mix290
        else:
            notes.append(compatibility('colorSource', 'Krita color source '+color_source+' is not retained; the foreground-color approximation is used.', 'unsupported'))
    warnings.extend(n['feature']+': '+n['detail'] for n in notes if n['status']!='supported')
    def native_keyed(value):
        if isinstance(value,dict):
            return value.get('control')=='strokeRandom' and 'randomSource' in value or any(native_keyed(v) for v in value.values())
        return isinstance(value,list) and any(native_keyed(v) for v in value)
    def has_absolute_combination(value):
        if isinstance(value,dict):return bool(value.get('combine',{}).get('absolute'))or any(has_absolute_combination(v)for v in value.values())
        return isinstance(value,list)and any(has_absolute_combination(v)for v in value)
    absolute_combination=has_absolute_combination(d)
    if absolute_combination:
        if depth>0:
            from child_absolute_size187 import child_absolute_size187_control,locked_child_absolute_size189_control
            if depth!=1 or not(child_absolute_size187_control(d)or locked_child_absolute_size189_control(d))or any(clock_enabled(params, k)for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')):raise ValueError('Independent child absolute size-like input is outside187 scope')
        behavior.setdefault('strokeInput',{'version':1,'initialDirection':'cursorHistory'})
    if native_keyed(d): d['version']=32
    # Research readiness only: no CLI/stock default enables this capability.
    if sequential_xy and depth==0 and sequential_xy_compatible(d,allow_axes=COMPONENT190.get()):
        behavior['sequentialRandom']={'version':1,'kind':'qt5Taus88','policy':'scatterAxes' if COMPONENT190.get() else 'scatterXY'}
        d['version']=33
    if behavior.get('strokeInput'): d['version']=34
    def source_clock(value):
        if isinstance(value,dict):return value.get('control')=='time' or 'timing'in value or any(source_clock(v)for v in value.values())
        return isinstance(value,list) and any(source_clock(v)for v in value)
    if source_clock(behavior):d['version']=35
    if d.get('mixer',{}).get('algorithm') or d.get('mixer',{}).get('sampling',{}).get('mode')=='adaptiveMean': d['version']=max(d['version'],36)
    if d.get('mixer',{}).get('paintThickness'): d['version']=max(d['version'],37)
    if d.get('mixer',{}).get('source')=='projectionCanvas':d['version']=max(d['version'],38)
    if 'gradient' in d.get('mixer',{}).get('foreground',{}) or 'gradient' in d['tip'].get('color',{}):d['version']=max(d['version'],39)
    if d.get('mixer',{}).get('paintThickness') and enabled(params.get('PressureLightnessStrength')) and clamp(numeric(params.get('LightnessStrengthValue'),1))!=1:d['version']=max(d['version'],40)
    if engine=='colorsmudge' and enabled(params.get('PressureSoftness')):d['version']=max(d['version'],41)
    def has_combination(value):
        if isinstance(value,dict):return 'combine'in value or any(has_combination(v)for v in value.values())
        return isinstance(value,list)and any(has_combination(v)for v in value)
    if has_combination(d):d['version']=max(d['version'],57)
    if behavior.get('mirror'):d['version']=max(d['version'],58)
    if behavior.get('rotation',{}).get('composition',{}).get('scalingMode'):d['version']=max(d['version'],59)
    if rotation_static:d['version']=max(d['version'],60)
    if behavior.get('rotation',{}).get('composition',{}).get('absolute'):d['version']=max(d['version'],61)
    if absolute_combination:d['version']=max(d['version'],62)
    def has_distance_control(v):
        if isinstance(v,dict):return v.get('control')=='distance'or any(has_distance_control(x)for x in v.values())
        return isinstance(v,list)and any(has_distance_control(x)for x in v)
    if has_distance_control(d):d['version']=max(d['version'],63)
    # Keep newly admitted capabilities above historical input/timer revisions.
    if behavior.get('softness')is not None and d['tip'].get('profile',{}).get('kind')=='standard':d['version']=max(d['version'],64)
    if d.get('mixer',{}).get('colorRateComposite')=='erase':d['version']=max(d['version'],88)
    if d.get('mixer',{}).get('colorRateComposite')=='hardMixPhotoshop':d['version']=max(d['version'],65)
    if d.get('mixer',{}).get('colorRateComposite')in('grainMerge','grainExtract','negation'):d['version']=max(d['version'],82)
    if d.get('mixer',{}).get('colorRateComposite')in('multiply','screen'):d['version']=max(d['version'],85 if d['mixer'].get('source')=='projectionCanvas' else 83)
    if d['tip'].get('profile',{}).get('kind')=='radialCurveSoftness':d['version']=max(d['version'],68)
    foreground=d.get('mixer',{}).get('foreground',{})
    foreground=foreground.get('gradient',foreground)
    if any(c.get('combine',{}).get('constant',1)!=1 for c in foreground.get('dynamics',[])):d['version']=max(d['version'],69)
    def has_time_random(node):
        if isinstance(node,dict):return node.get('randomSource',{}).get('kind')=='grafettoSourceTime-v1'or any(has_time_random(value)for key,value in node.items()if key!='brush')
        return isinstance(node,list)and any(has_time_random(value)for value in node)
    if has_time_random(behavior):d['version']=max(d['version'],81)
    if engine=='paintbrush'and 'planes'in d['tip'].get('color',{}):
        if behavior.get('colorAdjustment'):
            d['tip']['color']['adjustmentPolicy']='native-image-stamp-v1'
            d['version']=max(d['version'],150)
            if behavior.get('dual'):d['version']=max(d['version'],151)
            if not COMPONENT190.get()and (depth or not(pixel_original_hsv150_scope(d)or pixel_original_dual151_scope(d))):raise ValueError('Pixel original RGBA HSV150 requires root static native IMAGESTAMP')
            notes.append(compatibility('hsvImageStamp150','Native IMAGESTAMP ignores transformed foreground HSV; controls and existing stochastic evaluation are retained. Native RNG query/ICC bit identity is not claimed.','supported'))
        if behavior.get('dual'):
            d['version']=max(d['version'],151)
            if not COMPONENT190.get()and (depth or not pixel_original_dual151_scope(d)):raise ValueError('Pixel original RGBA requires closed ALPHAMASK151 pair')
            notes.append(compatibility('pixelOriginalDual151','Independent ordinary mask modifies accumulated original-colour stroke alpha; source RGB and existing independent child evaluation are retained. Functional alpha composition, not native U8/RNG identity.','supported'))
        if behavior.get('edgeBleed')or any(behavior.get('dynamics',{}).get(k)or behavior.get('modulations',{}).get(k)for k in('hue','saturation','brightness')):raise ValueError('Pixel original RGBA active colour adjustments are not implemented')
        d['version']=max(d['version'],84)
    if d.get('texture',{}).get('material'):
        tip=d['tip'];t=d['texture'];render=behavior.get('rendering',{})
        # Promote only the NEW checked deterministic Strength union. Existing
        # pressure/off171/180 descriptors, compatibility and assets stay exact.
        from texture_strength_wash183 import texture_strength183_required,texture_strength_wash183_scope
        texture_wash183=t['material'].get('kind')in('lightness','gradient')and render.get('accumulation')=='alphaDarken'and texture_strength183_required(d)
        if texture_wash183:
            d['version']=max(d['version'],183)
            # Generic expression returns a factor normalized by its constant;
            # NEW183 retains that native external constant exactly once.
            if any('combine'in c for c in behavior.get('modulations',{}).get('grainDepth',[])):t['strength']=clamp(numeric(params.get('Texture/Strength/Value'),1))
            if not COMPONENT190.get()and (depth or any(clock_enabled(params, k)for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'))or not texture_strength_wash183_scope(d)):raise ValueError('Native Texture Strength Wash183 requires deterministic root controls')
            notes.append(compatibility('textureStrengthWash183','Native fade maps to existing logical dabProgress and distance to captured canonical world path; deterministic pressure/fade/distance scaling combinations retain constant before clamp. Existing Lightness/Gradient varying-pigment Wash applies external opacity once; no native subdivision/U8 identity claim.','supported'))
        texture_wash171=(t['material'].get('kind')=='lightness'and render.get('accumulation')=='alphaDarken')
        if texture_wash171:
            from texture_lightness_wash171 import texture_lightness_wash171_scope
            d['version']=max(d['version'],171)
            native_timer171=any(clock_enabled(params, k)for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'))
            if not COMPONENT190.get()and (depth or native_timer171 or not texture_lightness_wash171_scope(d)):raise ValueError('Native Texture Lightness Wash171 requires closed root static MASK Pixel')
            notes.append(compatibility('textureLightnessWash171','Native Lightness texture modifies each dab RGB/alpha before existing Wash feedback; varying pigment uses previous Wash coverage, external opacity is applied once. Functional normalized colour law; no ICC/U8 identity claim.','supported'))
        texture_wash180=(t['material'].get('kind')=='gradient'and render.get('accumulation')=='alphaDarken')
        if texture_wash180:
            from texture_gradient_wash180 import texture_gradient_wash180_scope
            d['version']=max(d['version'],180)
            if not COMPONENT190.get()and (depth or any(clock_enabled(params, k)for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'))or not texture_gradient_wash180_scope(d)):raise ValueError('Native Texture Gradient Wash180 requires closed root static MASK Pixel')
            notes.append(compatibility('textureGradientWash180','Native Gradient texture maps filtered pattern gray through the captured palette and alpha-aware strength mix before existing varying-pigment Wash feedback. External stroke opacity applies once; existing source/packing/budget and normalized colour law, not ICC/U8 identity.','supported'))
        if not (COMPONENT191.get() or COMPONENT190.get() and _masking_painter) and (engine!='paintbrush'or d['model']!='stamp'or tip.get('kind')!='bitmap'or any(k in tip for k in('animation','color','material','imageSampling','profile','autoNoise','autoShape'))or any(k in d for k in('mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal','wet'))or d.get('paperInteraction')!=0 or behavior.get('dual')or behavior.get('erase')or 'edgeBleed'in behavior or 'grain'in behavior or behavior.get('wetMix')or render.get('blendMode')!='normal'or(render.get('accumulation')!='directOver'and not texture_wash171 and not texture_wash180)or enabled(params.get('Texture/Pattern/AutoInvertOnErase'))):
            raise ValueError('Texture Lightness108 requires root static MASK Pixel, opaque RGB source and directOver normal')
        d['version']=max(d['version'],111 if t['material']['kind']=='gradient'else 108)
        if t['material']['kind']=='gradient':notes.append(compatibility('textureGradient','Pattern gray is filtered before captured256 palette lookup; alpha is clamped to already coloured dab and mixed with native byte-rounded strength using alpha-aware weighted colour. Functional RGB/alpha graph; ICC/native U8 identity is not claimed.','supported'))
        else:notes.append(compatibility('textureLightness','Pattern gray is compiled after white-compositing/tone while original alpha remains independent. Lightness changes current opaque-source RGB; alpha=min(patternAlpha,dabAlpha) before flow/opacity even at strength0. Functional HSL graph shares the existing material helper; native U8/ICC identity is not claimed.','supported'))
    if d.get('texture',{}).get('eraseId'):d['version']=max(d['version'],77)
    if d.get('texture',{}).get('application',{}).get('mode')in('darken','overlay','linearDodge','linearBurn','colorDodge','colorBurn','hardMixPhotoshop','hardMixSofterPhotoshop'):
        if engine=='colorsmudge':
            m=d.get('mixer',{});tip=d['tip']
            if not COMPONENT191.get()and (m.get('algorithm')!='krita-mask'or m.get('source')!='previousCanvas'or m.get('colorRateComposite')is not None or m.get('paintThickness')is not None or tip.get('kind')!='bitmap'or any(k in tip for k in('animation','color','material'))or behavior.get('dual')or behavior.get('erase')or behavior.get('rendering',{}).get('blendMode')!='normal'or d['texture'].get('eraseId')):
                raise ValueError('Modern texture103 requires root static MASK previousCanvas normal Color Smudge')
            d['version']=max(d['version'],103)
            if d['texture']['application']['mode']in('darken','overlay','linearDodge','linearBurn'):
                notes.append(compatibility('colorSmudgeTexture','Modern MASK applies native alpha-role darken/overlay/linearDodge/linearBurn through the shared Pixel75 functional graph; GPU/native U8 staging is not byte-identical.','supported'))
        else:d['version']=max(d['version'],75)
        if d['texture']['application']['mode']in('colorDodge','colorBurn','hardMixPhotoshop','hardMixSofterPhotoshop'):
            if not COMPONENT191.get()and(engine not in('paintbrush','colorsmudge')or behavior.get('dual')):raise ValueError('Texture105 requires root Pixel or modern MASK')
            d['version']=max(d['version'],105)
            notes.append(compatibility('textureAlpha105','Native alpha-role Dodge/Burn/Photoshop Hard Mix/Softer strength laws retained, including no-resurrection and soft union factors; normalized functional math differs from staged native U8 rounding.'))
    if d['tip'].get('profile',{}).get('kind')in('gaussian2D','curveRectangle','curveRectangleSoftness'):d['version']=max(d['version'],{'gaussian2D':78,'curveRectangle':79,'curveRectangleSoftness':80}[d['tip']['profile']['kind']])
    if d['tip'].get('autoNoise'):
        d['version']=max(d['version'],98 if d['tip'].get('profile',{}).get('kind') in ('gaussian2D','curveRectangle','curveRectangleSoftness') else 74)
    if engine=='paintbrush' and 'gradient'in d['tip'].get('color',{}):
        if behavior.get('rendering',{}).get('accumulation')=='alphaDarken':
            # New138 is native Pixel-origin only, not a grant to private bridges/children.
            d['version']=max(d['version'],138)
            max_side = 512 if 'animation' in d['tip'] else 2048
            if (depth or not _allow_texture_material or any(clock_enabled(params, k)for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'))or not pixel_gradient_wash138_scope(d)
                or any(catalog.assets.get(a,{}).get('size',max_side + 1)>max_side for a in(d['tip']['mask'],d['tip']['color']['gradient']['gray']))):
                raise ValueError('Pixel Gradient Wash138 requires closed root filtered-gray normal scope')
            notes.append(compatibility('pixelGradientWash','Filtered adjusted gray indexes the captured palette; palette alpha multiplies mask alpha once, then existing varying-pigment Wash feedback and one final captured stroke opacity. Functional normalized colour, QImage filtering and ICC/U8 identity are not claimed.'))
        else:
            if behavior.get('dual')or behavior.get('rendering',{}).get('accumulation')!='directOver'or behavior.get('rendering',{}).get('blendMode')!='normal':raise ValueError('Pixel gradient requires independent directOver normal rendering')
            d['version']=max(d['version'],100)
    if d.get('mixer',{}).get('source')=='projectionCanvas'and d['mixer'].get('colorRateComposite')in('overlay','darken','lighten','add','subtract','dodge','burn'):
        if depth or any(clock_enabled(params, k)for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')):raise ValueError('Merged legacy178 requires ordinary root without timer')
        d['version']=max(d['version'],178)
        notes.append(compatibility('legacyMergedForeground178','Captured visible-layer order/opacity seeds a gesture-local projection overlay, with a separate target baseline and the legacy foreground composite. Historical sources retain existing replay-prefix authority; native cached-overlay, ICC/U8 and parallel-author pixel identity are not claimed.'))
    if d.get('mixer',{}).get('colorRateComposite')in('dodge','burn'):
        d['version']=max(d['version'],176)
        if not COMPONENT190.get()and (depth or any(clock_enabled(params, k)for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'))or not legacy_color_smudge_dodge_burn176_scope(d)):raise ValueError('Legacy DodgeBurn176 requires closed ordinary local ALPHAMASK smearing scope')
        notes.append(compatibility('legacyForegroundDodgeBurn176','Native SDR Dodge/Burn foreground Color Rate clamps division BEFORE alpha-aware foreground union and existing COPY/OVER. Dodge source1/destination0 remains0; Burn destination1/source0 remains1. Functional normalized colour, not HDR/ICC/native U8 division identity.','supported'))
    if d.get('mixer',{}).get('colorRateComposite')in('add','subtract'):
        d['version']=max(d['version'],175)
        if not COMPONENT190.get()and (depth or any(clock_enabled(params, k)for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'))or not legacy_color_smudge_arithmetic175_scope(d)):raise ValueError('Legacy Arithmetic175 requires closed ordinary local ALPHAMASK smearing scope')
        notes.append(compatibility('legacyForegroundArithmetic175','Native SDR Add/Subtract acts only on foreground Color Rate: channel addition/subtraction is bounded BEFORE alpha-aware foreground union and existing final COPY/OVER. Existing legacy compensation and pressure laws retained; HDR/ICC/native U8 identity not claimed.','supported'))
        if mode=='linear_dodge':notes.append(compatibility('legacyLinearDodgeAlias','Native Linear Dodge selects the SAME addition function as Add; source settings identity is retained, not a second algorithm.','supported'))
    if d.get('mixer',{}).get('colorRateComposite')in('darken','lighten'):
        d['version']=max(d['version'],172)
        if not COMPONENT190.get()and (depth or any(clock_enabled(params, k)for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'))or not legacy_color_smudge_minmax172_scope(d)):raise ValueError('Legacy MinMax172 requires closed ordinary local ALPHAMASK smearing scope')
        notes.append(compatibility('legacyForegroundMinMax172','Native legacy Darken/Lighten acts only on foreground Color Rate using alpha-aware separable min/max; existing smear COPY and final smearAlpha COPY/OVER keep their own opacity laws. Normalized functional colour, not ICC/U8 identity.','supported'))
    if d.get('mixer',{}).get('colorRateComposite')=='overlay':
        d['version']=max(d['version'],154)
        if not COMPONENT190.get()and (depth or not legacy_color_smudge_overlay154_scope(d)):raise ValueError('Legacy Overlay154 requires closed ordinary local ALPHAMASK scope')
        notes.append(compatibility('legacyForegroundOverlay154','Native legacy ALPHAMASK applies Overlay only to foreground Color Rate; legacy max-SmudgeRate compensation, smear COPY and final smearAlpha COPY/OVER plus smudgeRate*opacity remain unchanged. Functional normalized blend, not ICC/U8 identity.','supported'))
    if d['tip'].get('autoShape'):d['version']=max(d['version'],71)
    if behavior.get('dual',{}).get('sampling')!='independent'and behavior.get('dual',{}).get('brush',{}).get('behavior',{}).get('mirror'):d['version']=max(d['version'],73)
    if any(behavior.get('dual',{}).get('brush',{}).get('behavior',{}).get(key,{}).get('lightnessStrength') for key in ('dynamics','modulations')):d['version']=max(d['version'],90)
    rgba_gih_wash=(not COMPONENT190.get() and engine=='paintbrush' and depth==0 and _allow_texture_material
                   and d['tip'].get('animation',{}).get('mode') in ('angular','xtilt','ytilt','dimensions')
                   and 'planes' in d['tip'].get('color',{})
                   and behavior.get('rendering',{}).get('accumulation')=='alphaDarken')
    if rgba_gih_wash:d['version']=max(d['version'],138)
    if d['tip'].get('animation',{}).get('geometry') is not None:
        d['version']=max(d['version'],(119 if 'planes'in d['tip'].get('color',{})else 118)if d['tip']['animation']['mode']in('angular','xtilt','ytilt','dimensions')else 86)
        if 'planes'in d['tip'].get('color',{})and d['tip']['animation']['mode']in('angular','xtilt','ytilt','dimensions'):
            if not COMPONENT190.get()and (not is_sensor_original_rgba119(d)):raise ValueError('Original RGBA sensor geometry requires unequal119 scope')
            notes.append(compatibility('gihSensorOriginalRgba','Unequal original ImageStamp RGBA frames retain selected RGB/alpha planes and86 geometry under119 sensor policies. Foreground colour is not substituted; existing prepared RGBA cache/leases and finite admission are reused. Qt filtering, native ICC and byte projection differ.'))
    if d['tip'].get('animation',{}).get('mode')in('angular','xtilt','ytilt','dimensions')and'geometry'not in d['tip']['animation']and'planes'in d['tip'].get('color',{}):
        d['version']=max(d['version'],121)
        if not COMPONENT190.get()and (not is_sensor_original_rgba121(d)):raise ValueError('Equal original RGBA sensor requires121 closed scope')
        notes.append(compatibility('gihEqualSensorOriginalRgba','Equal original ImageStamp RGBA frames retain selected RGB and alpha under121 sensor policies, using the existing prepared RGBA cache and finite leases. Foreground colour is not substituted. Qt filtering, native ICC and byte projection differ.'))
    lightness_gih_wash=(not COMPONENT190.get() and engine=='paintbrush' and depth==0 and _allow_texture_material
                        and 'animation' in d['tip'] and d['tip'].get('material',{}).get('kind')=='lightness'
                        and behavior.get('rendering',{}).get('accumulation')=='alphaDarken' and not behavior.get('dual'))
    if lightness_gih_wash:
        d['version']=max(d['version'],138)
        is_native_lightness_gih=is_unequal_lightness_gih124 if 'geometry' in d['tip']['animation'] else is_equal_lightness_gih123
        if not is_native_lightness_gih(d):raise ValueError('Pixel Lightness Wash requires paired GIH frames and normal rendering')
    if d['tip'].get('animation',{}).get('mode')in('angular','xtilt','ytilt','dimensions')and'geometry'not in d['tip']['animation']and d['tip'].get('material',{}).get('kind')=='lightness':
        d['version']=max(d['version'],123)
        if not COMPONENT190.get()and (not is_equal_lightness_gih123(d)):raise ValueError('Equal Lightness sensor requires123 closed scope')
        notes.append(compatibility('gihEqualSensorLightness','Equal native LIGHTNESSMAP frames retain selected adjusted gray and alpha under123 sensor policies, using existing paired material packing and required finite bank readiness. Native ICC, subpixel filtering and byte projection differ.'))
    if 'geometry' in d['tip'].get('animation',{}) and d['tip'].get('material',{}).get('kind')=='lightness':
        d['version']=max(d['version'],124)
        if not COMPONENT190.get()and (not is_unequal_lightness_gih124(d)):raise ValueError('Unequal Lightness sensor requires124 closed scope')
        notes.append(compatibility('gihUnequalSensorLightness','Original selected LIGHTNESSMAP gray/alpha and118 physical geometry retained under124; existing per-size material groups and required finite readiness reused. Native ICC/filtering and byte projection differ.'))
    if 'animation' in d['tip'] and 'gradient' in d['tip'].get('color',{}) and (equal_gradient_gih125 or unequal_gradient_gih126 or d['tip']['animation']['mode'] in ('angular','xtilt','ytilt','dimensions')):
        geometry='geometry'in d['tip']['animation']
        d['version']=max(d['version'],126 if geometry else 125)
        if not COMPONENT190.get()and (not _allow_texture_material or engine!='paintbrush' or depth or not(unequal_gradient_gih126 and is_unequal_gradient_gih126(d)if geometry else equal_gradient_gih125 and is_equal_gradient_gih125(d))):raise ValueError('Gradient sensor requires125 equal or126 unequal closed native Pixel scope')
        notes.append(compatibility('gihUnequalSensorGradient'if geometry else'gihEqualSensorGradient',('Unequal original GRADIENTMAP frames retain118 physical geometry; selected adjusted gray and alpha are filtered before the captured256 palette. Existing bound finite bank readiness reused; native ICC/filtering/byte projection differ.'if geometry else'Equal native GRADIENTMAP frames filter selected independent adjusted gray and alpha before the captured 256-sample palette. Required finite bound bank readiness is reused. Native ICC, subpixel filtering and byte projection differ.')))
    if behavior.get('dual',{}).get('brush',{}).get('tip',{}).get('animation',{}).get('mode')=='velocity':d['version']=max(d['version'],92)
    if d['tip'].get('animation',{}).get('mode')=='angular':
        if not COMPONENT190.get()and _hatching_source_capture is None and (engine!='paintbrush' or depth or eraser or any(k in d for k in('wet','texture','mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal')) or behavior.get('dual') or behavior.get('timing') or behavior.get('sequentialRandom') or behavior.get('rendering',{}).get('blendMode')!='normal' or behavior.get('rendering',{}).get('accumulation')!='directOver' and not pixel_gradient_wash138_scope(d) and not lightness_gih_wash and not rgba_gih_wash or behavior.get('rendering',{}).get('wetEdges',0)!=0 or behavior.get('rendering',{}).get('burntEdges',0)!=0):raise ValueError('Angular GIH requires root static normal directOver Pixel without timers/erase/dual')
        d['version']=max(d['version'],110)
    if d['tip'].get('animation',{}).get('mode')in('xtilt','ytilt'):
        if not COMPONENT190.get()and _hatching_source_capture is None and(engine!='paintbrush' or not _allow_texture_material or depth or eraser or any(k in d for k in('wet','texture','mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal')) or behavior.get('dual') or behavior.get('timing') or behavior.get('sequentialRandom') or behavior.get('strokeInput',{}).get('fanCorners') or behavior.get('rendering',{}).get('blendMode')!='normal' or behavior.get('rendering',{}).get('accumulation')!='directOver' and not pixel_gradient_wash138_scope(d) and not lightness_gih_wash and not rgba_gih_wash or behavior.get('rendering',{}).get('wetEdges',0)!=0 or behavior.get('rendering',{}).get('burntEdges',0)!=0):raise ValueError('GIH tilt requires root static normal directOver Pixel')
        d['version']=max(d['version'],112)
        strided_tilt=any(n.get('feature')=='gihSelectorRank' for n in notes)
        notes.append(compatibility('gihTilt','Captured degree-axis F32, Qt5-half-up-v1 rounding and unsigned actual-EOF modulo retained; other Qt rounding/device calibration and native subpixel precision are not claimed. Tilt does not require Angular movement gating.' + (' Strided selection is equivalent only when native signed index times stride does not overflow; larger products are outside the supported index domain.' if strided_tilt else ''),'approximate' if strided_tilt else 'supported'))
    if d['tip'].get('animation',{}).get('mode')=='dimensions':
        d['version']=max(d['version'],115 if gih_uses_mode(d['tip']['animation'],'random')or gih_uses_mode(d['tip']['animation'],'incremental')else 113)
        dims=d['tip']['animation'].get('dimensions',[])
        if COMPONENT190.get() and any(v['rank']==1 for v in dims) and any(k in d['tip'] for k in ('color','material')) and len(d['tip']['animation']['frames'])>256:raise ValueError('Rank-one GIH native material component exceeds bounds')
        if not COMPONENT190.get():validate_dimensions(d,depth,_allow_texture_material and engine=='paintbrush',structural_only=_hatching_source_capture is not None)
    if child_drawing_angle is not None:
        dual=behavior['dual'];child=dual['brush'];identity_policy={'version':1,'initialDirection':'cursorHistory'}
        animated_pair130=bool(d['tip'].get('material',{}).get('kind')=='lightness'and d['tip'].get('animation',{}).get('mode')=='random'and 2<=len(d['tip'].get('animation',{}).get('frames',[]))<=1024 and child['tip'].get('animation',{}).get('mode')=='random'and 2<=len(child['tip'].get('animation',{}).get('frames',[]))<=1024 and child_sampling_candidate)
        from child_absolute_size187 import child_absolute_size187_control,locked_child_absolute_size189_control
        absolute_size187=child_absolute_size187_control(child)
        absolute_size189=locked_child_absolute_size189_control(child)
        pair_version=189 if absolute_size189 else 187 if absolute_size187 else 130 if animated_pair130 else 128 if d['tip'].get('material',{}).get('kind')=='lightness'else 122 if 'imageSampling'in d['tip']or 'imageSampling'in child['tip']else 120
        candidate_child={**child,'version':max(child['version'],pair_version),'behavior':{**child['behavior'],'strokeInput':identity_policy.copy()}}
        if animated_pair130:
            side=catalog.assets[child['tip']['mask']]['size'];w=child_sampling_candidate['width'];h=child_sampling_candidate['height']
            candidate_child={**candidate_child,'tip':{**candidate_child['tip'],'imageSampling':{'kind':'integer-pyramid','signal':'inverse-gray-qt','sourceRect':{'x':(side-w)//2,'y':(side-h)//2,'width':w,'height':h}}}}
        candidate={**d,'version':max(d['version'],pair_version),'behavior':{**behavior,'strokeInput':identity_policy.copy(),'dual':{**dual,'brush':candidate_child}}}
        pair_ready=independent_drawing_angle_pair(candidate)
        if pair_ready:
            try:validate_independent_pair_assets(candidate,{aid:asset['size']for aid,asset in catalog.assets.items()})
            except ValueError:pair_ready=False
        if pair_ready:
            candidate['behavior']['dual']['brush']=finalize_identity(candidate_child,child_drawing_angle)
            d=candidate;behavior=d['behavior']
            if pair_version in(128,130):warnings[:]=[w for w in warnings if not w.startswith('masking.strokeInput:')]
            notes[:]=[n for n in notes if n['feature']!='masking.strokeInput']
            notes.append(compatibility('masking.strokeInput','Independent mask identity DrawingAngle follows its own emitted canonical requests; first angle uses the captured root cursor-history channel. No fan/lock/native spline pixel identity is claimed.','supported'))
        else:
            notes.append(compatibility('masking.strokeInput','This animated Lightness/Wash pair exceeds the closed130 equal random-frame source/pair limits; existing mask lowering retained.'if pair_version==130 else'This static Lightness/Wash pair exceeds the closed128 source/pair/512-side limits; existing mask lowering retained.'if pair_version==128 else'This root/child combination is outside the closed identity DrawingAngle120 scope; existing mask lowering retained.','unsupported'))
    child187=behavior.get('dual',{}).get('brush',{})
    if has_absolute_combination(child187):
        from child_absolute_size187 import independent_child_absolute_size187_scope,locked_child_absolute_size189_scope
        if not COMPONENT190.get()and (depth or any(clock_enabled(params, k)for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'))or not(independent_child_absolute_size187_scope(d)or locked_child_absolute_size189_scope(d))or not independent_drawing_angle_pair(d)):raise ValueError('Child absolute Size187 requires static identity DrawingAngle root and child')
        if d['version']==189:
            notes.append(compatibility('masking.absoluteSize189','Independent ordinary ALPHA child locked Size uses its own first nonhover request sourceAngle in separate geometry/render state. Native first-request lock and identity/nonidentity transfer reuse existing source wire; option constant is clamped before external factor once. Other targets, fan, animation, timers and stochastic controls stay outside189. No native spline/pixel/RNG identity claim.','supported'))
        else:
            notes.append(compatibility('masking.absoluteSize187','Independent ordinary ALPHA child Size uses its own emitted DrawingAngle/source cursor and spacing state. Unlocked absolute identity endpoints and nonidentity transfer remain distinct; option constant is clamped before the existing external factor once. Locked/fan, stochastic/other size-like targets, animation and timers are outside187. Existing captured sourceAngle, renderer and mask accumulation are reused; no native spline/pixel/RNG identity claim.','supported'))
    # Historical clock lowering above assigns version35; promote only after
    # every legacy/pair revision assignment, and only an admitted active timer.
    if legacy_refresh129 and timed_input and behavior.get('timing') is not None:
        d['version']=max(d['version'],129)
    if engine=='colorsmudge'and d.get('texture',{}).get('eraseId'):
        if not COMPONENT191.get()and(depth or not _allow_texture_material or not smudge_texture_erase131_scope(d,False)or any(catalog.assets.get(a,{}).get('size',513)>512 for a in(d['tip'].get('mask'),d['texture']['id'],d['texture']['eraseId']))):raise ValueError('Texture erase131 requires root static modern MASK previousCanvas foreground erase')
        d['version']=max(d['version'],131)
    #132 internal permission only reads captured primary clock for Size. It
    # cannot activate child timing or leak to a foreign/private adapter.
    if _primary_clock_read and depth==1 and has_time_control132(behavior.get('modulations',{}).get('size')):
        behavior['clockRead']={'version':1,'source':'primary'};d['version']=max(d['version'],132)
    if (depth==0 and engine=='paintbrush'and _allow_texture_material and _default_input_policy==DEFAULT_NATIVE_INPUT_POLICY
            and 'timing'in behavior and isinstance(behavior.get('dual'),dict)):
        child_params={key[len('MaskingBrush/Preset/'):]:value for key,value in params.items()if key.startswith('MaskingBrush/Preset/')}
        size_sensor=xml((child_params.get('SizeSensor') or '<params id="pressure"/>')if enabled(child_params.get('PressureSize'))and enabled(child_params.get('SizeUseCurve','true'))else'<params id="pressure"/>')
        nodes=list(size_sensor.findall('ChildSensor'))if size_sensor.get('id')=='sensorslist'else[size_sensor]
        if (enabled(child_params.get('PressureSize'))and enabled(child_params.get('SizeUseCurve','true'))
                and any(node.get('id')=='time'for node in nodes)and not enabled(child_params.get('PaintOpSettings/isAirbrushing'))):
            # Baseline child lowering above remains untouched for all old and
            # out-of-scope sources. Candidate reuses identical raw child input.
            candidate_result=preset(child_png.getvalue(),name,catalog,resources,depth+1,stroke_input=False,timed_input=False,_allow_texture_material=False,_primary_clock_read=True)
            child=candidate_result['descriptor'];child['sizeByPressure']=scaled_curve(child['sizeByPressure'],ratio)
            candidate={**d,'version':max(d['version'],132),'behavior':{**behavior,'dual':{**behavior['dual'],'brush':child}}}
            if independent_child_clock132_pair(candidate):
                d=candidate;behavior=d['behavior'];behavior['dual']['brush']=finalize_identity(child,child_png.getvalue())
                notes[:]=[n for n in notes if not(n['feature']=='masking.SizeSensor'and n['status']=='unsupported'and 'sensor time'in n['detail'])]
                warnings[:]=[w for w in warnings if w!='masking.SizeSensor: Unsupported Krita sensor time']
                notes.append(compatibility('masking.clockRead','Child Size reads recorded primary F64 sourceTime with its authored periodic transfer; no child timer, wire channel or native random-order identity is added.','supported'))
    scatter_controls=behavior.get('modulations',{}).get('scatter',[])
    if any(c.get('combine',{}).get('policy')=='native-scatter-v1'for c in scatter_controls):
        if depth or not (engine=='paintbrush'and d.get('model')=='stamp' or engine=='colorsmudge'and COMPONENT193.get()and d.get('model')=='mixer') or behavior.get('dual') or any(k in d for k in('spray','bristle','sketch','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal')):raise ValueError('Native scatter expression requires root Pixel or whole Color Smudge193')
        d['version']=max(d['version'],148)
    if behavior.get('dual',{}).get('brush',{}).get('tip',{}).get('animation') is not None and behavior['dual']['blendMode']in('hardMixSofterPhotoshop','hardMixPhotoshopAlpha'):
        from animated_alpha_child184 import validate_animated_alpha_child184
        random_alpha185=behavior['dual']['brush']['tip']['animation']['mode']=='random'
        candidate={**d,'version':185 if random_alpha185 else 184}
        admitted184=False
        if not depth and engine=='paintbrush'and _allow_texture_material and child_sampling_candidate.get('animatedAlpha184'):
            try:validate_animated_alpha_child184(candidate,asset_sizes={aid:asset['size']for aid,asset in catalog.assets.items()})
            except ValueError:
                if behavior['dual']['blendMode']in('hardMixSofterPhotoshop','hardMixPhotoshopAlpha'):raise
            else:admitted184=True
        if admitted184:
            d=candidate;behavior=d['behavior']
            if random_alpha185:
                notes.append(compatibility('masking.animatedAlphaRandom185','All equal grayscale frames retained. Existing deterministic browser random selection uses the independently emitted child request ordinal and child seed, stable across chunks/structuredClone/replay; no new random stream or native random-order/U8 identity is claimed.','supported'))
            else:
                notes.append(compatibility('masking.animatedAlpha184','All equal grayscale frames retained. Constant/incremental/captured-pressure selection runs on the independently emitted child requests and survives chunks/undo/replay; original rank retained. Random/angular/tilt/velocity/multidimensional and unequal frames are not admitted by184. Browser sampling is functional, not native pixel/RNG identity.','supported'))
        elif behavior['dual']['blendMode']in('hardMixSofterPhotoshop','hardMixPhotoshopAlpha'):
            raise ValueError('Animated ALPHAMASK child requires native equal grayscale pipe:184 constant/incremental/pressure or185 random')
        # Other existing ordinary modes keep their historical qualified lowering when not184.
    if behavior.get('dual',{}).get('blendMode')=='hardMixPhotoshopAlpha':
        from dual_mask170 import pixel_alpha_dual170_scope
        d['version']=max(d['version'],170)
        native_timer170=any(enabled(params.get(prefix+key))for prefix in('','MaskingBrush/Preset/')for key in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'))
        if not COMPONENT190.get()and (depth or engine!='paintbrush'or native_timer170 or not pixel_alpha_dual170_scope(d)):raise ValueError('Native Hard Mix Photoshop masking requires closed root Pixel ALPHAMASK170')
        notes.append(compatibility('masking.alphaHardMixPhotoshop170','Native41bef no-strength GrayA masking applies Hard Mix Photoshop threshold to accumulated parentAlpha + secondaryGrayAlpha (strictly greater than unit); parent pigment and independent mask geometry retained. No native U8/Qt sampling identity claim.','supported'))
    if behavior.get('dual',{}).get('blendMode')=='hardMixSofterPhotoshop':
        from dual_mask168 import pixel_alpha_dual168_scope
        d['version']=max(d['version'],168)
        if not COMPONENT190.get()and (depth or engine!='paintbrush'or not pixel_alpha_dual168_scope(d)):raise ValueError('Native Hard Mix Softer masking requires closed root Pixel ALPHAMASK168')
        notes.append(compatibility('masking.alphaHardMixSofter168','Native41bef no-strength GrayA masking applies clamp(3*primaryAlpha-2*(1-secondaryGrayAlpha),0,1) to accumulated primary alpha; parent pigment and independent mask geometry retained. No native U8/Qt sampling identity claim.','supported'))
    def ordered_random_allowed(gaussian_softness_draws=()):
        draw_options = ('SizeSensor', 'OpacitySensor', 'FlowSensor', 'ScatterSensor',
                        'RotationSensor', 'RatioSensor', 'SpacingSensor')
        return (not any(note['status'] == 'unsupported' for note in notes)
                and not any(key.endswith('Sensor') and key not in draw_options
                            and not (key == 'SoftnessSensor' and (gaussian_softness_draws or behavior.get('modulations', {}).get('softness')))
                            and 'fuzzy' in value for key, value in params.items()
                            if isinstance(key, str) and isinstance(value, str)))

    def install_ordered_random():
        policy = {'version': 1, 'kind': 'qt5Taus88', 'policy': 'opacityFlow'}
        if sensor_flag(params.get('PaintOpSettings/updateSpacingBetweenDabs')):
            policy['updateSpacingBetweenDabs'] = True
        behavior['sequentialRandom'] = policy

    def prepare_single_fuzzy_rotation():
        if (single_fuzzy_rotation is None or 'rotation' in behavior
                or set(behavior.get('dynamics', {})) != {'angle'}):
            return None
        legacy_dynamics = behavior.pop('dynamics')
        behavior['rotation'] = {'follow': 0, 'random': 'none', 'composition': single_fuzzy_rotation}
        return legacy_dynamics

    def settle_single_fuzzy_rotation(legacy_dynamics, compatible):
        if legacy_dynamics is None:
            return
        if not compatible:
            behavior['dynamics'] = legacy_dynamics
            behavior.pop('rotation')
            return
        notes[:] = [note for note in notes if note['feature'] != 'RotationFuzzy']
        warnings[:] = [warning for warning in warnings if not warning.startswith('RotationFuzzy:')]
        notes.append(compatibility('RotationFuzzy',
            'The single Fuzzy rotation reads the ordered Pixel dab stream after Size admission, with the native signed curve and RotationValue.', 'supported'))

    from recorded_pen188 import uses_recorded_pen188_controls,recorded_pen188_scope
    if not COMPONENT190.get()and not _ADAPTER_SENSORS.get()and uses_recorded_pen188_controls(d.get('behavior')):
        d['version']=188
        from krita_tilt215 import OLD, controls as tilt_controls
        native_tilt = dict(zip(OLD, ('kritaXTiltDegrees', 'kritaYTiltDegrees', 'kritaDeclination')))
        for control in tilt_controls(behavior, OLD):
            control['control'] = native_tilt[control['control']]
        if (depth == 0 and engine == 'paintbrush' and not _masking_painter
                and 'sequentialRandom' not in behavior and ordered_random_allowed()):
            legacy_fuzzy_dynamics = prepare_single_fuzzy_rotation()
            ordered = opacity_flow_compatible(d)
            settle_single_fuzzy_rotation(legacy_fuzzy_dynamics, ordered)
            if ordered:
                install_ordered_random()
        if not COMPONENT190.get()and (depth or engine!='paintbrush'or not recorded_pen188_scope(d)):raise ValueError('Recorded pen controls require closed ordinary root Pixel188')
        notes.append(compatibility('RecordedPen188','Native signed additive barrel rotation and normalized tangential scaling use author-captured v6 fields before sampler geometry; no hardware calibration/pixel identity claim.','supported'))
    if not COMPONENT190.get():validate_variable_gih_descriptor(d,{aid:asset['size']for aid,asset in catalog.assets.items()})
    if behavior['rendering'].get('blendMode') in('hardMixPhotoshop','kritaHardMix') and (d['model']!='stamp' or behavior.get('dual')is not None or behavior.get('wetMix')is not None or behavior.get('erase')is True):raise ValueError('Photoshop Hard Mix requires an unpaired Pixel stamp')
    if behavior.get('colorMix') and not mask_component_mix and not (source_has_plain_fallback and color_source290):
        if d['version']>=188:raise ValueError('Pixel Color Mix197 does not admit other whole-brush policies')
        d['version']=197
    elif radial_aa297 and d['tip'].get('profile',{}).get('kind') in ('radialCurve','radialCurveSoftness'):
        if d['version']>=188:raise ValueError('Radial AA297 does not admit other whole-brush policies')
        d['version']=297
    elif radial_aa199 and d['tip'].get('profile',{}).get('kind')=='radialCurve':
        if d['version']>=188 and d['version']!=199:raise ValueError('Radial AA199 does not admit other whole-brush policies')
        d['version']=199
    elif radial_aa196 and d['tip'].get('profile',{}).get('kind')=='radialCurve':
        if d['version']>=188 and d['version']!=196:raise ValueError('Radial AA196 does not admit other whole-brush policies')
        d['version']=196
    elif (params.get('CompositeOp','normal') in ('greater','dissolve') and engine=='paintbrush' and depth==0 and d['version']<188
            and (behavior['rendering'].get('accumulation')=='alphaDarken'
                 or params.get('CompositeOp')=='dissolve' and behavior['rendering'].get('accumulation')=='directOver') and d['model']=='stamp'
            and not any(k in d for k in ('wet','texture','mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'))
            and not any(k in d['tip'] for k in ('color','material','animation','imageSampling'))
            and not any(k in behavior for k in ('dual','timing','wetMix','erase','colorAdjustment','colorMix'))):
        mode=params.get('CompositeOp');d['version']=201 if mode=='dissolve' else 198;behavior['rendering']['pixelComposite']=mode
        detail='Unsupported Krita blend '+mode+'; normal used.'
        notes[:]=[n for n in notes if not(n['feature']=='blendMode' and n['detail']==detail)]
        warnings[:]=[w for w in warnings if w!='blendMode: '+detail]
        note=compatibility('pixelDissolve201','Native opacity becomes binary per pixel with deterministic coordinate noise; Krita uses unseeded thread-local randomness, so the exact speckle pattern differs.') if mode=='dissolve' else compatibility('pixelGreater198','Greater applies the native alpha-dependent soft maximum during the final layer composite. GPU float precision, ICC and native integer rounding may differ.')
        notes.append(note);warnings.append(note['feature']+': '+note['detail'])
    if (engine=='paintbrush' and depth==0 and (COMPONENT190.get() or d['version']<188) and (source_metric and (alignment_frames_equal or 'animation' not in d['tip']) or d['tip'].get('kind')=='procedural') and enabled(params.get('PressureSharpness')) and enabled(params.get('Sharpness/alignoutline')) and isinstance(d['tip'].get('alphaThreshold'),dict)):
        from pixel_alignment import pixel_alignment211_scope, pixel_alignment_tip
        component=COMPONENT190.get()
        old_version=d['version'];d['version']=211;longest=max(source_metric)if source_metric else 1;d['tip']['alphaThreshold']['alignment']={'width':source_metric[0]/longest,'height':source_metric[1]/longest}if source_metric else{'width':1,'height':1}
        if (pixel_alignment_tip(d['tip']) if component else pixel_alignment211_scope(d)):
            if component:d['version']=old_version
            notes[:]=[note for note in notes if note['feature']!='maskThresholdAlignment'];warnings[:]=[w for w in warnings if not w.startswith('maskThresholdAlignment:')]
            note=compatibility('maskThresholdAlignment','The transformed original-mask hotspot is aligned toward Qt-rounded coordinates by the per-dab Sharpness response on unmirrored axes. Native image scaling, filtering and byte rounding remain approximate.')
            notes.append(note);warnings.append(note['feature']+': '+note['detail'])
        else:
            d['version']=old_version;del d['tip']['alphaThreshold']['alignment']
    if engine=='paintbrush' and depth==0 and d['version'] in (27,28,29,30,31,57,58,59,60,64,68,75,77,78,79,80,105) and _SOURCE_SCOPE.get() is not None and _SOURCE_SCOPE.get()[0]=='paintbrush':
        from krita_tilt215 import upgrade_tilt215
        if upgrade_tilt215(d):
            notes.append(compatibility('tilt215','Krita axis tilt normalization is retained for size, opacity, flow, ratio, scatter, softness, sharpness, spacing, mirror and rotation scaling; native device input and rendered strokes require comparison.'))
    from pixel_pressurein231 import pixel_pressurein231_scope
    pressurein_controls=[
        (key,c) for key,items in behavior.get('modulations',{}).items() for c in items
        if c.get('control')=='pressureIn' or any(x.get('control')=='pressureIn' for x in c.get('combine',{}).get('scaling',[]))
    ]
    pressurein_colors=[key for key,c in behavior.get('colorAdjustment',{}).items() if any(x.get('control')=='pressureIn' for x in c.get('combine',{}).get('scaling',[]))]
    pressurein_rotation = any(c.get('control') == 'pressureIn' for c in behavior.get('rotation', {}).get('composition', {}).get('scaling', []))
    recorded_pressure_history = d['version'] == 188 and recorded_pen188_scope(d)
    if (pressurein_controls or pressurein_colors or pressurein_rotation and not ordered_rotation_pressure_in) and not recorded_pressure_history and not COMPONENT190.get() and not _ADAPTER_SENSORS.get():
        old_version=d['version'];d['version']=231
        if old_version<188 and pixel_pressurein231_scope(d):
            note=compatibility('pressureIn231','The maximum pressure of recorded requests is retained per stroke; source-event history and native rendering require comparison.')
            notes.append(note);warnings.append(note['feature']+': '+note['detail'])
        else:
            d['version']=old_version
            if pressurein_rotation and not ordered_rotation_pressure_in and old_version!=188:
                composition = behavior['rotation'].pop('composition')
                if 'absolute' in composition:
                    behavior.pop('strokeInput', None)
            for key,c in pressurein_controls:
                group=c.get('combine')
                if group:
                    group['scaling']=[leaf for leaf in group['scaling'] if leaf.get('control')!='pressureIn']
                    if group['scaling'] or group['additive'] or 'absolute' in group:
                        continue
                behavior['modulations'][key].remove(c)
                if not behavior['modulations'][key]:del behavior['modulations'][key]
            if pressurein_controls and not behavior['modulations']:del behavior['modulations']
            for key in pressurein_colors:del behavior['colorAdjustment'][key]
            if pressurein_colors and not behavior['colorAdjustment']:del behavior['colorAdjustment']
            note=compatibility('pressureIn231','PressureIn outside closed root231 scope is unsupported.','unsupported');notes.append(note);warnings.append(note['feature']+': '+note['detail'])
    if behavior.get('colorAdjustment') and behavior.get('dynamics',{}).get('brightness'):behavior['colorOrder']='darkenBeforeHsv'
    if darken230:
        control,strength,local=darken230
        control['strength']=-strength
        behavior.setdefault('dynamics',{})['brightness']=control
        old_version=d['version'];d['version']=230
        from pixel_darken230 import pixel_darken230_scope
        if old_version<188 and pixel_darken230_scope(d):
            notes.extend(local)
            note=compatibility('darken230','Pressure, speed, distance or constant strength drives RGB darkening; speed smoothing, input subdivision, ICC and byte rounding require native comparison.')
            notes.append(note);warnings.extend(n['feature']+': '+n['detail'] for n in [*local,note] if n['status']!='supported')
        else:
            d['version']=old_version;del behavior['dynamics']['brightness']
            if not behavior['dynamics']:del behavior['dynamics']
            note=compatibility('darken230','Pressure Darken outside the closed root230 scope is not implemented.','unsupported')
            notes.append(note);warnings.append(note['feature']+': '+note['detail'])
    if color_source290:
        behavior['colorSource']=color_source290
        if color_source290['kind']=='totalRandom' and (behavior.get('colorAdjustment') or behavior.get('dynamics',{}).get('brightness')):
            # Total random ignores applyColorTransformation on every dab.
            for key in ('colorAdjustment','colorOrder'):behavior.pop(key,None)
            behavior.get('dynamics',{}).pop('brightness',None)
            if 'dynamics' in behavior and not behavior['dynamics']:del behavior['dynamics']
            notes.append(compatibility('colorSourceColorOptions','Krita '+color_source+' ignores HSV and Darken transformations; those options have no effect.','supported'))
        old_version=d['version'];d['version']=290
        from pixel_color_source290 import pixel_color_source290_scope
        if COMPONENT190.get():
            from independent_mask190 import mask_primary_color_source
            source_supported=not _masking_painter and mask_primary_color_source(d)
            d['version']=old_version
        else:
            source_supported=pixel_color_source290_scope(d)
        if old_version<188 and source_supported:
            # Krita draws three generate(0,255) values per dab, but syncs resources twice per dab
            # (queue and async job), so its own sequence is not reproducible; the distribution is.
            note=compatibility(*{
                'uniform_random':('uniformRandom290','Krita uniform_random draws one random RGB per dab; Grafetto keeps the uniform 8-bit distribution with a deterministic per-dab seed. Krita resyncs color twice per dab, so its exact color sequence is not reproducible.'),
                'total_random':('totalRandom290','Krita total_random fills every dab pixel with an independent random RGB; Grafetto samples a fixed deterministic noise tile at a per-dab offset so replay is identical.'),
                'pattern':('pattern290','Krita pattern colors the dab from the canvas pattern captured with the stroke, shifted by the rounded dab position; without a pattern the plain color is used.'),
                'lockedpattern':('lockedPattern290','Krita locked pattern colors the dab from the captured canvas pattern anchored at the dab rect; without a pattern the plain color is used.'),
                'gradient':('gradient290','Krita gradient takes one color per dab from the canvas gradient captured with the stroke at the Mix position (1.0 when Mix is off).'),
            }[color_source])
            if application==3:
                note=compatibility('gradientPixelColorSource','The selected source supplies pigment and alpha through the inverse adjusted gray tip. Without a selected canvas pattern, patterned sources use the captured gradient as a uniform source would. Native byte filtering and random sequences can differ.')
            if application==2 and color_source in ('total_random','pattern','lockedpattern'):
                note=compatibility('lightnessPixelColorSource','The selected source supplies pigment and alpha through the inverse adjusted gray tip. Without a selected canvas pattern, Lightness Map continues to modify the uniform foreground. Native byte filtering and random sequences can differ.')
            notes.append(note);warnings.append(note['feature']+': '+note['detail'])
        else:
            d['version']=old_version;del behavior['colorSource']
            if source_has_plain_fallback:
                behavior.pop('colorMix',None)
            note=compatibility('colorSource','Krita color source '+color_source+' outside the closed root290 scope is not retained; the foreground-color approximation is used.','unsupported')
            notes.append(note);warnings.append(note['feature']+': '+note['detail'])
    if thin_ratio:
        from pixel_thin233 import pixel_thin233_scope
        root_pixel=(engine=='paintbrush' and not depth and not COMPONENT190.get() and not TIMING195.get()
                    and _SOURCE_SCOPE.get() and _SOURCE_SCOPE.get()[0]=='paintbrush' and d['version']==27)
        candidate={**d,'version':277,'tip':{**d['tip'],'generatorRatio':authored_ratio}}
        if root_pixel and pixel_thin233_scope(candidate):
            d.update(candidate)
        note=compatibility('pixelThin233','Authored minor/major ratio retained for the auto generator. Each engine supplies its own size and spacing.')
        notes.append(note);warnings.append(note['feature']+': '+note['detail'])
    if wide_random234:
        warnings=list(dict.fromkeys(warnings))
        from gih_random234 import gih_random234_scope
        if gih_random234_scope({**d,'version':234}) and not any(n['status']=='unsupported' for n in notes):
            d['version']=234
            note=compatibility('gihWideRandom234','Random alpha bank retains every frame within the bounded Pixel scope; Krita RNG sequence and GPU/replay remain approximate.')
            notes.append(note);warnings.append(note['feature']+': '+note['detail'])
    if equivalence_requested:
        for key in ('MaskingBrush/Enabled','EraserMode','Krita/erase','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'):
            node=next((n for n in root.findall('param') if n.get('name')==key),None)
            text=_qt_guard_text(node)
            if text is not None and text.lower() not in ('','0','false'):raise ValueError('Equivalence requires untimed unmasked non-eraser root Pixel')
        from pixel_allanon236 import pixel_allanon236_scope
        # Krita's CFEquivalence returns abs(dst-src), despite its comment.
        # Restrict alias to the already bounded ordinary Pixel SDR profile.
        proxy={**d,'version':236,'behavior':{**behavior,'rendering':{**behavior['rendering'],'blendMode':'allanon'}}}
        if depth or d['version']!=27 or not pixel_allanon236_scope(proxy):raise ValueError('Equivalence requires ordinary root Pixel Build-up scope')
        notes.append(compatibility('equivalence','Krita source returns absolute channel difference; existing Pixel difference compositor is reused for SDR. Native U8 rounding, alpha and ICC remain to be compared.'))
    if behavior.get('rendering', {}).get('blendMode') in BINARY_MODES:
        if depth or d['version'] != 27:
            raise ValueError('Binary requires an ordinary root Pixel Build-up brush')
        d['version'] = 282
        if not pixel_binary_scope(d):
            raise ValueError('Invalid Pixel Binary scope')
        notes.append(compatibility('pixelBinary', 'Krita U8 bitwise channel operations with Grafetto premultiplied alpha compositing.'))
    if behavior.get('rendering', {}).get('blendMode') in MODULO_MODES:
        if depth or d['version'] != 27:
            raise ValueError('Modulo requires an ordinary root Pixel Build-up brush')
        d['version'] = 268
        if not pixel_modulo_scope(d):
            raise ValueError('Invalid Pixel Modulo scope')
        notes.append(compatibility('pixelModulo', 'Krita U8 channel lookup with Grafetto premultiplied alpha compositing.'))
    if behavior.get('rendering',{}).get('blendMode') in ('hsyTint','hsyLuminize','hsyIncreaseSaturation','hsyDecreaseSaturation','hsyIncreaseLuminosity','hsyDecreaseLuminosity'):
        from pixel_hsy254 import pixel_hsy254_scope
        if d['version']!=27:raise ValueError('HSY requires closed Pixel254 scope')
        d['version']=254
        if depth or not pixel_hsy254_scope(d):raise ValueError('HSY outside closed Pixel254 scope')
        notes.append(compatibility('hsy254','HSY source operations use normalized RGB; alpha, ICC, GPU and native output require verification.'))
    if behavior.get('rendering',{}).get('blendMode') in ('hslColor','hslHue','hslSaturation','hslIncreaseSaturation','hslDecreaseSaturation','hslLightness','hslIncreaseLightness','hslDecreaseLightness'):
        from pixel_hsl253 import pixel_hsl253_scope
        if d['version']!=27:raise ValueError('HSL requires closed Pixel253 scope')
        d['version']=253
        if depth or not pixel_hsl253_scope(d):raise ValueError('HSL outside closed Pixel253 scope')
        notes.append(compatibility('hsl253','HSL source operations use normalized RGB; alpha, ICC, GPU and native output require verification.'))
    if behavior.get('rendering',{}).get('blendMode') in ('hsiColor','hsiHue','hsiSaturation','hsiIncreaseSaturation','hsiDecreaseSaturation','hsiIntensity','hsiIncreaseIntensity','hsiDecreaseIntensity'):
        from pixel_hsi252 import pixel_hsi252_scope
        if d['version']!=27:raise ValueError('HSI requires closed Pixel252 scope')
        d['version']=252
        if depth or not pixel_hsi252_scope(d):raise ValueError('HSI outside closed Pixel252 scope')
        notes.append(compatibility('hsi252','HSI source operations use normalized RGB; alpha, ICC, GPU and native output require verification.'))
    if behavior.get('rendering',{}).get('blendMode') in ('hsvColor','hsvHue','hsvSaturation','hsvIncreaseSaturation','hsvDecreaseSaturation','hsvValue','hsvIncreaseValue','hsvDecreaseValue'):
        from pixel_hsv251 import pixel_hsv251_scope
        if d['version']!=27:raise ValueError('HSV requires closed Pixel251 scope')
        d['version']=251
        if depth or not pixel_hsv251_scope(d):raise ValueError('HSV outside closed Pixel251 scope')
        notes.append(compatibility('hsv251','HSV source operations use normalized RGB; alpha, ICC, GPU and native output require verification.'))
    if behavior.get('rendering',{}).get('blendMode') in ('easyDodge','easyBurn'):
        from pixel_easy250 import pixel_easy250_scope
        if d['version']!=27:raise ValueError('Easy Dodge/Burn require closed Pixel250 scope')
        d['version']=250
        if depth or not pixel_easy250_scope(d):raise ValueError('Easy Dodge/Burn outside closed Pixel250 scope')
        notes.append(compatibility('easy250','Normalized SDR Easy Dodge/Burn use the existing premultiplied shell; float precision, U8 rounding, alpha and ICC require comparison.'))
    if behavior.get('rendering',{}).get('blendMode') in ('pNormA','pNormB'):
        from pixel_pnorm247 import pixel_pnorm247_scope
        if d['version']!=27:raise ValueError('P-Norm requires closed Pixel247 scope')
        d['version']=247
        if depth or not pixel_pnorm247_scope(d):raise ValueError('P-Norm outside closed Pixel247 scope')
        notes.append(compatibility('pnorm247','Normalized SDR P-Norm uses the existing premultiplied shell; float precision, U8 rounding, alpha and ICC require comparison.'))
    if engine=='paintbrush' and not eraser and params.get('CompositeOp')=='soft_light':
        from pixel_soft_variants249 import pixel_soft_variants249_scope
        rendering=behavior['rendering']
        if not depth and d['version']==27 and pixel_soft_variants249_scope({
            **d,'version':249,'behavior':{**behavior,'rendering':{**rendering,'blendMode':'softLightPhotoshop'}}
        }):
            rendering['blendMode']='softLightPhotoshop'
        else:
            notes.append(compatibility('blendMode','Photoshop Soft Light uses the SVG formula outside the ordinary Pixel scope.','approximate'))
    if behavior.get('rendering',{}).get('blendMode') in ('softLightPhotoshop','softLightIFS','softLightPegtop','shadeIFS','fogDarkenIFS','flatLight','superLight','tintIFS','fogLightenIFS','luminositySAI'):
        from pixel_soft_variants249 import pixel_soft_variants249_scope
        if d['version']!=27:raise ValueError('Extended IFS and Soft Light modes require closed Pixel249 scope')
        d['version']=249
        if depth or not pixel_soft_variants249_scope(d):raise ValueError('Extended IFS and Soft Light modes outside closed Pixel249 scope')
        notes.append(compatibility('softVariants249','IFS and Soft Light modes use the existing SDR premultiplied compositor; native output and ICC require comparison.'))
    if behavior.get('rendering',{}).get('blendMode') in ('kritaHardMixSofter','lambertLighting','lambertLightingGamma22','pixelGreater','pixelDestinationIn','pixelDestinationAtop','pixelIn','pixelOut','pixelBumpmap','pixelAlphaDarken','pixelMarker','pixelBehind','pixelCopyRed','pixelCopyGreen','pixelCopyBlue','pixelCombineNormal','pixelTangentNormalMap','pixelCopy','hardOverlay','penumbraA','penumbraB','penumbraC','penumbraD'):
        from pixel_penumbra248 import pixel_penumbra248_scope
        if d['version']!=27:raise ValueError('Penumbra requires closed Pixel248 scope')
        d['version']=248
        if depth or not pixel_penumbra248_scope(d):raise ValueError('SDR Mix outside closed Pixel248 scope')
        notes.append(compatibility('penumbra248','SDR Mix uses normalized RGB8 compositing; native U8 rounding, alpha and ICC require comparison.'))
    if behavior.get('rendering',{}).get('blendMode') in ('interpolation','interpolation2x'):
        from pixel_interpolation246 import pixel_interpolation246_scope
        if d['version']!=27:raise ValueError('Interpolation requires closed Pixel246 scope')
        d['version']=246
        if depth or not pixel_interpolation246_scope(d):raise ValueError('Interpolation outside closed Pixel246 scope')
        notes.append(compatibility('interpolation246','Normalized SDR cosine interpolation uses the existing premultiplied shell; U8 intermediate rounding, alpha and ICC require comparison.'))
    if behavior.get('rendering',{}).get('blendMode') in ('glow','reflect','heat','freeze','glowHeat','heatGlow','reflectFreeze','freezeReflect','heatGlowFreezeReflectHybrid'):
        from pixel_quadratic245 import pixel_quadratic245_scope
        if d['version']!=27:raise ValueError('Quadratic requires closed Pixel245 scope')
        d['version']=245
        if depth or not pixel_quadratic245_scope(d):raise ValueError('Quadratic outside closed Pixel245 scope')
        notes.append(compatibility('quadratic245','Quadratic modes use Krita RGB8 channel arithmetic in the premultiplied compositor.'))
    if behavior.get('rendering',{}).get('blendMode') in ('gammaDark','gammaLight','gammaIllumination'):
        from pixel_gamma243 import pixel_gamma243_scope
        if d['version']!=27:raise ValueError('Gamma requires closed Pixel243 scope')
        d['version']=243
        if depth or not pixel_gamma243_scope(d):raise ValueError('Gamma outside closed Pixel243 scope')
        notes.append(compatibility('gamma243','Normalized SDR gamma uses the existing premultiplied shell; fuzzy endpoints, U8 rounding, alpha and ICC require comparison.'))
    if behavior.get('rendering',{}).get('blendMode')=='parallel':
        from pixel_parallel242 import pixel_parallel242_scope
        if d['version']!=27:raise ValueError('Parallel requires ordinary root Pixel242')
        d['version']=242
        if depth or not pixel_parallel242_scope(d):raise ValueError('Parallel outside closed Pixel242 scope')
        notes.append(compatibility('parallel242','Normalized SDR harmonic channel mean uses the existing premultiplied shell; native U8 integer division, alpha and ICC require comparison.'))
    if behavior.get('rendering',{}).get('blendMode')=='geometricMean':
        from pixel_geometric_mean241 import pixel_geometric_mean241_scope
        if d['version']!=27:raise ValueError('Geometric Mean requires ordinary root Pixel241')
        d['version']=241
        if depth or not pixel_geometric_mean241_scope(d):raise ValueError('Geometric Mean outside closed Pixel241 scope')
        notes.append(compatibility('geometricMean241','Normalized SDR geometric mean uses the existing premultiplied shell; native U8 rounding, alpha and ICC require comparison.'))
    if behavior.get('rendering',{}).get('blendMode')=='arcTangent':
        from pixel_arc_tangent240 import pixel_arc_tangent240_scope
        if d['version']!=27:raise ValueError('Arc Tangent requires ordinary root Pixel240')
        d['version']=240
        if depth or not pixel_arc_tangent240_scope(d):raise ValueError('Arc Tangent outside closed Pixel240 scope')
        notes.append(compatibility('arcTangent240','Normalized SDR atan2(src,dst) uses the existing premultiplied shell; native U8 rounding, alpha and ICC require comparison.'))
    if behavior.get('rendering',{}).get('blendMode')=='additiveSubtractive':
        from pixel_additive_subtractive239 import pixel_additive_subtractive239_scope
        if d['version']!=27:raise ValueError('Additive Subtractive requires ordinary root Pixel239')
        d['version']=239
        if depth or not pixel_additive_subtractive239_scope(d):raise ValueError('Additive Subtractive outside closed Pixel239 scope')
        notes.append(compatibility('additiveSubtractive239','Absolute difference of square roots uses the existing premultiplied SDR shell; native U8 rounding, alpha and ICC require comparison.'))
    if behavior.get('rendering',{}).get('blendMode')=='negation':
        from pixel_negation238 import pixel_negation238_scope
        if d['version']!=27:raise ValueError('Negation requires ordinary root Pixel238')
        d['version']=238
        if depth or not pixel_negation238_scope(d):raise ValueError('Negation outside closed Pixel238 scope')
        notes.append(compatibility('negation238','Negation uses normalized SDR channel math and the existing premultiplied shell; native U8 rounding, alpha and ICC require comparison.'))
    if behavior.get('rendering',{}).get('blendMode') in ('grainMerge','grainExtract'):
        from pixel_grain237 import pixel_grain237_scope
        if d['version']!=27:raise ValueError('Grain composite requires ordinary root Pixel237')
        d['version']=237
        if depth or not pixel_grain237_scope(d):raise ValueError('Grain composite outside closed Pixel237 scope')
        notes.append(compatibility('grainComposite237','Grain merge/extract use normalized SDR channel math and the existing premultiplied shell; native U8 half/rounding, alpha and ICC require comparison.'))
    if behavior.get('rendering',{}).get('blendMode')=='allanon':
        from pixel_allanon236 import pixel_allanon236_scope
        if d['version']!=27:raise ValueError('Allanon requires ordinary root Pixel236')
        d['version']=236
        if depth or not pixel_allanon236_scope(d, allow_wash=True):raise ValueError('Allanon outside closed Pixel236 scope')
        notes.append(compatibility('allanon236','Allanon channel mean through existing premultiplied SDR compositor; native U8 rounding, alpha and ICC require comparison.'))
    if locals().get('image_erase262',False):
        from image_stamp_erase262 import image_stamp_erase_scope
        d['version']=262
        if not image_stamp_erase_scope(d):raise ValueError('Unsupported IMAGESTAMP erase descriptor scope')
        notes.append(compatibility('imageStampErase262','Full RGB and alpha retained; erase consumes source alpha. Qt filtering, native colour-space rounding and replay need verification.','approximate'))
    if _sketch_source_capture is not None:
        if kind=='auto_brush':
            # KisAutoBrush initializes integral brush dimensions before setAngle.
            # A generator with more than two spikes has a square source box.
            _sketch_source_capture['autoRatio'] = authored_ratio if spikes == 2 else 1
        elif source_metric is not None:
            _sketch_source_capture['dimensions']=list(source_metric)
    if kind=='auto_brush' and source_size==0:
        # WIP: preserve generator zero separately from minimum allocation.
        # Public/portable validators reject this option until runtime is ready.
        d['tip']['generatorSize']={'version':1,'authoredDiameter':0}
        # WIP: retain native axis-selected sequential placement in this new
        # identity. Public validators still reject generatorSize until the
        # root/child RNG ordering and replay contract are complete.
        if d.get('scatter') and behavior.get('scatter'):
            behavior['sequentialRandom']={'version':1,'kind':'qt5Taus88','policy':'scatterAxes'}
        notes.append(compatibility('autoGeneratorZero','Zero authored generator diameter is retained separately from allocation and user resize; renderer support is incomplete.'))
    precision_source = _PRECISION_SOURCE.get()
    if (precision_source is not None and depth == 0 and engine in ('paintbrush', 'hatchingbrush')
            and source_metric is not None and d['tip'].get('kind') == 'bitmap'
            and 'imageSampling' not in d['tip'] and 'geometry' not in d['tip'].get('animation', {})):
        precision_source[_masking_painter, d['tip']['mask']] = source_metric
    gaussian_softness_draws = []
    if (gaussian_softness_noop and d['tip'].get('profile', {}).get('kind') in ('gaussian', 'gaussian2D')
            and sensor_flag(params.get('SoftnessUseCurve', 'true'))
            and any(node.get('id') == 'fuzzy' for node in sensor_nodes(params, 'Softness', xml))):
        softness_notes = []
        controls = size_like_controls(params, 'Softness', softness_notes, allow_time=timed_input)
        if not any(note['status'] == 'unsupported' for note in softness_notes):
            gaussian_softness_draws = controls
    # The timed Filter bridge uses the host's source-time randomness.
    timed_filter_bridge = TIMING195.get() and (_SOURCE_SCOPE.get() or ('',))[0] == 'filter'
    if (engine == 'paintbrush' and depth == 0 and not _masking_painter and not COMPONENT190.get()
            and not timed_filter_bridge and 'sequentialRandom' not in behavior
            and ordered_random_allowed(gaussian_softness_draws)):
        previous_version = d['version']
        capture_scatter_angle = (behavior.get('scatter', {}).get('placement') in ('pathUniform', 'normalUniform')
                                 and 'strokeInput' not in behavior)
        if capture_scatter_angle:
            behavior['strokeInput'] = {'version': 1, 'initialDirection': 'cursorHistory'}
        d['version'] = max(previous_version, 34 if 'strokeInput' in behavior else 33)
        if gaussian_softness_draws:
            behavior.setdefault('modulations', {})['softness'] = gaussian_softness_draws
        legacy_fuzzy_dynamics = prepare_single_fuzzy_rotation()
        ordered = opacity_flow_compatible(d)
        settle_single_fuzzy_rotation(legacy_fuzzy_dynamics, ordered)
        if ordered:
            install_ordered_random()
        else:
            d['version'] = previous_version
            if gaussian_softness_draws:
                behavior['modulations'].pop('softness')
                if not behavior['modulations']:
                    behavior.pop('modulations')
            if capture_scatter_angle:
                behavior.pop('strokeInput')
    if (ordered_rotation_pressure_in and pressurein_rotation
            and behavior.get('sequentialRandom', {}).get('policy') != 'opacityFlow'):
        composition = behavior['rotation']['composition']
        composition['scaling'] = [control for control in composition['scaling'] if control['control'] != 'pressureIn']
        note = compatibility('pressureIn231', 'Fuzzy Rotation can retain PressureIn only in the ordered root Pixel scope.', 'unsupported')
        notes.append(note)
        warnings.append(note['feature'] + ': ' + note['detail'])
    result={'descriptor':finalize_identity(d,data),'name':root.get('name') or PurePosixPath(name).stem,'source':PurePosixPath(name).name,'warnings':warnings,'compatibility':notes}
    result['preview'] = author_preview
    if source_size is not None:
        result['sourceDefaults']={'sizePx':0 if kind=='auto_brush' and source_size==0 else clamp(source_size,.01,10000),'opacity':d['opacity'],'flow':d['flow']}
    return with_resource_notes(result)



def _preset_without_texture191(data,name,catalog,external,depth=0,*,sequential_xy=False,stroke_input=False,timed_input=False,_allow_texture_material=True,_default_input_policy=None,_native_sampling_candidate=None,_primary_clock_read=False,_bristle_source_capture=None, _hatching_source_capture=None, _sketch_source_capture=None):
    options=dict(sequential_xy=sequential_xy,stroke_input=stroke_input,timed_input=timed_input,_allow_texture_material=_allow_texture_material,_default_input_policy=_default_input_policy,_native_sampling_candidate=_native_sampling_candidate,_primary_clock_read=_primary_clock_read,_bristle_source_capture=_bristle_source_capture,_hatching_source_capture=_hatching_source_capture,_sketch_source_capture=_sketch_source_capture)
    if depth or COMPONENT190.get():return _preset_impl(data,name,catalog,external,depth,**options)
    image=Image.open(io.BytesIO(data));image.load();root=xml(image.info.get('preset',''))
    keys={'MaskingBrush/Enabled','MaskingBrush/Preset/RotationSensor','MaskingBrush/UseMasterSize'}
    params={n.get('name'):n.text or''for n in root.findall('param') if n.get('name') in keys}
    if root.get('paintopid')=='paintbrush':
        from native_timing195 import _native_bool
        mask_node=next((n for n in root.findall('param') if n.get('name')=='MaskingBrush/Enabled'),None)
        mask_value=_qt_guard_text(mask_node) if mask_node is not None else 'false'
        if _native_bool({'value':mask_value},'value') != enabled(params.get('MaskingBrush/Enabled')):
            raise ValueError('Unsupported native masking enabled boolean')
    needs_mask=root.get('paintopid')=='paintbrush' and enabled(params.get('MaskingBrush/Enabled'))
    master260_candidate=False
    if needs_mask:
        from native_timing195 import _native_bool
        master_node=next((n for n in root.findall('param') if n.get('name')=='MaskingBrush/UseMasterSize'),None)
        master_value=_qt_guard_text(master_node) if master_node is not None else 'true'
        if _native_bool({'value':master_value},'value') != enabled(master_value):
            raise ValueError('Unsupported native master size boolean')
        if _native_bool({'value':master_value},'value'):
            from native_mask190 import native_master_coefficient
            coefficient=native_master_coefficient(root)
            if not .000001<=coefficient<=100000:
                raise ValueError('Native master size coefficient outside supported bound')
            master260_candidate=not .01<=coefficient<=8
    native_eraser_mask=needs_mask and _SOURCE_SCOPE.get()==('paintbrush','2') and _pixel_eraser_mode(root)
    if not needs_mask:return _preset_impl(data,name,catalog,external,depth,**options)
    child_texture_node=next((n for n in root.findall('param') if n.get('name')=='MaskingBrush/Preset/Texture/Pattern/Enabled'),None)
    child_texture=_native_bool({'value':_qt_guard_text(child_texture_node) or ''},'value')
    child_mix_node=next((n for n in root.findall('param') if n.get('name')=='MaskingBrush/Preset/PressureMix'),None)
    child_mix=_native_bool({'value':_qt_guard_text(child_mix_node) or ''},'value')
    child_source=next((n.text for n in root.findall('param') if n.get('name')=='MaskingBrush/Preset/ColorSource/Type'),None)
    primary_mix_node=next((n for n in root.findall('param') if n.get('name')=='PressureMix'),None)
    primary_mix=_native_bool({'value':_qt_guard_text(primary_mix_node) or ''},'value')
    del image,root
    if master260_candidate:
        if TIMING195.get():raise ValueError('Timed master size260 is not supported')
        from native_mask190 import lower_pair
        return lower_pair(data,name,catalog,external,_preset_impl,options,allow_master260=True)
    if TIMING195.get() or native_eraser_mask or child_texture or child_mix or primary_mix or child_source in ('uniform_random','total_random'):
        from native_mask190 import lower_pair
        return lower_pair(data,name,catalog,external,_preset_impl,options)
    class Needs190(ValueError):pass
    def legacy():
        result=_preset_impl(data,name,catalog,external,depth,**options);d=result['descriptor'];child=d.get('behavior',{}).get('dual',{}).get('brush',{});t=child.get('tip',{})
        # Already qualified closed histories keep their exact whole records.
        if d['version']in(120,122,128,130,132,151,168,170,184,185,187,189)and not any(n['status']=='unsupported'for n in result['compatibility']):return result
        advanced=('fanCornersEnabled="1"'in params.get('MaskingBrush/Preset/RotationSensor','')or 'fanCornersEnabled="true"'in params.get('MaskingBrush/Preset/RotationSensor','')or not enabled(params.get('MaskingBrush/UseMasterSize','true'))or any(n['status']=='unsupported'for n in result['compatibility'])or any(k in t for k in('animation','autoShape','autoNoise','color','material'))or t.get('profile',{}).get('kind')not in(None,'standard')or d.get('texture')or d.get('tip',{}).get('color')or d.get('tip',{}).get('material'))
        if advanced:raise Needs190('Whole native masking settings require190')
        return result
    try:return _native_preset_transaction(catalog,legacy)
    except ValueError:pass
    from native_mask190 import lower_pair
    return lower_pair(data,name,catalog,external,_preset_impl,options)


def _preset_without_smudge193(data,name,catalog,external,depth=0,**options):
    if depth or COMPONENT191.get():return _preset_without_texture191(data,name,catalog,external,depth,**options)
    image=Image.open(io.BytesIO(data));image.load();node=xml(image.info.get('preset',''))
    nodes={n.get('name'):n for n in node.findall('param')}
    enabled_node=nodes.get('Texture/Pattern/Enabled')
    mode_node=nodes.get('Texture/Pattern/TexturingMode')
    mask_node=next((n for n in node.findall('param') if n.get('name')=='MaskingBrush/Enabled'),None)
    try: decoded_enabled=_qt_guard_text(enabled_node)
    except ValueError: decoded_enabled=None
    try: decoded_mask=_qt_guard_text(mask_node)
    except ValueError: decoded_mask='true'
    ordinary_native=node.get('paintopid') in ('paintbrush','colorsmudge') and (decoded_mask is None or decoded_mask.lower() in ('','0','false'))
    candidate=(node.get('paintopid')in('paintbrush','colorsmudge') and
               (isinstance(decoded_enabled,str) and decoded_enabled.lower() not in ('','0','false') if ordinary_native else enabled(enabled_node.text if enabled_node is not None else None)))
    mode=qt_text_int(_qt_guard_text(mode_node),bytearray=mode_node.get('type')=='bytearray') if candidate and mode_node is not None else 0
    height=mode in (12,13,14,15)
    del image,node,nodes
    if not height:
        try:return _native_preset_transaction(catalog,lambda:_preset_without_texture191(data,name,catalog,external,depth,**options))
        except ValueError:
            if not candidate:raise
    from native_texture191 import lower_texture191
    defaults=dict(sequential_xy=False,stroke_input=False,timed_input=False,_allow_texture_material=True,_default_input_policy=None,_native_sampling_candidate=None,_primary_clock_read=False,_bristle_source_capture=None,_hatching_source_capture=None,_sketch_source_capture=None)
    defaults.update(options)
    return _native_preset_transaction(catalog,lambda:lower_texture191(data,name,catalog,external,_preset_impl,defaults))


def _preset_without_timing195(data,name,catalog,external,depth=0,**options):
    if depth or COMPONENT193.get():return _preset_without_smudge193(data,name,catalog,external,depth,**options)
    image=Image.open(io.BytesIO(data));image.load();node=xml(image.info.get('preset',''))
    if node.get('paintopid')!='colorsmudge':
        del image,node
        return _preset_without_smudge193(data,name,catalog,external,depth,**options)
    keys={'PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing','CompositeOp','SmudgeRateMode','SmudgeRadiusValue','SmudgeRadiusVersion'}
    params={n.get('name'):n.text or''for n in node.findall('param') if n.get('name') in keys}
    erase_node=next((n for n in node.findall('param') if n.get('name')=='EraserMode'),None)
    erase_flag=enabled(_qt_guard_text(erase_node))
    del image,node
    if any(clock_enabled(params, k)for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'))and(options.get('_allow_texture_material',True)is False or options.get('_default_input_policy')!=DEFAULT_NATIVE_INPUT_POLICY):
        # Explicit private/direct legacy callers keep their old timer-disable
        # contract; this is not public admission to a new193 timer family.
        return _preset_without_smudge193(data,name,catalog,external,depth,**options)
    from color_smudge193 import SMUDGE_MODES
    if not erase_flag and params.get('CompositeOp','normal')not in SMUDGE_MODES:raise ValueError('Unknown native Color Smudge composite')
    try:strategy=float(params.get('SmudgeRateMode','0'))
    except(ValueError,TypeError):raise ValueError('Unknown native Color Smudge strategy')from None
    if strategy not in(0,1):raise ValueError('Unknown native Color Smudge strategy')
    if 'SmudgeRadiusValue'in params or'SmudgeRadiusVersion'in params:
        try:radius=float(params.get('SmudgeRadiusValue','3'));radius_version=float(params.get('SmudgeRadiusVersion','1'))
        except(ValueError,TypeError):raise ValueError('Invalid raw native Color Smudge radius')from None
        if radius_version not in(1,2)or not math.isfinite(radius)or not 0<=radius<=(300 if radius_version==1 else 3):raise ValueError('Raw native Color Smudge radius outside bounded native range')
    def legacy():
        if erase_flag:raise ValueError('Whole native Color Smudge193 required for EraserMode')
        result=_preset_without_smudge193(data,name,catalog,external,depth,**options);d=result['descriptor'];m=d.get('mixer',{})
        tip=d.get('tip',{})
        # Future static imports need original dimensions even when the old
        # pigment strategy was accepted. Existing recorded histories are inert.
        # Already working host-timer families retain their closed old contract.
        if tip.get('kind')=='bitmap'and 'animation'not in tip and 'imageSampling'not in tip and not any(clock_enabled(params, k)for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')):raise ValueError('Static native Color Smudge geometry requires193')
        if any(n['status']=='unsupported'for n in result['compatibility'])or m.get('paintThickness')and m.get('colorRateComposite')=='erase'or m.get('algorithm')and d.get('behavior',{}).get('rendering',{}).get('blendMode')!='normal':raise ValueError('Whole native Color Smudge193 required')
        return result
    try:return _native_preset_transaction(catalog,legacy)
    except ValueError as error:legacy_error=error
    timed=any(clock_enabled(params, k)for k in('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'))
    from native_smudge193 import lower_smudge193
    defaults=dict(sequential_xy=False,stroke_input=False,timed_input=False,_allow_texture_material=True,_default_input_policy=None,_native_sampling_candidate=None,_primary_clock_read=False,_bristle_source_capture=None,_hatching_source_capture=None,_sketch_source_capture=None);defaults.update(options)
    try:return _native_preset_transaction(catalog,lambda:lower_smudge193(data,name,catalog,external,_preset_impl,defaults))
    except ValueError as error:
        # Only timed Wash reaches Smudge193; other timers keep the legacy diagnosis.
        if timed and str(error)=='Smudge193 excludes new timer families and non-native dual':raise legacy_error from None
        raise



def _tangent_source_action(root):
    """Classify only safely supported brush-based Tangent action encodings."""
    node=next((p for p in reversed(root.findall('param')) if p.get('name')=='PaintOpAction'),None)
    if node is None: return None
    raw=node.text or ''
    if node.get('type')=='bytearray':
        try: decoded=base64.b64decode(''.join(raw.split()),validate=True).decode('ascii')
        except (ValueError,UnicodeError): raise ValueError('Unsupported typed Tangent PaintOpAction') from None
    else: decoded=raw
    # QVariant.toInt for a decimal string; reject unknown encodings instead of
    # misrouting a native Wash through the BuildUp renderer.
    if re.fullmatch(r'\+?0*1',decoded.strip()): return '1'
    if node.get('type')!='bytearray' and raw=='2': return '2'
    raise ValueError('Unsupported Tangent PaintOpAction encoding or Wash mode')


def _qt_guard_text(node):
    """Read QString or canonical QByteArray; malformed base64 fails closed."""
    if node is None: return None
    raw=node.text or ''
    if node.get('type') != 'bytearray': return raw
    try: return base64.b64decode(''.join(raw.split()),validate=True).decode('latin-1')
    except (ValueError,UnicodeError): raise ValueError('Unsupported malformed typed '+(node.get('name') or 'property')) from None


def _pixel_eraser_mode(root):
    from native_timing195 import _native_bool
    node=next((p for p in reversed(root.findall('param')) if p.get('name')=='EraserMode'),None)
    return node is not None and _native_bool({'EraserMode':_qt_guard_text(node)},'EraserMode')


def _pixel_action_wash(root):
    """Accept literal 2 or its strict QByteArray encoding, without rewriting input."""
    entries=root.findall('param');nodes={p.get('name'):p for p in entries}
    if len(nodes)!=len(entries): return False
    action=nodes.get('PaintOpAction')
    if action is None: return False
    if action.get('type') is None: return action.text=='2'
    if action.get('type')!='bytearray': return False
    try: return base64.b64decode(''.join((action.text or '').split()),validate=True)==b'2'
    except ValueError: return False


def _child_size_bytearray_wash(root):
    """Recognize the supported public child size curve case."""
    if root.get('paintopid')!='paintbrush': return False
    entries=root.findall('param')
    nodes={p.get('name'):p for p in entries}
    if len(nodes)!=len(entries): return False
    action=nodes.get('PaintOpAction');mask=nodes.get('MaskingBrush/Enabled')
    curve=nodes.get('MaskingBrush/Preset/SizeUseCurve')
    checked=nodes.get('MaskingBrush/Preset/PressureSize')
    if (not _pixel_action_wash(root)
            or mask is None or mask.get('type')=='bytearray' or not enabled(mask.text)
            or curve is None or curve.get('type')!='bytearray' or checked is None): return False
    try:
        return _qt_guard_text(curve) in ('yes','no') and _qt_guard_text(checked) in ('true','1')
    except ValueError:
        return False


def _child_curve_bytearray_wash(root,role):
    """Recognize an active public child curve with Qt5 QByteArray semantics."""
    if root.get('paintopid')!='paintbrush': return False
    entries=root.findall('param')
    nodes={p.get('name'):p for p in entries}
    if len(nodes)!=len(entries): return False
    action=nodes.get('PaintOpAction');mask=nodes.get('MaskingBrush/Enabled')
    curve=nodes.get('MaskingBrush/Preset/'+role+'UseCurve')
    checked=nodes.get('MaskingBrush/Preset/Pressure'+role)
    if (not _pixel_action_wash(root)
            or mask is None or mask.get('type')=='bytearray' or not enabled(mask.text)
            or curve is None or curve.get('type')!='bytearray' or checked is None): return False
    try:
        return (_qt_guard_text(curve) in ('yes','no')
                and (_qt_guard_text(checked) in ('true','1')
                     or (checked.get('type')=='bytearray' and _qt_guard_text(checked) in ('yes','no'))))
    except ValueError:
        return False


def _child_checked_bytearray_wash(root,role):
    """Preserve Qt5 checked semantics when the typed curve is canonical."""
    if root.get('paintopid')!='paintbrush': return False
    entries=root.findall('param');nodes={p.get('name'):p for p in entries}
    if len(nodes)!=len(entries): return False
    action=nodes.get('PaintOpAction');mask=nodes.get('MaskingBrush/Enabled')
    curve=nodes.get('MaskingBrush/Preset/'+role+'UseCurve')
    checked=nodes.get('MaskingBrush/Preset/Pressure'+role)
    if (not _pixel_action_wash(root)
            or mask is None or mask.get('type')=='bytearray' or not enabled(mask.text)
            or curve is None or curve.get('type')!='bytearray'
            or checked is None or checked.get('type')!='bytearray'): return False
    try:
        return _qt_guard_text(checked) in ('yes','no') and _qt_guard_text(curve) in ('true','false','1','0')
    except ValueError:
        return False


def _child_mixed_qt_wash(root,role):
    """Normalize supported QString/QByteArray active child controls on Pixel Wash."""
    if root.get('paintopid')!='paintbrush': return None
    entries=root.findall('param');nodes={p.get('name'):p for p in entries}
    if len(nodes)!=len(entries): return None
    action=nodes.get('PaintOpAction');mask=nodes.get('MaskingBrush/Enabled')
    checked=nodes.get('MaskingBrush/Preset/Pressure'+role)
    curve=nodes.get('MaskingBrush/Preset/'+role+'UseCurve')
    if (not _pixel_action_wash(root)
            or mask is None or mask.get('type') is not None or not enabled(mask.text)
            or checked is None or curve is None
            or not ((checked.get('type')=='bytearray' and curve.get('type') in (None,'string'))
                    or (curve.get('type')=='bytearray' and checked.get('type') in (None,'string'))
                    or (curve.get('type') in (None,'string') and checked.get('type') in (None,'string')))): return None
    try: c,u=_qt_guard_text(checked),_qt_guard_text(curve)
    except ValueError: return None
    if c not in ('true','1','yes','no') or u not in ('true','false','1','0','yes','no'): return None
    if c not in ('yes','no') and u not in ('yes','no'): return None
    return ('true','true' if u in ('true','1','yes','no') else 'false')


def _child_notcheckable_string(root,role):
    """Qt5 yes/no on scoped Pixel Wash child NotCheckable options."""
    if root.get('paintopid')!='paintbrush' or role not in ('Opacity','Flow'): return {}
    entries=root.findall('param');nodes={p.get('name'):p for p in entries}
    if len(nodes)!=len(entries) or not _pixel_action_wash(root): return {}
    mask=nodes.get('MaskingBrush/Enabled')
    if mask is None or mask.get('type') is not None or not enabled(mask.text): return {}
    out={}
    for key in ('Pressure'+role,role+'UseCurve'):
        node=nodes.get('MaskingBrush/Preset/'+key)
        if node is not None and node.get('type') in (None,'string') and node.text in ('yes','no'):
            out[key]='true'
    checked=nodes.get('MaskingBrush/Preset/Pressure'+role)
    curve=nodes.get('MaskingBrush/Preset/'+role+'UseCurve')
    if (checked is not None and checked.get('type')=='bytearray'
            and curve is not None and curve.get('type') in (None,'string')
            and curve.text in ('true','false','1','0','yes','no')):
        try:
            if _qt_guard_text(checked) in ('yes','no'):out['Pressure'+role]='true'
        except ValueError:
            pass
    return out


def _read_kpp_xml(data):
    PngImagePlugin.MAX_TEXT_CHUNK = MAX_XML
    PngImagePlugin.MAX_TEXT_MEMORY = MAX_XML * 2
    with Image.open(io.BytesIO(data)) as source:
        if source.format != 'PNG' or source.width * source.height > MAX_PIXELS:
            raise ValueError('KPP must be a bounded PNG')
        source.load()
        # KisPaintOpPreset::loadFromDevice accepts precisely these PNG text
        # versions. Keep this on the public input boundary: internal adapters
        # generate synthetic PNGs which are not independent KPP resources.
        source_version=source.info.get('version')
        if source_version not in ('2.2','5.0'):
            raise ValueError('Unsupported or missing Krita KPP version; expected 2.2 or 5.0')
        return source,source_version,xml(source.info.get('preset',''))


def preset(data,name,catalog,external,depth=0,**options):
    top=not depth and _SOURCE_SCOPE.get() is None and not options.get('_adapter_private',False)
    result=_preset_entry(data,name,catalog,external,depth,**options)
    if top:_note_over_fallback(result,data)
    return result


def _note_over_fallback(result,data):
    from krita_composite_over import over_fallback_detail
    _,_,root=_read_kpp_xml(data)
    requested=root.get(_REQUESTED_COMPOSITE)
    # MyPaint already paints OVER unless ERASE; its surface note covers it.
    if requested is None or root.get('paintopid')=='mypaintbrush':return
    note=compatibility('compositeOverFallback',over_fallback_detail(requested),'supported')
    result['compatibility'].append(note)


def _preset_entry(data,name,catalog,external,depth=0,**options):
    if type(options.get('_primary_clock_read',False)) is not bool:
        raise ValueError('Private primary clock read must be boolean')
    adapter_private=options.pop('_adapter_private',False)
    if _SOURCE_SCOPE.get() is not None:
        return _preset_scoped(data,name,catalog,external,depth,**options)
    if adapter_private:
        # Direct legacy adapters have no public source scope; their synthetic
        # Pixel preset is an implementation detail, not an original Pixel KPP.
        token=_SOURCE_SCOPE.set(('',None))
        try:
            return _preset_scoped(data,name,catalog,external,depth,**options)
        finally:
            _SOURCE_SCOPE.reset(token)
    source,source_version,root = _read_kpp_xml(data)
    params={p.get('name'):p.text or '' for p in root.findall('param')}
    if len(params)!=len(root.findall('param')):
        raise ValueError('Duplicate Krita parameter')
    engine=root.get('paintopid') or ''
    # These Pixel-only blend contracts do not implement a mask, eraser, or
    # timer. Inspect original Qt values before native adapters can lower them.
    if engine=='paintbrush':
        composite_node=next((p for p in root.findall('param') if p.get('name')=='CompositeOp'),None)
        composite_text=_qt_guard_text(composite_node)
        from pixel_rgb_modes import PIXEL_RGB_MODES
        if composite_text in PIXEL_RGB_MODES and composite_text not in ('inverse_subtract','equivalence'):
            for key in ('MaskingBrush/Enabled','EraserMode','Krita/erase','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'):
                node=next((p for p in root.findall('param') if p.get('name')==key),None)
                value=_qt_guard_text(node)
                if value is not None and value.lower() not in ('','0','false'):
                    raise ValueError('Pixel extended blend requires untimed unmasked non-eraser source')
    if engine=='colorsmudge':
        nodes={p.get('name'):p for p in root.findall('param')}
        erase_text=_qt_guard_text(nodes.get('EraserMode'))
        if erase_text is not None and erase_text.lower() not in ('','0','false','1','true'):
            raise ValueError('Unsupported Color Smudge EraserMode encoding')
        if enabled(erase_text):
            for flag in ('MaskingBrush/Enabled','AirbrushOption/isAirbrushing'):
                value=_qt_guard_text(nodes.get(flag))
                if value is not None and value.lower() not in ('','0','false'):
                    raise ValueError('Color Smudge EraserMode with masking or the legacy AirbrushOption flag is unsupported')
    if engine=='paintbrush' and _pixel_eraser_mode(root):
        from native_timing195 import _native_bool
        nodes={p.get('name'):p for p in root.findall('param')}
        mask_flag='MaskingBrush/Enabled'
        timer_flag='PaintOpSettings/isAirbrushing'
        alias_flag='AirbrushOption/isAirbrushing'
        flags={key:_qt_guard_text(nodes[key]) for key in (mask_flag,timer_flag,alias_flag) if key in nodes}
        if _native_bool(flags,mask_flag) and not (
                _pixel_action_wash(root) and enabled(params.get(mask_flag))
                and params.get('PaintOpAction')=='2'):
            raise ValueError('Pixel EraserMode with masking requires native Wash')
        if any(_native_bool(flags,key) for key in (timer_flag,alias_flag)) and not (
                not depth and enabled(flags.get(timer_flag))
                and options.get('_default_input_policy')==DEFAULT_NATIVE_INPUT_POLICY
                and options.get('_allow_texture_material',True)):
            raise ValueError('Pixel EraserMode requires the canonical native airbrush timer')
    action=_tangent_source_action(root) if engine=='tangentnormal' else ('2' if engine=='paintbrush' and enabled(params.get('MaskingBrush/Enabled')) and _pixel_action_wash(root) else params.get('PaintOpAction'))
    token=_SOURCE_SCOPE.set((engine,action))
    adapter_token=_ADAPTER_SENSORS.set(engine in ADAPTER_SENSOR_ENGINES and not depth and not enabled(params.get('MaskingBrush/Enabled')))
    resource_token=_LEGACY_RESOURCE_POLICY.set(source_version=='2.2')
    from native_mask190 import TEXT_RESOURCE_NAMES
    text_names=TEXT_RESOURCE_NAMES.set(frozenset(PurePosixPath(n.get('filename') or n.get('name','')).name
                                               for n in _embedded_kpp_resources(root,source_version)))
    from pixel_precision import PRECISION_ENGINES, PRECISION_KEYS
    mask_prefix = 'MaskingBrush/Preset/'
    precision_roles = ('', mask_prefix) if engine in ('paintbrush', 'hatchingbrush') and enabled(params.get('MaskingBrush/Enabled')) else ('',)
    wants_precision = engine in PRECISION_ENGINES and depth == 0 and any(
        prefix + key in params for prefix in precision_roles for key in PRECISION_KEYS[:2]
    )
    precision_sources = {} if wants_precision else None
    precision_token = _PRECISION_SOURCE.set(precision_sources)
    try:
        # Native text is rendered to an immutable local coverage resource before
        # using the existing bitmap/pipe path. Original KPP remains identity.
        text_node=next((p for p in root.findall('param') if p.get('name')=='brush_definition'),None)
        text_definition=None
        if engine in ('paintbrush','hatchingbrush','duplicate','tangentnormal','sketchbrush','hairybrush') and text_node is not None:
            raw_definition=_qt_guard_text(text_node)
            if raw_definition:text_definition=xml(raw_definition)
        from native_timing195 import _native_bool
        text_advanced=text_definition is not None and text_definition.get('type')=='kis_text_brush' and any(_native_bool(params,k) for k in ('MaskingBrush/Enabled','Texture/Pattern/Enabled','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'))
        lower_root_text = engine in ('paintbrush','hairybrush','hatchingbrush','duplicate','tangentnormal') or (
            not text_advanced and text_definition is not None and text_definition.get('pipe','false')!='true')
        if text_definition is not None and text_definition.get('type')=='kis_text_brush' and lower_root_text:
            from collections import ChainMap
            from native_mask190 import text_resource,png_preset
            import copy
            text_root=copy.deepcopy(root)
            clean=ET.Element('Brush',{'text':text_definition.get('text','The quick brown fox ate your text'),'font':text_definition.get('font',''),'pipe':'true' if text_definition.get('pipe','false')=='true' else 'false','spacing':text_definition.get('spacing','1.0'),'BrushVersion':text_definition.get('BrushVersion','1')})
            bristle_pipe=engine=='hairybrush' and clean.get('pipe')=='true'
            if bristle_pipe:
                # The Hairy constructor loads a fresh TextBrush from XML and
                # consumes its mask once, before incrementing its pipe cursor.
                units=clean.get('text','').encode('utf-16-le','surrogatepass')
                if not units:raise ValueError('Empty text pipe requires separate verification')
                clean.set('text',units[:2].decode('utf-16-le','surrogatepass'))
                clean.set('pipe','false')
            resources=ChainMap({},external)
            lowered,warning=text_resource(clean,resources)
            target=next(p for p in text_root.findall('param') if p.get('name')=='brush_definition')
            target.text=ET.tostring(lowered,encoding='unicode')
            target.attrib.pop('type',None)
            result=_preset_scoped(png_preset(text_root),name,catalog,resources,depth,**options)
            if engine in ('hatchingbrush','duplicate','tangentnormal') and clean.get('pipe')=='true':
                animation=result['descriptor'].get('tip',{}).get('animation')
                if animation is not None and animation.get('mode')!='incremental':raise ValueError('Invalid text pipe cursor')
                if animation is not None:
                    frames=animation['frames'];sides=[catalog.assets[frame]['size'] for frame in frames]
                    if sum(side*side for side in sides)>1024*1024:raise ValueError('Text pipe exceeds bounded alpha bank')
            result['descriptor']=finalize_identity(result['descriptor'],data,identity_revision='text-legacy-scale-v1' if clean.get('BrushVersion')=='1' else None)
            result['preview']=preset_preview(source)
            note=compatibility('pixelTextTip' if engine=='paintbrush' else 'nativeTextTip',warning);result['compatibility'].append(note);result['warnings'].append(note['feature']+': '+note['detail'])
            if engine=='tangentnormal' and clean.get('pipe')=='true':
                note=compatibility('tangentTextPipe','Captured glyph masks follow text order; native font, normal direction, GPU and replay remain approximate.')
                result['compatibility'].append(note);result['warnings'].append(note['feature']+': '+note['detail'])
            if engine=='duplicate' and clean.get('pipe')=='true':
                note=compatibility('cloneTextPipe','Captured glyph masks follow text order; native font, clone source sampling and replay remain approximate.')
                result['compatibility'].append(note);result['warnings'].append(note['feature']+': '+note['detail'])
            if engine=='hatchingbrush' and clean.get('pipe')=='true':
                note=compatibility('hatchingTextPipe','Captured glyph masks follow text order; native font layout, RNG and replay remain approximate.')
                result['compatibility'].append(note);result['warnings'].append(note['feature']+': '+note['detail'])
            if bristle_pipe:
                note=compatibility('bristleTextPipe','Bristle constructs hairs once from the initial text-pipe glyph; native hair placement and RNG require comparison.')
                result['compatibility'].append(note);result['warnings'].append(note['feature']+': '+note['detail'])
        elif engine == 'deformbrush' and depth == 0 and 'MaskingBrush/Enabled' in params:
            # Deform always paints incrementally. Krita only constructs an
            # independent mask painter for an indirect stroke.
            from native_mask190 import png_preset
            for node in root.findall('param'):
                if (node.get('name') or '').startswith('MaskingBrush/'):
                    root.remove(node)
            result = _preset_scoped(png_preset(root), name, catalog, external, depth, **options)
            result['descriptor'] = finalize_identity(result['descriptor'], data)
            result['preview'] = preset_preview(source)
        else:
            result=_preset_scoped(data,name,catalog,external,depth,**options)
        # Apply after all adapters: several re-finalize the descriptor.
        # Only families confirmed to retain the predefined tip's defaults.
        # Other engines may ignore the definition or replace its size.
        definition=None
        if engine in ('paintbrush','hatchingbrush','hairybrush','duplicate','filter','tangentnormal','sketchbrush','colorsmudge') and params.get('brush_definition'):
            definition_node=next(p for p in root.findall('param') if p.get('name')=='brush_definition')
            raw_definition=params['brush_definition']
            if definition_node.get('type')=='bytearray':
                raw_definition=base64.b64decode(''.join(raw_definition.split()),validate=True).decode('utf-8')
            definition=xml(raw_definition)
        if definition is not None and definition.get('type') in ('gbr_brush','png_brush','svg_brush','abr_brush') and result.get('sourceDefaults') is not None:
            from legacy_radius872 import dom_double
            if definition.get('BrushVersion','1')=='1' or dom_double(definition.get('scale','1'),0)!=numeric(definition.get('scale'),1):
                finalize_identity(result['descriptor'],data,identity_revision='predefined-effective-scale-v2')
        if definition is not None and definition.get('type')=='kis_text_brush' and 'scale' in definition.attrib and result.get('sourceDefaults') is not None:
            finalize_identity(result['descriptor'],data,identity_revision='text-ignored-scale-v1')
        if definition is not None and definition.get('type')=='auto_brush' and result.get('sourceDefaults') is not None:
            generator=definition.find('MaskGenerator')
            if generator is not None:
                radius=generator.get('radius')
                raw=radius if radius is not None else generator.get('diameter')
                old=numeric(raw,0 if radius is not None else 1)
                new=auto_generator_diameter(generator,1)
                if (isinstance(raw,str) and
                    new != old and clamp(new,.01,10000) != clamp(old,.01,10000) and
                    result['sourceDefaults'].get('sizePx') == (0 if new==0 else clamp(new,.01,10000))):
                    from legacy_radius872 import definitely_invalid_ascii
                    revision='auto-generator-invalid-size-v1' if radius is None and definitely_invalid_ascii(raw) else 'auto-generator-german-size-v1'
                    finalize_identity(result['descriptor'],data,identity_revision=revision)
        if (definition is not None and _legacy_round_smudge_spacing(definition, engine)
                and result['descriptor'].get('behavior', {}).get('spacing', {}).get('axisScale') == {'x': 2, 'y': 2}):
            finalize_identity(result['descriptor'], data, identity_revision='legacy-round-smudge-spacing-v1')
        from krita_tilt215 import finalize_native_tilt
        finalize_native_tilt(result['descriptor'])
        if precision_sources is not None:
            from pixel_precision import owns_pixel_precision_child, read_pixel_precision, supports_pixel_precision

            main_descriptor = result['descriptor']
            for prefix in precision_roles:
                if not any(prefix + key in params for key in PRECISION_KEYS[:2]):
                    continue
                is_child = bool(prefix)
                feature = 'masking.pixelPrecision' if is_child else 'pixelPrecision'
                descriptor = main_descriptor['behavior'].get('dual', {}).get('brush', {}) if is_child else main_descriptor
                tip = descriptor.get('tip', {})
                try:
                    controls = {p.get('name')[len(prefix):]: _qt_guard_text(p) for p in root.findall('param')
                                if p.get('name', '').startswith(prefix) and p.get('name')[len(prefix):] in PRECISION_KEYS}
                    precision = read_pixel_precision(controls, 'paintbrush' if is_child else engine)
                except ValueError as exc:
                    note = compatibility(feature, str(exc), 'unsupported')
                else:
                    if precision is None:
                        continue
                    if tip.get('kind') == 'bitmap' and 'imageSampling' not in tip and 'sourceGeometry' not in tip and 'geometry' not in tip.get('animation', {}):
                        dimensions = precision_sources.get((is_child, tip.get('mask')))
                        if dimensions and all(1 <= side <= 10000 for side in dimensions):
                            precision['bitmapSize'] = {'width': dimensions[0], 'height': dimensions[1]}
                    if tip.get('autoNoise'):
                        note = compatibility(feature, 'Native Auto masks with density or randomness variation bypass dab reuse at every precision level.', 'supported')
                    elif ((params.get(prefix + 'ColorSource/Type', 'plain') == 'plain' or descriptor.get('version') == 290)
                          and not any(note['feature'] == ('masking.' if is_child else '') + 'maskThresholdAlignment'
                                      and note['status'] == 'unsupported' for note in result['compatibility'])
                          and (not is_child or owns_pixel_precision_child(main_descriptor, descriptor))
                          and supports_pixel_precision(descriptor, precision)):
                        descriptor['behavior']['precision'] = precision
                        if is_child:
                            finalize_identity(descriptor, data)
                        finalize_identity(main_descriptor, data)
                        source_kind = descriptor['behavior'].get('colorSource', {}).get('kind')
                        if source_kind in ('totalRandom', 'pattern', 'lockedPattern'):
                            note = compatibility(feature, 'The cache is bypassed for per-pixel sources; a missing canvas pattern uses the plain foreground cache.')
                        else:
                            note = compatibility(feature, 'Native cache tolerances and automatic level selection retained for deterministic auto generators and raster tips with captured native dimensions and frame indexes. Placed GPU geometry approximates native integer allocation.')
                    elif precision['level'] == 5 and not precision['auto']:
                        continue
                    else:
                        note = compatibility(feature, 'Nondefault dab cache precision is outside the supported deterministic stamp scope.', 'unsupported')
                result['compatibility'].append(note)
                if note['status'] != 'supported':
                    result['warnings'].append(note['feature'] + ': ' + note['detail'])
        from gih_random234 import validate_random_bank
        def validate_banks(descriptor):
            validate_random_bank(descriptor['tip'],lambda ref:catalog.assets[ref]['size'])
            child=descriptor.get('behavior',{}).get('dual',{}).get('brush')
            if child:validate_banks(child)
        validate_banks(result['descriptor'])
        return result
    finally:
        _PRECISION_SOURCE.reset(precision_token)
        TEXT_RESOURCE_NAMES.reset(text_names)
        _LEGACY_RESOURCE_POLICY.reset(resource_token)
        _SOURCE_SCOPE.reset(token)
        _ADAPTER_SENSORS.reset(adapter_token)


def _preset_scoped(data,name,catalog,external,depth=0,**options):
    # Wrappers inspect preset metadata before reaching the main decoder.
    PngImagePlugin.MAX_TEXT_CHUNK = MAX_XML
    PngImagePlugin.MAX_TEXT_MEMORY = MAX_XML * 2
    from native_timing195 import TIMING195,lower_timing195,native_params,_native_bool
    # Inspect the original root before wrappers can reinterpret its engine or
    # short-circuit a checked Rotation with an unrecognised boolean.
    if not depth:
        with Image.open(io.BytesIO(data)) as source:
            if source.format != 'PNG' or source.width * source.height > MAX_PIXELS:
                raise ValueError('KPP must be a bounded PNG')
            source.load()  # PNG text chunks may follow IDAT.
            root=xml(source.info.get('preset',''))
        if root.get('paintopid')=='hatchingbrush' and options.get('_default_input_policy')==DEFAULT_NATIVE_INPUT_POLICY and options.get('_allow_texture_material',True):
            mask_node=next((p for p in reversed(root.findall('param')) if p.get('name')=='MaskingBrush/Enabled'),None)
            mask_value=_qt_guard_text(mask_node) if mask_node is not None else ''
            if _native_bool({'value':mask_value},'value'):
                if not enabled(mask_value):raise ValueError('Unsupported Qt Hatching masking enabled boolean')
                from native_mask190 import lower_pair
                from hatching_wash223 import hatching_mask_wash265_candidate
                return _native_preset_transaction(catalog,lambda:lower_pair(data,name,catalog,external,_preset_impl,options,revision=265,scope=hatching_mask_wash265_candidate,_hatching_candidate=True))
        if root.get('paintopid') in ('sketchbrush','spraybrush'):
            # xml() has resolved the effective root flags. The older direct
            # engine timers cannot carry an independent masking component.
            props={p.get('name'):p.text for p in root.findall('param')}
            if (props.get('PaintOpAction','2')=='2' and props.get('MaskingBrush/Enabled')=='true'
                    and props.get('PaintOpSettings/isAirbrushing')=='true' and not TIMING195.get()):
                if '_default_input_policy' not in options:
                    options['_default_input_policy']=DEFAULT_NATIVE_INPUT_POLICY
                if options['_default_input_policy']!=DEFAULT_NATIVE_INPUT_POLICY or not options.get('_allow_texture_material',True):
                    raise ValueError('Masked Sketch/Spray timer requires the native host clock')
    if not depth and not TIMING195.get() and options.get('_default_input_policy')==DEFAULT_NATIVE_INPUT_POLICY and options.get('_allow_texture_material',True):
        image=Image.open(io.BytesIO(data));image.load();node=xml(image.info.get('preset',''))
        params=native_params(node)
        # Krita reads absent history as zero, then empties its points list
        # before accessing first(). Do not silently invent a 12-point trace.
        if node.get('paintopid')=='curvebrush' and 'Curve/strokeHistorySize' not in params:
            raise ValueError('Unsupported Curve missing strokeHistorySize (native zero history)')
        host_only=(node.get('paintopid')=='deformbrush' and 'PaintOpSettings/isAirbrushing' not in params and _native_bool(params,'Deform/useMovementPaint'))
        if host_only:
            del image
            return _native_preset_transaction(catalog,lambda:lower_timing195(data,node,params,name,catalog,external,_preset_without_timing195,options,host_only=True))
        modern_timer=(_native_bool(params,'PaintOpSettings/isAirbrushing') if node.get('paintopid') in ('deformbrush','sketchbrush','spraybrush','experimentbrush','mypaintbrush') else enabled(params.get('PaintOpSettings/isAirbrushing')))
        if modern_timer and node.get('paintopid')!='dynabrush':
            del image
            return _native_preset_transaction(catalog,lambda:lower_timing195(data,node,params,name,catalog,external,_preset_without_timing195,options))
        del image,node,params
    if depth:return _preset_without_timing195(data,name,catalog,external,depth,**options)
    try:return _native_preset_transaction(catalog,lambda:_preset_without_timing195(data,name,catalog,external,depth,**options))
    except ValueError as error:original_error=str(error)
    try:
        from native_pixel202 import lower202
        return _native_preset_transaction(catalog,lambda:lower202(data,name,catalog,external,_preset_impl,options))
    except ValueError:raise ValueError(original_error) from None


def _native_preset_transaction(catalog, produce):
    """Only convert_krita owns rollback; direct preset() retains its old API.

    Snapshot before the entire preset, including recursive masking children.
    Never remove a pre-existing path, shared CAS or an unrelated non-CAS file.
    """
    assets_before={key:dict(value) for key,value in catalog.assets.items()}
    files_before={path.name for path in catalog.output.iterdir()}
    brush_count,skipped_count=len(catalog.brushes),len(catalog.skipped)
    try:
        return produce()
    except (ValueError, ET.ParseError, OSError):
        cleanup_error=None
        candidates={asset.get('file') for asset in catalog.assets.values()}
        try:
            for name in candidates:
                if not isinstance(name,str) or not re.fullmatch(r'[a-f0-9]{64}\.bin',name) or name in files_before:
                    continue
                path=catalog.output/name
                try:
                    if path.is_symlink():
                        raise OSError('Refusing native-preset rollback of a symlink')
                    path.unlink(missing_ok=True)
                except OSError as error:
                    cleanup_error=error
        finally:
            catalog.assets.clear();catalog.assets.update(assets_before)
            del catalog.brushes[brush_count:]
            del catalog.skipped[skipped_count:]
        if cleanup_error is not None:
            # Abort the whole CLI, rather than publishing a manifest after a
            # failed rollback. The API removes its owned work directory.
            raise RuntimeError('Native preset rollback failed') from cleanup_error
        raise


class _BundleResources(dict):
    # Only pattern consumers see additional formats; other resource lookup and
    # MD5 fallback must retain their historical candidate set.
    def __init__(self, values, patterns=None, abr=None):
        super().__init__(values)
        self.pattern_resources = dict(getattr(values, 'pattern_resources', {}) if patterns is None else patterns)
        self.abr_resources = dict(getattr(values, 'abr_resources', {}) if abr is None else abr)
        self.gradient_resources = dict(getattr(values, 'gradient_resources', {}))
        self.palette_resources = dict(getattr(values, 'palette_resources', {}))
        self.archive_keys = set(getattr(values, 'archive_keys', ()))


def _archive_resource_keys(resources):
    # Keep ZIP origin through ChainMap and the lazy mask-component wrappers.
    from collections import ChainMap
    if isinstance(resources,ChainMap):
        archive=set();seen=set()
        for mapping in resources.maps:
            archive.update(_archive_resource_keys(mapping)-seen)
            seen.update(mapping)
        return archive
    return set(getattr(resources,'archive_keys',())) | {key for key,value in resources.items() if isinstance(value,_ArchiveResource)}


def _pattern_bundle_resources(resources):
    # Native lowerers wrap the external map in one or more ChainMaps. Their
    # private overlays must not erase the separately scoped bundle patterns.
    from collections import ChainMap
    if isinstance(resources, ChainMap):
        result = {}
        for mapping in reversed(resources.maps): result.update(_pattern_bundle_resources(mapping))
        return result
    return getattr(resources, 'pattern_resources', {})


def _abr_bundle_resources(resources):
    from collections import ChainMap
    if isinstance(resources, ChainMap):
        result = {}
        for mapping in reversed(resources.maps): result.update(_abr_bundle_resources(mapping))
        return result
    return getattr(resources, 'abr_resources', {})


class _ArchiveResource:
    # One callable per immutable ZIP member for the lifetime of a conversion.
    # Keep only the digest across presets; release unselected decoded bytes.
    def __init__(self,archive,name,*,registered=False,profile=None):
        self.profile = profile
        self.registered = registered or profile is not None
        self.archive=archive;self.name=name;self.digest=None;self.pattern_name=...
        self.current_version = None
        self.unreadable_pattern_png = None
    def __call__(self):
        return self.archive.read(self.name)


def _registered_filename(source):
    if isinstance(source, _ArchiveResource) and source.registered:
        return source.profile[0] if source.profile else source.name.partition('/')[2]
    return None



def _unreadable_registered_png(source, payload=None):
    if _registered_filename(source) is None or not source.name.lower().endswith('.png'):
        return False
    if source.unreadable_pattern_png is None:
        # KisAllResourcesModel only returns successfully loaded resources.
        # Probe only matching registered PNGs and leave size policy and other
        # codecs to the normal decoder. Cache the verdict, not decoded pixels.
        data = source() if payload is None else payload
        if not data.startswith(b'\x89PNG\r\n\x1a\n'):
            return False
        try:
            with Image.open(io.BytesIO(data)) as image:
                if image.width * image.height <= MAX_PIXELS:
                    image.load()
        except OSError:
            source.unreadable_pattern_png = True
        except Image.DecompressionBombError:
            source.unreadable_pattern_png = False
        else:
            source.unreadable_pattern_png = False
    return source.unreadable_pattern_png


def _profile_resource_name(source):
    return source.profile[1] if isinstance(source, _ArchiveResource) and source.profile else None


def _matches_resource_digest(source, requested, actual):
    return requested == actual or (isinstance(source, _ArchiveResource) and source.profile is not None
                                   and requested in source.profile[3])


def _resource_penalty(source, filename='', name=''):
    label = _profile_resource_name(source)
    inactive = label is not None and not source.profile[2]
    return (100 * inactive + 2 * bool(filename and _registered_filename(source) != filename)
            + bool(name and label is not None and label != name))


def _archive_pat_header_name(value):
    size=value.archive.getinfo(value.name).file_size
    with value.archive.open(value.name) as source:
        prefix=source.read(24)
        if len(prefix)!=24:return None
        header=int.from_bytes(prefix[:4],'big')
        if header<25 or header>4121 or header>size:return None
        prefix+=source.read(header-24)
    return _valid_pat_header_name(prefix,size,PurePosixPath(value.name).name)


def _valid_pat_header_name(prefix,total_size,fallback_name=''):
    if len(prefix)<25 or prefix[20:24]!=b'GPAT':return None
    header,version,w,h,channels,magic=struct.unpack('>6I',prefix[:24])
    if (header<25 or header>4121 or header>len(prefix) or prefix[header-1]!=0 or version!=1 or magic!=0x47504154 or
        w*h>MAX_PIXELS or min(w,h)<1 or channels not in (1,2,3,4) or total_size!=header+w*h*channels):return None
    try:name=prefix[24:header-1].decode('utf-8')
    except UnicodeDecodeError:return None
    name=name or fallback_name
    return name if name and len(name.encode('utf-8'))<=4096 and '\ufffd' not in name else None


def _manifest_bundle_members(archive, names):
    """Select the archive members registered by Krita's bundle storage."""
    manifest_path='META-INF/manifest.xml'
    if manifest_path not in names:
        # Keep support for bare resource ZIPs accepted as .bundle imports.
        return names
    ns='{urn:oasis:names:tc:opendocument:xmlns:manifest:1.0}'
    root=ET.fromstring(archive.read(manifest_path))
    if root.tag!=ns+'manifest':
        raise ValueError('Invalid Krita bundle manifest root')
    archive_members=set(names)
    registered=set()
    for entry in root.findall(ns+'file-entry'):
        member=entry.get(ns+'full-path')
        resource_type=entry.get(ns+'media-type')
        if not member or not resource_type or entry.get(ns+'md5sum') is None:
            continue
        # Krita first checks that the original manifest path exists. Its
        # storage iterator strips the first component and opens the resource
        # under the declared type, keeping the remaining subfolders.
        if member not in archive_members:
            continue
        _, separator, relative_name = member.partition('/')
        typed_name = resource_type + '/' + (relative_name if separator else member)
        if typed_name in archive_members and not typed_name.endswith('/'):
            registered.add(typed_name)
    return sorted(registered, key=lambda member: member.encode('utf-16-be'))


def _bundle_version_groups(names):
    groups={}
    for member in sorted(names):
        resource_type, _, filename=member.partition('/')
        versioned=re.fullmatch(r'(.*)\.([0-9]+)\.(.+)', filename)
        if versioned:
            basename, version, suffix=versioned.groups()
            digits=version.lstrip('0')
            version=int(digits or '0') if len(digits)<=10 else 0
            if version>2147483647:
                version=0
        else:
            basename, _, suffix=PurePosixPath(filename).name.partition('.')
            version=-1
        key=(resource_type,basename+suffix)
        groups.setdefault(key, []).append((version, member))
    return ([member for _, member in sorted(versions)] for versions in groups.values())


def _latest_bundle_preset(archive, versions):
    # The cache only registers valid resources. Preflight the container so a
    # corrupt PNG cannot hide a valid earlier version. Lowering a preset to
    # Grafetto can fail for unrelated reasons and must not trigger fallback.
    for name in reversed(versions):
        try:
            if name.lower().endswith('.myb'):
                from mypaint_import import could_register_raw_myb
                raw = archive.read(name)
                if not raw.startswith(b'\x89PNG\r\n\x1a\n'):
                    if could_register_raw_myb(raw):
                        return name
                    continue
                _read_kpp_xml(raw)
            else:
                _read_kpp_xml(archive.read(name))
        except (ValueError, ET.ParseError, OSError, Image.DecompressionBombError, zipfile.BadZipFile):
            continue
        return name
    # Preserve the diagnostic for the latest candidate if none can be read.
    return versions[-1]


def _check_bundle_resource_container(resource):
    payload = resource()
    kind = resource.name.partition('/')[0]
    suffix = PurePosixPath(resource.name).suffix.lower()
    if kind == 'patterns':
        _texture_raster(payload, resource.name)
    elif suffix == '.png':
        with Image.open(io.BytesIO(payload)) as image:
            if image.format != 'PNG' or image.width*image.height > MAX_PIXELS:
                raise ValueError('Invalid Krita PNG brush dimensions or format')
            image.load()
    elif suffix == '.svg':
        ET.fromstring(payload)
    elif suffix == '.gbr':
        if len(payload) < 20:
            raise ValueError('Truncated GBR header')
        header, version, width, height, channels = struct.unpack_from('>5I', payload)
        if header < (20 if version == 1 else 28) or header + width*height*channels > len(payload):
            raise ValueError('Truncated GBR resource')
    elif suffix == '.gih':
        # Keep supported scope checks in gih(). Here recognize only an
        # unreadable container, independently of ranks and selection modes.
        first = payload.find(b'\n')
        second = payload.find(b'\n', first+1) if first >= 0 else -1
        if second < 0 or len(payload)-second-1 < 20:
            raise ValueError('Truncated GIH resource')
    elif suffix == '.ggr':
        from native_filter192 import _ggr_gradient_header
        _ggr_gradient_header(payload)
    elif suffix == '.gpl' and not payload.startswith(b'GIMP Palette'):
        raise ValueError('Invalid GPL header')
    elif suffix == '.kpl' and not zipfile.is_zipfile(io.BytesIO(payload)):
        raise ValueError('Invalid KPL container')


def _link_bundle_resource_versions(archive, resources, *, resource_type=None):
    """Index historical checksums against the last registered readable version."""
    members = (name for name, value in resources.items()
               if isinstance(value, _ArchiveResource) and value.archive is archive and value.profile is None
               and (resource_type is None or value.name.startswith(resource_type+'/')))
    invalid = set()
    for versions in _bundle_version_groups(members):
        if len(versions) < 2:
            continue
        valid = []
        for name in versions:
            resource = resources[name]
            try:
                _check_bundle_resource_container(resource)
            except (ValueError, ET.ParseError, OSError, Image.DecompressionBombError, zipfile.BadZipFile):
                invalid.add(name)
            else:
                valid.append(resource)
        if valid:
            for resource in valid[:-1]:
                resource.current_version = valid[-1]
    for name in invalid:
        del resources[name]
    return invalid


def _bundle_resources(archive, external=None):
    entries=archive.infolist()
    if len(entries)>4096 or sum(e.file_size for e in entries)>1024*1024*1024 or any(e.file_size>MAX_XML*2 for e in entries):
        raise ValueError('Krita bundle expansion/count limit')
    names=[e.filename for e in entries]
    if len(set(names))!=len(names) or any(n.startswith('/') or '\\' in n or '..' in PurePosixPath(n).parts for n in names):
        raise ValueError('Unsafe or duplicate Krita bundle member')
    archive_names=set(names)
    names=_manifest_bundle_members(archive,names)
    resources=_BundleResources(external if external is not None else {})
    # Stock and multi-input CLI can already have an index of this bundle.
    # Preserve the registration order and reuse that index in this case.
    indexes = (resources, resources.gradient_resources, resources.palette_resources,
               resources.pattern_resources, resources.abr_resources)
    if any(isinstance(value, _ArchiveResource) and value.archive.filename == archive.filename
           for index in indexes for value in index.values()):
        return names, archive_names, resources
    registered = 'META-INF/manifest.xml' in archive_names
    profile = read_profile(archive, names)
    if profile:
        names = [*profile, *(name for name in names if name not in profile)]

    def capture(name):
        return _ArchiveResource(archive, name, registered=registered, profile=profile.get(name))

    resources.gradient_resources.update({n: capture(n) for n in names
                                         if (n.startswith('gradients/') if registered else 'gradients' in PurePosixPath(n).parts[:-1])
                                         and n.lower().endswith(('.svg', '.ggr'))})
    resources.palette_resources.update({n: capture(n) for n in names
                                        if (n.startswith('palettes/') if registered else 'palettes' in PurePosixPath(n).parts[:-1])
                                        and n.lower().endswith(('.gpl', '.kpl'))})
    resources.abr_resources.update({n:capture(n) for n in names if len(PurePosixPath(n).parts)>1 and PurePosixPath(n).parts[0].lower()=='brushes' and n.lower().endswith('.abr')})
    resources.pattern_resources.update({n:capture(n) for n in names if len(PurePosixPath(n).parts)>1 and PurePosixPath(n).parts[0].lower()=='patterns' and n.lower().endswith(('.png','.pat','.jpg','.jpeg','.webp','.bmp','.tif','.tiff'))})
    if registered:
        _link_bundle_resource_versions(archive, resources.gradient_resources)
        _link_bundle_resource_versions(archive, resources.palette_resources)
        invalid_patterns = _link_bundle_resource_versions(archive, resources.pattern_resources)
        names = [name for name in names if name not in invalid_patterns]

    # Explicit prepared SVG bytes (the pinned stock adapter) keep their
    # previous resolver precedence. Raw bundle SVG is a fallback captured
    # member, never a URL/path opened by its filename.
    prepared_svg_names={PurePosixPath(n).name for n in resources if n.lower().endswith('.svg')}
    resources.update({n:resources.pattern_resources.get(n) or resources.gradient_resources.get(n) or capture(n) for n in names if (not registered or n.startswith(('brushes/', 'patterns/'))) and (n.lower().endswith(('.gbr','.gih','.png','.pat','.jpg','.jpeg','.webp')) or (n.lower().endswith('.svg') and (n in profile or PurePosixPath(n).name not in prepared_svg_names)))})
    if registered:
        _link_bundle_resource_versions(archive, resources, resource_type='brushes')
    resources.archive_keys.update(key for key,value in resources.items() if isinstance(value,_ArchiveResource))
    return names, archive_names, resources


def register_krita_bundle(target, archive, storage_key):
    """Add a supplied bundle as a distinct storage without flattening names."""
    _, _, indexed = _bundle_resources(archive)
    for destination, source in (
        (target, indexed),
        (target.pattern_resources, indexed.pattern_resources),
        (target.abr_resources, indexed.abr_resources),
        (target.gradient_resources, indexed.gradient_resources),
        (target.palette_resources, indexed.palette_resources),
    ):
        for name, value in source.items():
            destination[storage_key+'/'+name] = value


def convert_krita(path, catalog, external=None, *, sequential_xy=False, stroke_input=False, timed_input=None):
    # None is the new shared CLI/API/stock default, False is explicit legacy.
    default_policy=DEFAULT_NATIVE_INPUT_POLICY if timed_input is None else None
    if timed_input is None:timed_input=False
    if type(sequential_xy) is not bool: raise ValueError('Sequential XY opt-in must be an explicit boolean')
    if type(stroke_input) is not bool: raise ValueError('Stroke input opt-in must be an explicit boolean')
    if type(timed_input) is not bool: raise ValueError('Timed input opt-in must be an explicit boolean')
    if path.suffix.lower() in ('.kpp','.myb'):
        try:
            raw=path.read_bytes()
            if path.suffix.lower()=='.myb' and not raw.startswith(b'\x89PNG\r\n\x1a\n'):
                from mypaint_import import mypaint_preset
                preview=path.with_name(path.stem+'_prev.png')
                result=_native_preset_transaction(catalog,lambda:mypaint_preset(raw,path.name,catalog,preview.read_bytes() if preview.exists() else None,surface_policy='krita-legacy-v1',native_host_clock=default_policy==DEFAULT_NATIVE_INPUT_POLICY))
            else:
                result=_native_preset_transaction(catalog,lambda:preset(raw,path.name,catalog,external if external is not None else {}, sequential_xy=sequential_xy,stroke_input=stroke_input,timed_input=timed_input,_default_input_policy=default_policy))
            catalog.brushes.append(result)
        except (ValueError, ET.ParseError, OSError) as error:
            catalog.skipped.append({'name':path.stem,'reasons':[str(error)]})
        return
    with zipfile.ZipFile(path) as archive:
        names, archive_names, resources = _bundle_resources(archive, external)
        presets=sorted(n for n in names if n.lower().endswith(('.kpp','.myb')))
        if 'META-INF/manifest.xml' in archive_names:
            # Both Krita KPP and the MyPaint plugin register under
            # PaintOpPresets; an extension alone does not set the type.
            registered_presets = (name for name in presets if name.startswith('paintoppresets/'))
            presets = sorted(
                _latest_bundle_preset(archive, versions) if len(versions) > 1 else versions[0]
                for versions in _bundle_version_groups(registered_presets)
            )
        for name in presets:
            try:
                if name.lower().endswith('.myb'):
                    raw=archive.read(name)
                    if raw.startswith(b'\x89PNG\r\n\x1a\n'):
                        catalog.brushes.append(_native_preset_transaction(catalog,lambda:preset(raw,name,catalog,resources, sequential_xy=sequential_xy,stroke_input=stroke_input,timed_input=timed_input,_default_input_policy=default_policy)))
                    else:
                        from mypaint_import import mypaint_preset
                        preview=str(PurePosixPath(name).with_suffix(''))+'_prev.png'
                        catalog.brushes.append(_native_preset_transaction(catalog,lambda:mypaint_preset(raw,name,catalog,archive.read(preview)if preview in archive_names else None,surface_policy='krita-legacy-v1',native_host_clock=default_policy==DEFAULT_NATIVE_INPUT_POLICY)))
                else:
                    catalog.brushes.append(_native_preset_transaction(catalog,lambda:preset(archive.read(name),name,catalog,resources, sequential_xy=sequential_xy,stroke_input=stroke_input,timed_input=timed_input,_default_input_policy=default_policy)))
            except (ValueError, ET.ParseError, OSError, Image.DecompressionBombError, zipfile.BadZipFile) as error:
                catalog.skipped.append({'name':PurePosixPath(name).stem,'reasons':[str(error)]})
