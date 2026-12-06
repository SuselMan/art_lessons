import io
import tempfile
import unittest
from pathlib import Path

from PIL import Image

from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp


class LargePngTip872(unittest.TestCase):
    def test_pixel_image_keeps_both_dimensions_and_rightmost_texel(self):
        for width, height in ((2049, 2), (3000, 4), (2, 2049), (2048, 3), (3, 2048)):
            with self.subTest(width=width, height=height), tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                source = root / 'brush.kpp'
                source.write_bytes(kpp(
                    '<Brush type="png_brush" filename="tip.png" BrushVersion="2" brushApplication="1"/>'
                ))
                image = Image.new('RGBA', (width, height), (32, 48, 64, 128))
                image.putpixel((width - 1, height - 1), (12, 34, 56, 78))
                encoded = io.BytesIO()
                image.save(encoded, format='PNG')
                catalog = Catalog(root / 'out')
                convert_krita(source, catalog, {'tip.png': encoded.getvalue()})
                self.assertEqual(catalog.skipped, [])
                brush = catalog.brushes[0]
                self.assertEqual(brush['sourceDefaults']['sizePx'], max(width, height))
                self.assertFalse(any('Downsampled' in warning for warning in brush['warnings']))
                tip = brush['descriptor']['tip']
                self.assertEqual(tip['packedImage'], {'width': width, 'height': height})
                for asset, expected in zip([tip['mask'], *tip['color']['planes']], (78, 12, 34, 56)):
                    plane = (catalog.output / catalog.assets[asset]['file']).read_bytes()
                    area = width * height
                    self.assertEqual(plane[area - 1], expected)
                    self.assertEqual(plane[area:], bytes(len(plane) - area))
