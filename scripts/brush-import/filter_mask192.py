"""Whole native FilterOp coverage. Private origin, never a public Pixel opt-in."""
from contextvars import ContextVar
import math
from PIL import Image
FILTER192=ContextVar('native_filter_mask192',default=False)
MODES={'normal':'normal','multiply':'multiply','screen':'screen','overlay':'overlay','darken':'darken','lighten':'lighten','burn':'colorBurn','dodge':'colorDodge','linear_burn':'linearBurn','linear_dodge':'add','add':'add','subtract':'subtract','diff':'difference','exclusion':'exclusion','soft_light':'softLight','hard_light':'hardLight','divide':'divide','hue':'hue','saturation':'saturation','color':'color','luminosity':'luminosity','linear light':'linearLight','vivid_light':'vividLight','pin_light':'pinLight','hard mix':'kritaHardMix','hard_mix_photoshop':'hardMixPhotoshop','darker color':'darkerColor','lighter color':'lighterColor'}
from pixel_rgb_modes import PIXEL_RGB_MODES

FILTER_RGB_MODES = {
    **MODES,
    **PIXEL_RGB_MODES,
    'soft_light': 'softLightPhotoshop',
    'soft_light_svg': 'softLight',
}

FILTER_EXTENDED_MODES = {
    'dissolve': 'dissolve',
    'alphadarken': 'pixelAlphaDarken', 'marker': 'pixelMarker',
    'behind': 'pixelBehind', 'greater': 'pixelGreater',
    'destination-in': 'pixelDestinationIn', 'destination-atop': 'pixelDestinationAtop',
    'copy_red': 'pixelCopyRed', 'copy_green': 'pixelCopyGreen', 'copy_blue': 'pixelCopyBlue',
    'combine_normal': 'pixelCombineNormal', 'tangent_normalmap': 'pixelTangentNormalMap',
}

FAST_OVERLAY_MODES = {
    **MODES, **PIXEL_RGB_MODES,
    'soft_light': 'softLightPhotoshop', 'soft_light_svg': 'softLight',
    'copy': 'pixelCopy', 'copy_red': 'pixelCopyRed', 'copy_green': 'pixelCopyGreen',
    'copy_blue': 'pixelCopyBlue', 'combine_normal': 'pixelCombineNormal',
    'tangent_normalmap': 'pixelTangentNormalMap', 'behind': 'pixelBehind',
    'destination-atop': 'pixelDestinationAtop', 'destination-in': 'pixelDestinationIn',
    'erase': 'pixelDestinationIn', 'greater': 'pixelGreater',
    'alphadarken': 'pixelAlphaDarken', 'marker': 'pixelMarker', 'dissolve': 'dissolve',
}

COMPOSITES=('copy','erase',*dict.fromkeys((*FILTER_RGB_MODES.values(),*FILTER_EXTENDED_MODES.values(),'hardMix')))
APPLICATIONS=('multiply','subtract','darken','overlay','linearDodge','linearBurn','colorDodge','colorBurn','hardMixPhotoshop','hardMixSofterPhotoshop','height','linearHeight','heightPhotoshop','linearHeightPhotoshop')
def image_coverage192(image):
    """Functional default-sRGB GrayA conversion; arbitrary ICC is not identical."""
    def decode(x):
        x=x/255
        return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
    linear=[decode(i)for i in range(256)]
    def encode(y):return 12.92*y if y<=.0031308 else 1.055*y**(1/2.4)-.055
    return Image.frombytes('L',image.size,bytes(min(255,max(0,round(encode(.2126*linear[r]+.7152*linear[g]+.0722*linear[b])*a)))for r,g,b,a in image.convert('RGBA').get_flattened_data()))
