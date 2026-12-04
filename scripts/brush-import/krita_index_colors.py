"""Decode the Qt 4.6 Index Colors palette and lower it to Lab16."""
import base64
import colorsys
import math
import struct
from functools import lru_cache

from brush_numeric import numeric, qt_text_int


@lru_cache(maxsize=32)
def lab16(rgb):
    def linear(channel):
        return channel/12.92 if channel <= .04045 else ((channel+.055)/1.055)**2.4

    def axis(value):
        return value**(1/3) if value > 216/24389 else (841/108)*value + 4/29

    r, g, b = map(linear, rgb)
    x = axis((.4360747*r+.3850649*g+.1430804*b)/.96422)
    y = axis(.2225045*r+.7168786*g+.0606169*b)
    z = axis((.0139322*r+.0971045*g+.7141733*b)/.82521)
    return tuple(max(0, min(65535, int(value+.5))) for value in
                 ((116*y-16)*65535/100, (500*(x-y)+128)*257, (200*(y-z)+128)*257))


def qcolor(record):
    spec, _, x, y, z, k = record
    if spec == 0:
        return (0., 0., 0.)
    if spec == 1:
        return x/65535, y/65535, z/65535
    if spec == 2:
        return colorsys.hsv_to_rgb(x/36000 if x < 36000 else 0, y/65535, z/65535)
    if spec == 3:
        return tuple((1-channel/65535)*(1-k/65535) for channel in (x,y,z))
    if spec == 4:
        return colorsys.hls_to_rgb(x/36000 if x < 36000 else 0, z/65535, y/65535)
    if spec == 5:
        return tuple(max(0., min(1., struct.unpack('>e', struct.pack('>H', c))[0])) for c in (x,y,z))
    raise ValueError('Invalid Index Colors QColor spec')


def palette_settings(raw):
    if len(raw) >= 4 and raw[:4] != bytes(4):
        # PaletteGeneratorConfig skips unknown versions and keeps its constructor defaults.
        stock = [(1., 1., 1.), (1., 1., 0.), (160/255, 160/255, 164/255), (0., 0., 0.)]
        return [lab16(color) for color in stock for _ in range(4)], [i % 4 == 0 for i in range(16)], [4]*3, 2, False

    # QDataStream zeroes each read that reaches EOF, including a partial integer.
    # An empty stream therefore disables all entries, producing the native no-op.
    enabled = raw[180:196].ljust(16, b'\0')
    colors = [lab16(qcolor(struct.unpack_from('>B5H', raw, 4+i*11))) if active else (0, 0, 0)
              for i, active in enumerate(enabled)]
    vertical = [int.from_bytes(raw[i:i+4], 'big', signed=True) if len(raw) >= i+4 else 0
                for i in (196, 200, 204)]
    horizontal = int.from_bytes(raw[208:212], 'big', signed=True) if len(raw) >= 212 else 0
    diagonal = len(raw) >= 213 and raw[212] != 0
    if any(not 0 <= steps <= 200 for steps in vertical) or not 0 <= horizontal <= 32:
        raise ValueError('Index Colors ramp outside the native control range')
    return colors, enabled, vertical, horizontal, diagonal


def shades(first, last, steps):
    delta = [math.trunc((b-a)/(steps+1)) for a,b in zip(first,last)]
    return [tuple((a+j*d) & 65535 for a,d in zip(first,delta)) for j in range(1,steps+1)]


def generate(settings):
    colors, enabled, vertical, horizontal, diagonal = settings
    result = [color for color, active in zip(colors,enabled) if active]

    def ramp(a, b, steps):
        if enabled[a] and enabled[b]:
            result.extend(shades(colors[a],colors[b],steps))

    for row in range(3):
        for col in range(4):
            i = row*4+col
            ramp(i,i+4,vertical[row])
    for row in range(4):
        for col in range(3):
            i = row*4+col
            ramp(i,i+1,horizontal)
    if diagonal:
        for row in range(3):
            for col in range(4):
                i = row*4+col
                if col < 3:
                    ramp(i+1,i+4,vertical[row])
                if col > 0:
                    ramp(i-1,i+4,vertical[row])
    return result


def reduce_palette(palette, limit):
    @lru_cache(maxsize=16384)
    def similarity(a, b):
        return 1-math.sqrt(sum((x-y)**2 for x,y in zip(a,b)))/65535

    while len(palette) > limit:
        best = -math.inf
        remove = darker = 0
        for i, current in enumerate(palette):
            left = right = similarity(current,palette[0])
            left_index = 0
            for j, candidate in enumerate(palette):
                if j == i:
                    continue
                score = similarity(current,candidate)
                if candidate[0] < current[0]:
                    if score > left:
                        left, left_index = score, j
                elif score > right:
                    right = score
            if left+right > best:
                best, remove, darker = left+right, i, left_index
        middle = shades(palette[darker],palette[remove],1)
        palette.pop(darker)
        # Native erases the unadjusted second index. Guard its last-index overflow.
        palette.pop(min(remove,len(palette)-1))
        palette.extend(middle)


def lower_index_colors(property_value, props):
    node = props.get('paletteGen')
    raw = b''
    if node is not None:
        text = ''.join(node.itertext())
        raw = base64.b64decode(''.join(text.split()), validate=True) if node.get('type') == 'bytearray' else text.encode()
    palette = generate(palette_settings(raw))
    # KisFilterOp uses factoryConfiguration, while the panel saves its defaults.
    if property_value('reduceColorsEnabled', 'false').lower() not in ('', '0', 'false') and len(palette) > 1:
        limit = qt_text_int(property_value('colorLimit', '0'))
        if not 1 <= limit <= 256:
            raise ValueError('Invalid Index Colors palette reduction limit')
        reduce_palette(palette,limit)
    weights = [numeric(property_value(channel+'Factor','0')) for channel in ('L','a','b')]
    if any(not math.isfinite(w) or abs(w) > 3.402823466e38 for w in weights):
        raise ValueError('Invalid Index Colors weights')
    alpha_steps = qt_text_int(property_value('alphaSteps','0'))
    return dict(version=3, kind='indexColors', palette=palette,
                weights=weights, alphaSteps=alpha_steps if 0 < alpha_steps <= 65535 else 0)
