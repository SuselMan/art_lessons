"""Public KPP ingestion of the scoped native Precision policy."""
from pathlib import Path
import tempfile
import unittest
from PIL import Image

from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp
from test_krita_image_sampling import png


class PixelPrecisionTest(unittest.TestCase):
    def test_imports_typed_precision_and_auto_position_hint(self):
        extra = (
            '<param name="KisPrecisionOption/precisionLevel" type="bytearray">NA==</param>'
            '<param name="KisPrecisionOption/AutoPrecisionEnabled">true</param>'
            '<param name="PressureRotation">true</param>'
            '<param name="RotationUseCurve">false</param>'
        )
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            path = directory / 'precision.kpp'
            path.write_bytes(kpp(resources=extra))
            catalog = Catalog(directory / 'output')
            convert_krita(path, catalog)
            self.assertEqual(catalog.skipped, [])
            actual = catalog.brushes[0]['descriptor']['behavior']['precision']
            self.assertEqual(actual, {'level': 4, 'auto': True, 'imprecisePosition': True})


    def test_imports_nondefault_precision_for_rectangular_png(self):
        extra = '<param name="KisPrecisionOption/precisionLevel">2</param>'
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            path = directory / 'image.kpp'
            path.write_bytes(kpp('<Brush type="png_brush" filename="tip.png"/>', resources=extra))
            catalog = Catalog(directory / 'output')
            convert_krita(path, catalog, {'tip.png': png(Image.new('L', (24, 12), 128))})
            self.assertEqual(catalog.skipped, [])
            descriptor = catalog.brushes[0]['descriptor']
            self.assertEqual(descriptor['behavior']['precision'],
                             {'level': 2, 'auto': False, 'imprecisePosition': False})
            rect = descriptor['tip']['imageSampling']['sourceRect']
            self.assertEqual((rect['width'], rect['height']), (24, 12))

    def test_retains_unpadded_static_mask_dimensions_without_integer_sampling(self):
        extra = '<param name="KisPrecisionOption/precisionLevel">2</param>'
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            path = directory / 'image.kpp'
            path.write_bytes(kpp('<Brush type="png_brush" filename="tip.png"/>', resources=extra))
            catalog = Catalog(directory / 'output')
            source = png(Image.new('RGBA', (23, 12), (0, 0, 0, 128)))
            convert_krita(path, catalog, {'tip.png': source})
            self.assertEqual(catalog.skipped, [])
            descriptor = catalog.brushes[0]['descriptor']
            self.assertNotIn('imageSampling', descriptor['tip'])
            self.assertEqual(descriptor['behavior']['precision']['bitmapSize'], {'width': 23, 'height': 12})

    def test_retains_precision_for_static_image_and_lightness(self):
        extra = '<param name="KisPrecisionOption/precisionLevel">2</param>'
        source = png(Image.new('RGBA', (23, 12), (200, 50, 0, 128)))
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            for application, plane in ((1, 'color'), (2, 'material')):
                with self.subTest(application=application):
                    path = directory / f'image{application}.kpp'
                    path.write_bytes(kpp(f'<Brush type="png_brush" filename="tip.png" brushApplication="{application}" BrushVersion="2"/>', resources=extra))
                    catalog = Catalog(directory / f'output{application}')
                    convert_krita(path, catalog, {'tip.png': source})
                    self.assertEqual(catalog.skipped, [])
                    descriptor = catalog.brushes[0]['descriptor']
                    self.assertIn(plane, descriptor['tip'])
                    self.assertEqual(descriptor['behavior']['precision']['bitmapSize'], {'width': 23, 'height': 12})