def scope192(d,*,clock195=False):
    from canonical_effect_scopes import _number
    obj=lambda x:isinstance(x,dict)
    if not obj(d)or type(d.get('version'))is not int or d['version']!=(195 if clock195 else 192) or d.get('model')!='mixer'or d.get('category')!='wet'or type(d.get('paperInteraction'))not in(int,float)or d.get('paperInteraction')!=0:return False
    f=d.get('filter');b=d.get('behavior');t=d.get('tip');m=d.get('mixer')
    if not all(obj(x)for x in(f,b,t,m)):return False
    if any(k in d for k in('wet','scatter','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','clone','mypaint','tangentNormal')):return False
    common={'version','kind','maskPolicy','sourcePolicy','smudgeMode','composite'}
    if f.get('maskPolicy')!='native-dab-v1'or f.get('sourcePolicy')!='canonical-begin-v1'or type(f.get('smudgeMode'))is not bool or f.get('composite')not in COMPOSITES:return False
    kind=f.get('kind')
    if kind in ('lensBlur', 'motionBlur'):
        limits = {'angle': 359, 'sides': 8, 'radius': 100, 'halfWidth': 100, 'halfHeight': 100} if kind == 'lensBlur' else {'angle': 179, 'length': 200}
        if set(f) != common | limits.keys() or type(f.get('version')) is not int or f['version'] != 3:
            return False
        if any(type(f[key]) is not int or not 0 <= f[key] <= maximum for key, maximum in limits.items()) or f.get('sides') in (1, 2):
            return False
    elif kind == 'nativeBlur':
        ranges = {'radiusX': 100, 'radiusY': 100, 'strength': 100, 'angle': 179}
        if set(f) != common | ranges.keys() | {'shape'} or type(f.get('version')) is not int or f['version'] != 3 or f.get('shape') not in ('ellipse', 'rectangle'):
            return False
        if any(type(f[key]) is not int or not 0 <= f[key] <= maximum for key, maximum in ranges.items()):
            return False
    elif kind in ('softBlur','hardBlur'):
        if type(f.get('version'))is not int or f['version']!=3 or set(f)!=common|{'radiusX','radiusY'} or type(f.get('radiusX'))is not int or not 1<=f['radiusX']<=64 or f.get('radiusY')!=f['radiusX'] or kind=='hardBlur' and f['radiusX']!=10:return False
    elif kind == 'colorTransfer':
        if set(f) != common | {'mean','secondMoment'} or type(f.get('version')) is not int or f['version'] != 3:
            return False
        for key, maximum in (('mean',65535), ('secondMoment',65535**2)):
            value = f[key]
            if not isinstance(value,list) or len(value) != 3 or any(type(c) not in (int,float) or not 0 <= c <= maximum for c in value):
                return False
    elif kind == 'propagateColors':
        if set(f) != common | {'metric','bounded','amount','expandAlpha'} or type(f.get('version')) is not int or f['version'] != 3:
            return False
        if f['metric'] not in ('chessboard','cityBlock','euclidean') or type(f['bounded']) is not bool or type(f['expandAlpha']) is not bool:
            return False
        if type(f['amount']) not in (int,float) or not 0 <= f['amount'] <= 500:
            return False
    elif kind == 'raindrops':
        ranges = {'dropSize': (5, 200), 'number': (0, 500), 'fishEyes': (1, 100), 'seed': (-2147483648, 2147483647)}
        if set(f) != common | ranges.keys() or type(f.get('version')) is not int or f['version'] != 3:
            return False
        if any(type(f[key]) is not int or not lo <= f[key] <= hi for key, (lo, hi) in ranges.items()):
            return False
    elif kind == 'indexColors':
        if set(f) != common | {'palette','weights','alphaSteps'} or type(f.get('version')) is not int or f['version'] != 3:
            return False
        def triple(value, channel):
            return isinstance(value,(list,tuple)) and len(value) == 3 and all(map(channel,value))
        if not isinstance(f['palette'],list) or len(f['palette']) > 6400 or not all(
            triple(color,lambda c: type(c) is int and 0 <= c <= 65535) for color in f['palette']
        ):
            return False
        if not triple(f['weights'],lambda c: type(c) in (int,float) and abs(c) <= 3.402823466e38):
            return False
        if type(f['alphaSteps']) is not int or not 0 <= f['alphaSteps'] <= 65535:
            return False
    elif kind == 'autoContrast':
        if set(f) != common or type(f.get('version')) is not int or f['version'] != 3:
            return False
    elif kind == 'waveletNoiseReducer':
        if set(f) != common | {'threshold'} or type(f.get('version')) is not int or f['version'] != 3:
            return False
        if type(f['threshold']) not in (int,float) or not 0 <= f['threshold'] <= 256:
            return False
    elif kind == 'gaussianNoiseReducer':
        limits = {'threshold': 255, 'windowsize': 10}
        if set(f) != common | limits.keys() or type(f.get('version')) is not int or f['version'] != 3:
            return False
        if any(type(f[key]) is not int or not 0 <= f[key] <= maximum for key, maximum in limits.items()):
            return False
    elif kind == 'roundCorners':
        if set(f) != common | {'radius'} or type(f.get('version')) is not int or f['version'] != 3 or type(f.get('radius')) is not int or not 1 <= f['radius'] <= 2147483647:
            return False
    elif kind == 'variableEmboss':
        if set(f) != common | {'depth'} or type(f.get('version')) is not int or f['version'] != 3 or type(f.get('depth')) is not int or not 0 <= f['depth'] <= 300:
            return False
    elif kind == 'wave':
        limits = {'wavelength': 99999, 'shift': 99999, 'amplitude': 99999, 'shape': 1}
        if set(f) != common | {'horizontal', 'vertical'} or type(f.get('version')) is not int or f['version'] != 3:
            return False
        for axis in (f['horizontal'], f['vertical']):
            if not isinstance(axis, dict) or set(axis) != set(limits):
                return False
            if any(type(axis[key]) is not int or not 0 <= axis[key] <= maximum for key, maximum in limits.items()):
                return False
    elif kind in ('oilPaint','pixelize','smallTiles','randomPick'):
        limits={'oilPaint':{'brushSize':(0,5),'smooth':(0,255)},
                'pixelize':{'pixelWidth':(1,512),'pixelHeight':(1,512)},
                'smallTiles':{'numberOfTiles':(1,5)},'randomPick':{'level':(0,100),'opacity':(0,100)}}[kind]
        extra={'windowsize','seeds'} if kind=='randomPick' else set()
        if type(f.get('version')) is not int or f['version']!=3 or set(f)!=common|set(limits)|extra:return False
        if any(type(f[key]) is not int or not lo<=f[key]<=hi for key,(lo,hi) in limits.items()):return False
        if kind=='randomPick' and (not _number(f['windowsize'],0,100) or not isinstance(f['seeds'],list) or len(f['seeds'])!=3 or any(seed is not None and (type(seed) is not int or not -2147483648<=seed<=2147483647) for seed in f['seeds'])):return False
    elif kind=='noise':
        if type(f.get('version'))is not int or f['version'] not in (3,280) or set(f)!=common|{'level','opacity','grayscale','seeds'} or type(f.get('grayscale'))is not bool or any(type(f.get(k))is not int or not 0<=f[k]<=100 for k in ('level','opacity')) or not isinstance(f.get('seeds'),list) or len(f['seeds'])!=4 or any(not (f['version']==280 and x is None) and (type(x)is not int or not (-2147483648 if f['version']==280 else 0)<=x<=2147483647) for x in f['seeds']):return False
    elif kind == 'heightToNormal':
        if (set(f) != common | {'radiusX', 'radiusY', 'operator', 'defaultHaloX', 'defaultHaloY', 'channel', 'swizzle'}
                or type(f.get('version')) is not int or f['version'] != 3
                or not all(_number(f[key], 0, 100) for key in ('radiusX', 'radiusY'))
                or not all(type(f[key]) is bool for key in ('defaultHaloX', 'defaultHaloY'))
                or f['operator'] not in ('sobel', 'prewitt', 'simple')
                or type(f['channel']) is not int or not 0 <= f['channel'] <= 3
                or not isinstance(f['swizzle'], list) or len(f['swizzle']) != 3
                or any(type(value) is not int or not 0 <= value <= 5 for value in f['swizzle'])):
            return False
    elif kind == 'phongBumpmap':
        if (set(f) != common | {'channel', 'normalMap', 'ambient', 'diffuse', 'specular', 'shininess', 'lights'}
                or type(f.get('version')) is not int or f['version'] != 3
                or f['channel'] is not None and (type(f['channel']) is not int or not 0 <= f['channel'] <= 3)
                or type(f['normalMap']) is not bool
                or not all(_number(f[key], 0, 1) for key in ('ambient', 'diffuse', 'specular'))
                or type(f['shininess']) is not int or not 0 <= f['shininess'] <= 10000
                or not isinstance(f['lights'], list) or len(f['lights']) > 4):
            return False
        for light in f['lights']:
            if (not isinstance(light, dict) or set(light) != {'azimuth', 'inclination', 'color'}
                    or any(type(light[key]) is not int or not -360 <= light[key] <= 360 for key in ('azimuth', 'inclination'))
                    or not isinstance(light['color'], list) or len(light['color']) != 3
                    or any(type(value) is not int or not 0 <= value <= 255 for value in light['color'])):
                return False
    elif kind == 'fixedConvolution':
        if set(f) != common | {'kernel'} or type(f.get('version')) is not int or f['version'] != 3 or f.get('kernel') not in ('mean removal', 'emboss laplascian', 'emboss all directions', 'emboss horizontal and vertical', 'emboss vertical only', 'emboss horizontal only'):
            return False
    elif kind == 'sharpen':
        if set(f) != common or type(f.get('version')) is not int or f['version'] != 3:
            return False
    elif kind == 'edgeDetection':
        if (set(f) != common | {'radiusX', 'radiusY', 'operator', 'output', 'transparency', 'defaultHaloX', 'defaultHaloY'}
                or type(f.get('version')) is not int or f['version'] != 3
                or not all(_number(f[key], 0, 100) for key in ('radiusX', 'radiusY'))
                or not all(type(f[key]) is bool for key in ('transparency', 'defaultHaloX', 'defaultHaloY'))
                or f['operator'] not in ('sobel', 'prewitt', 'simple')
                or f['output'] not in ('pythagorean', 'radian', 'xGrowth', 'xFall', 'yGrowth', 'yFall')):
            return False
    elif kind == 'gaussianHighPass':
        if (set(f) != common | {'blurAmount', 'defaultHalo'} or type(f.get('version')) is not int
                or f['version'] != 3 or not _number(f['blurAmount'], 0, 250) or type(f['defaultHalo']) is not bool):
            return False
    elif kind == 'channelCurves':
        if (set(f) != common | {'relative', 'rows', 'drivers'} or type(f.get('version')) is not int
                or f['version'] != 3 or type(f['relative']) is not bool
                or not isinstance(f['rows'], list) or len(f['rows']) != 8
                or not isinstance(f['drivers'], list) or len(f['drivers']) != 8):
            return False
        for row, driver in zip(f['rows'], f['drivers']):
            if type(driver) is not int or not 0 <= driver <= 7:
                return False
            if row is not None and (not isinstance(row, list) or len(row) != 256
                                    or any(type(value) is not int or not 0 <= value <= 65535 for value in row)):
                return False
            if f['relative'] and row is not None and driver == 0:
                return False
    elif kind == 'levels':
        if (set(f) != common | {'curves', 'logarithmic'} or type(f.get('version')) is not int
                or f['version'] != 3 or type(f['logarithmic']) is not bool
                or not isinstance(f['curves'], list) or len(f['curves']) != 8):
            return False
        for curve in f['curves']:
            if not isinstance(curve, list) or len(curve) != 5 or any(not _number(value, 0, 1) for value in (*curve[:2], *curve[3:])) or not _number(curve[2], 0, 100):
                return False
    elif kind == 'halftone':
        def rgba(data):
            return isinstance(data, list) and len(data) == 4 and all(type(c) is int and 0 <= c <= 255 for c in data)

        def template_valid(value):
            if (not isinstance(value, dict)
                    or set(value) != {'width', 'height', 'values', 'forward', 'cells', 'origin', 'aligned'}
                    or type(value['aligned']) is not bool
                    or any(type(value[key]) is not int or not 1 <= value[key] <= 256 for key in ('width', 'height'))):
                return False
            values = value['values']
            return (isinstance(values, list) and len(values) == value['width'] * value['height']
                    and all(type(c) is int and 0 <= c <= 65535 for c in values)
                    and isinstance(value['forward'], list) and len(value['forward']) == 4
                    and all(_number(c, -256, 256) for c in value['forward'])
                    and all(isinstance(value[key], list) and len(value[key]) == 2
                            and all(type(c) is int and 1 <= c <= bound for c in value[key])
                            for key, bound in (('cells', 1024), ('origin', 256))))

        def channel_valid(channel):
            if (any(type(channel[key]) is not bool for key in ('enabled', 'invert'))
                    or not _number(channel['hardness'], 0, 1) or not rgba(channel['solid'])):
                return False
            screen = channel['screen']
            if 'seexpr' in channel:
                script = channel['seexpr']
                return (screen is None and channel['enabled']
                        and not {'pattern', 'gradient', 'simplex', 'multigrid'} & channel.keys()
                        and isinstance(script, str) and '\0' not in script
                        and len(script.encode('utf-8', errors='surrogatepass')) <= 16384
                        and not any(0xd800 <= ord(c) <= 0xdfff for c in script))
            if 'multigrid' in channel:
                value = channel['multigrid']

                def rgb(color):
                    return (isinstance(color, list) and len(color) == 3
                            and all(type(c) is int and 0 <= c <= 255 for c in color))

                return (screen is None and not {'pattern', 'gradient', 'simplex'} & channel.keys() and channel['enabled']
                        and isinstance(value, dict)
                        and set(value) == {'rgba', 'divisions', 'dimensions', 'offset', 'ratios', 'lineColor', 'lineWidth',
                                           'connector', 'connectorColor', 'connectorWidth'}
                        and isinstance(value['rgba'], list) and len(value['rgba']) == 1024
                        and all(type(c) is int and 0 <= c <= 255 for c in value['rgba'])
                        and all(type(value[key]) is int and lo <= value[key] <= hi for key, lo, hi in
                                (('divisions', 0, 100), ('dimensions', 3, 36), ('lineWidth', 0, 10000),
                                 ('connector', 0, 5), ('connectorWidth', 0, 10000)))
                        and _number(value['offset'], 0, .5) and isinstance(value['ratios'], list)
                        and len(value['ratios']) == 3 and all(_number(c, -2, 2) for c in value['ratios'])
                        and rgb(value['lineColor']) and rgb(value['connectorColor']))
            if 'simplex' in channel:
                value = channel['simplex']
                return (screen is None and not {'pattern', 'gradient'} & channel.keys() and channel['enabled']
                        and isinstance(value, dict) and set(value) == {'permutation', 'frequency', 'ratioX', 'ratioY', 'looping'}
                        and isinstance(value['permutation'], list) and len(value['permutation']) == 256
                        and all(type(c) is int and 0 <= c <= 255 for c in value['permutation'])
                        and len(set(value['permutation'])) == 256 and type(value['looping']) is bool
                        and all(_number(value[key], 0, 1e5) for key in ('frequency', 'ratioX', 'ratioY')))
            if 'gradient' in channel:
                value = channel['gradient']

                def coordinates(pairs):
                    return (isinstance(pairs, list) and len(pairs) == 2 and
                            all(isinstance(pair, list) and len(pair) == 2 and _number(pair[0], -1e6, 1e6)
                                and type(pair[1]) is int and 0 <= pair[1] <= 4 for pair in pairs))

                return (screen is None and 'pattern' not in channel and channel['enabled'] and isinstance(value, dict)
                        and set(value) == {'rgba', 'start', 'end', 'relative', 'polar', 'shape', 'repeat', 'reverse', 'dither', 'antialias'}
                        and isinstance(value['rgba'], list) and len(value['rgba']) == 1024
                        and all(type(c) is int and 0 <= c <= 255 for c in value['rgba'])
                        and coordinates(value['start']) and coordinates(value['end'])
                        and isinstance(value['relative'], list) and len(value['relative']) == 2
                        and all(type(c) is bool for c in value['relative'])
                        and all(type(value[key]) is bool for key in ('polar', 'reverse', 'dither'))
                        and type(value['shape']) is int and 0 <= value['shape'] <= 8
                        and type(value['repeat']) is int and 0 <= value['repeat'] <= 2
                        and _number(value['antialias'], 0, 1e5))
            if 'pattern' in channel:
                pattern = channel['pattern']
                return (screen is None and channel['enabled'] and isinstance(pattern, dict)
                        and set(pattern) - {'denominator'} == {'matrix', 'width', 'height', 'values'}
                        and ('denominator' not in pattern or isinstance(pattern['denominator'], list)
                             and len(pattern['denominator']) == 2 and all(_number(c, -1e10, 1e10) for c in pattern['denominator']))
                        and isinstance(pattern['matrix'], list) and len(pattern['matrix']) == 6
                        and all(_number(c, -1e10, 1e10) for c in pattern['matrix'])
                        and all(type(pattern[key]) is int and 1 <= pattern[key] <= 256 for key in ('width', 'height'))
                        and isinstance(pattern['values'], list)
                        and len(pattern['values']) == 2 * pattern['width'] * pattern['height']
                        and all(type(c) is int and 0 <= c <= 255 for c in pattern['values']))
            return screen is None or (
                channel['enabled'] and isinstance(screen, dict)
                and set(screen) - {'shape', 'template'} == {'matrix', 'interpolation', 'equalize', 'brightness', 'contrast', 'invert', 'foreground', 'background'}
                and ('template' not in screen or screen['equalize'] is True and template_valid(screen['template']))
                and type(screen.get('shape', 0)) is int and 0 <= screen.get('shape', 0) <= 9
                and isinstance(screen['matrix'], list) and len(screen['matrix']) == 6
                and all(_number(c, -1e10, 1e10) for c in screen['matrix'])
                and type(screen['interpolation']) is int and screen['interpolation'] in (0, 1)
                and all(type(screen[key]) is bool for key in ('equalize', 'invert'))
                and all(_number(screen[key], 0, 1) for key in ('brightness', 'contrast'))
                and all(rgba(screen[key]) for key in ('foreground', 'background')))

        channel_keys = {'enabled', 'hardness', 'invert', 'solid', 'screen'}
        expected = common | channel_keys | {'alpha', 'foreground', 'background'}
        if 'channels' in f:
            expected.add('channels')
            channels = f['channels']
            if (not isinstance(channels, list) or len(channels) != 3
                    or any(not isinstance(value, dict) or set(value) - {'pattern', 'gradient', 'simplex', 'multigrid', 'seexpr'} != channel_keys or not channel_valid(value)
                           for value in channels)):
                return False
        if (set(f) - {'pattern', 'gradient', 'simplex', 'multigrid', 'seexpr'} != expected or type(f.get('version')) is not int or f['version'] != 3
                or type(f['alpha']) is not bool or not all(rgba(f[key]) for key in ('foreground', 'background'))
                or not channel_valid(f)):
            return False
    elif kind == 'palettize':
        expected = common | {'colors', 'lab', 'alphaMode', 'alphaClip', 'alphaIndex'}
        ordered = f.get('ordered')
        if 'ordered' in f:
            expected.add('ordered')
            if (not isinstance(ordered, dict) or set(ordered) != {'mode', 'scale', 'color', 'alpha'}
                    or type(ordered['mode']) is not int or ordered['mode'] not in (0, 1)
                    or not _number(ordered['scale'], 0, 1)
                    or ordered['color'] is not None and not _valid_dither(ordered['color'])
                    or ordered['alpha'] is not None and (f.get('alphaMode') != 3 or not _valid_dither(ordered['alpha']))):
                return False
        if (set(f) != expected
                or type(f.get('version')) is not int or f['version'] != 3 or type(f['lab']) is not bool
                or type(f['alphaMode']) is not int or not 0 <= f['alphaMode'] <= (3 if ordered else 2)
                or not _number(f['alphaClip'], 0, 1)
                or type(f['alphaIndex']) is not int or not 0 <= f['alphaIndex'] <= 65535
                or not isinstance(f['colors'], list) or len(f['colors']) > 256):
            return False
        for color in f['colors']:
            if (not isinstance(color, list) or len(color) != 4
                    or any(type(value) is not int or not 0 <= value <= limit
                           for value, limit in zip(color, (255, 255, 255, 65535)))):
                return False
    elif kind == 'gradientMap':
        dither = f.get('dither')
        expected = common | {'rgba', 'nearest'}
        if 'dither' in f:
            expected.add('dither')
            if not _valid_dither(dither):
                return False
        if (set(f) != expected or type(f.get('version')) is not int or f['version'] != 3
                or type(f['nearest']) is not bool or dither and not f['nearest']
                or not isinstance(f['rgba'], list) or len(f['rgba']) != 256 * 4 * (3 if dither else 1)
                or any(type(channel) is not int or not 0 <= channel <= 255 for channel in f['rgba'])):
            return False
    elif kind == 'dodgeBurn':
        if (set(f) != common | {'burn', 'exposure', 'tone'} or type(f.get('version')) is not int
                or f['version'] != 3 or type(f['burn']) is not bool
                or not _number(f['exposure'], 0, 1)
                or type(f['tone']) is not int or f['tone'] not in (0, 1, 2)):
            return False
    elif kind in ('ascCDL', 'colorToAlpha'):
        colors = ('slope', 'offset', 'power') if kind == 'ascCDL' else ('target',)
        extra = set() if kind == 'ascCDL' else {'threshold', 'targetVisible'}
        if set(f) != common | set(colors) | extra or type(f.get('version')) is not int or f['version'] != 3:
            return False
        if any(not isinstance(f[key], list) or len(f[key]) != 3
               or any(type(c) is not int or not 0 <= c <= 255 for c in f[key]) for key in colors):
            return False
        if kind == 'colorToAlpha' and (type(f['targetVisible']) is not bool
                                      or type(f['threshold']) is not int or not -2147483648 <= f['threshold'] <= 2147483647):
            return False
    elif kind == 'hsvAdjustment':
        if set(f) != common | {'model','hue','saturation','value','colorize','legacy'} or type(f.get('version')) is not int or f['version'] != 3:
            return False
        if type(f['colorize']) is not bool or type(f['legacy']) is not bool or any(type(f[key]) is not int for key in ('model','hue','saturation','value')):
            return False
        hue_limit = (100 if f['model'] == 4 else 360) if f['colorize'] else (100 if f['model'] == 4 else 180)
        if not 0 <= f['model'] <= 4 or not (-100 <= f['value'] <= 100) or not (0 if f['colorize'] else -100) <= f['saturation'] <= 100 or not (0 if f['colorize'] else -hue_limit) <= f['hue'] <= hue_limit:
            return False
    elif kind=='hsvSaturation':
        if type(f.get('version'))is not int or f['version']!=3 or set(f)!=common|{'amount'} or not _number(f.get('amount'),-1,1):return False
    elif kind == 'fastColorOverlay':
        color = f.get('color')
        if (set(f) != common | {'color','opacity','blend'} or type(f.get('version')) is not int or f['version'] != 3
                or not isinstance(color,list) or len(color) != 4
                or any(type(channel) is not int or not 0 <= channel <= 255 for channel in color)
                or type(f.get('opacity')) is not int or not 0 <= f['opacity'] <= 100
                or f.get('blend') not in FAST_OVERLAY_MODES.values()):
            return False
    elif kind=='threshold':
        if type(f.get('version')) is not int or f['version']!=3 or set(f)!=common|{'threshold'} or type(f.get('threshold')) is not int or not -1<=f['threshold']<=255:return False
    elif kind in ('maximize','minimize','resetTransparent','normalize'):
        if type(f.get('version')) is not int or f['version']!=3 or set(f)!=common:return False
    elif kind=='colorBalance':
        if type(f.get('version'))is not int or f['version']!=3 or set(f)!=common|{'shadows','midtones','highlights','preserveLuminosity'} or type(f.get('preserveLuminosity'))is not bool:return False
        if any(not isinstance(f.get(k),list)or len(f[k])!=3 or any(not _number(v,-1,1)for v in f[k])for k in ('shadows','midtones','highlights')):return False
    elif kind in('invert','desaturate','posterize'):
        if type(f.get('version'))is not int or f['version']!=2 or set(f)!=common|({'type'}if kind=='desaturate'else{'steps'}if kind=='posterize'else set()):return False
        if kind=='desaturate'and(type(f.get('type'))is not int or not 0<=f['type']<=5):return False
        if kind=='posterize'and(type(f.get('steps'))is not int or not 2<=f['steps']<=128):return False
    elif kind in('gaussian','unsharp'):
        if type(f.get('version'))not in(int,float)or f.get('version')!=1 or set(f)!=common|{'radiusX','radiusY','amount','threshold','lightnessOnly','spatialPolicy'}or any(not _number(f.get(k),0,100 if f['kind']=='gaussian' else 99.99)for k in('radiusX','radiusY')):return False
        if kind=='gaussian'and(f.get('spatialPolicy')!='gaussian-halo-v1'or f.get('amount')!=.5 or type(f.get('threshold'))not in(int,float)or f.get('threshold')!=0 or f.get('lightnessOnly')is not True):return False
        if kind=='unsharp'and(f.get('spatialPolicy')!='unsharp-lab-halo-v1'or f['radiusY']!=f['radiusX']or not _number(f.get('amount'),0,99.99)or type(f.get('threshold'))is not int or not 0<=f['threshold']<=255 or type(f.get('lightnessOnly'))is not bool):return False
    else:return False
    if t.get('kind')not in('round','procedural','bitmap')or set(t)-{'kind','mask','maskBounds','hardness','aspect','rotation','angle','profile','animation','imageSampling','autoNoise','autoShape','alphaThreshold'}:return False
    if set(b)-({'timing'}if clock195 else set())-{'version','rendering','spacing','rotation','strokeInput','speedInput','sequentialRandom','clockRead','dynamics','modulations','mirror','precision'}:return False
    for key in('dynamics','modulations'):
        if key in b and(not obj(b[key])or set(b[key])-{'size','angle','grainDepth'}):return False
    r=b.get('rendering')
    if not obj(r)or set(r)-{'mode','accumulation','blendMode','wetEdges','burntEdges','burntEdgesMode','opacityCeiling'}or any(r.get(k)!=v for k,v in {'mode':'buildUp','accumulation':'directOver','blendMode':'normal','wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'}.items()):return False
    if any(type(m.get(k))not in(int,float)for k in('load','initialLoad','pickup','strength'))or m!={'load':0,'initialLoad':0,'pickup':1,'strength':1,'source':'previousCanvas'}or d.get('flow')!=1 or d.get('flowPer')!='stamp':return False
    for key in('flowByPressure','opacityByPressure'):
        a=d.get(key)
        if not isinstance(a,list)or len(a)<2 or any(not isinstance(p,list)or len(p)!=2 or not _number(p[0],0,1)or type(p[1])not in(int,float)or p[1]!=1 for p in a):return False
    if 'texture'in d:
        x=d['texture'];a=x.get('application')if obj(x)else None
        if not obj(x)or 'material'in x or'eraseId'in x or not obj(a)or set(a)-{'mode','soft'}or a.get('mode')not in APPLICATIONS or type(a.get('soft'))is not bool:return False
    return True

