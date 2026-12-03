import unittest

from krita_import import xml
from native_filter192 import canvas_gradient_palette


class CanvasGradientTest(unittest.TestCase):
    def test_svg_variable_stops_take_the_canvas_colors_and_alpha(self):
        source = b'''<svg xmlns="http://www.w3.org/2000/svg"
                          xmlns:krita="http://krita.org/namespaces/svg/krita">
          <linearGradient>
            <stop offset="0" stop-color="#000000" krita:stop-type="foreground-stop"/>
            <stop offset="1" stop-color="#ffffff" krita:stop-type="background-stop"/>
          </linearGradient>
        </svg>'''
        palette = canvas_gradient_palette(source, '.svg', bytes.fromhex('ff000080'), bytes.fromhex('0000ffff'), xml)
        self.assertEqual(len(palette), 2048)
        self.assertEqual(palette[:8], 'ff000080')
        self.assertEqual(palette[-8:], '0000ffff')

    def test_ggr_preserves_segment_interpolation_with_variable_endpoints(self):
        segment = '0 0.5 1 0 0 0 1 0 0 0 1 {} 0 1 3'
        source = 'GIMP Gradient\nName: Canvas\n1\n' + segment
        colors = (bytes.fromhex('000000ff'), bytes.fromhex('ffffffff'))
        linear = canvas_gradient_palette(source.format(0).encode(), '.ggr', *colors, xml)
        sinusoidal = canvas_gradient_palette(source.format(2).encode(), '.ggr', *colors, xml)
        self.assertEqual(sinusoidal[:8], '000000ff')
        self.assertEqual(sinusoidal[-8:], 'ffffffff')
        self.assertLess(int(sinusoidal[512:514], 16), int(linear[512:514], 16))