def _valid_dither(dither):
    from canonical_effect_scopes import _number

    if not isinstance(dither, dict) or not _number(dither.get('spread'), 0, 1) or not dither['spread']:
        return False
    if 'seed' in dither:
        if set(dither) != {'spread', 'seed'} or type(dither['seed']) is not int or not -(2**31) <= dither['seed'] < 2**31:
            return False
    else:
        if set(dither) != {'spread', 'width', 'height', 'values'}:
            return False
        width, height, values = (dither[key] for key in ('width', 'height', 'values'))
        if (type(width) is not int or type(height) is not int or not 1 <= min(width, height)
                or max(width, height) > 256 or not isinstance(values, list) or len(values) != width * height
                or any(type(value) is not int or not 0 <= value <= 510 for value in values)):
            return False
    return True


def validate_filter192(d,depth=0):
    if depth or not scope192(d):raise ValueError('Filter192 requires closed native dab coverage scope')
    # Complete physical asset/frame/profile checks run at the portable boundary.
    return d


def validate_filter192_portable(d,sizes,profile,dynamics,parent=None):
    validate_filter192(d,1 if parent is not None else 0)
    from independent_mask190 import validate_mask190_portable
    proxy={k:v for k,v in d.items()if k not in('filter','mixer')}
    proxy.update(version=191,model='stamp',category='paint')
    validate_mask190_portable(proxy,sizes,lambda candidate,**kw:profile(candidate,parent=parent,filter192=d),dynamics,role_validator=lambda candidate,parent: candidate is proxy and parent is None)
