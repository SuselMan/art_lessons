"""Public KPP ingestion of the scoped native Precision policy."""
from pathlib import Path
import struct
import tempfile
import unittest
from PIL import Image

from brush_contract import Catalog
from krita_import import convert_krita, preset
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


    def test_explicit_level_five_survives_without_changing_implicit_defaults(self):
        extra = '<param name="KisPrecisionOption/precisionLevel">5</param>'
        with tempfile.TemporaryDirectory() as tmp:
            catalog = Catalog(Path(tmp))
            implicit = preset(kpp(), 'default.kpp', catalog, {})
            explicit = preset(kpp(resources=extra), 'explicit.kpp', catalog, {})
            self.assertNotIn('precision', implicit['descriptor']['behavior'])
            self.assertEqual(explicit['descriptor']['behavior']['precision'],
                             {'level': 5, 'auto': False, 'imprecisePosition': False})

    def test_extended_pixel_compositors_keep_dab_precision(self):
        extra = '<param name="KisPrecisionOption/precisionLevel">2</param>'
        for mode, version in (('allanon', 236), ('modulo', 268), ('xor', 282)):
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as tmp:
                directory = Path(tmp)
                path = directory / 'precision.kpp'
                path.write_bytes(kpp(mode=mode, resources=extra))
                catalog = Catalog(directory / 'output')
                convert_krita(path, catalog)
                self.assertEqual(catalog.skipped, [])
                descriptor = catalog.brushes[0]['descriptor']
                self.assertEqual(descriptor['version'], version)
                self.assertEqual(descriptor['behavior']['precision']['level'], 2)

    def test_recorded_pen_keeps_precision_after_sensor_evaluation(self):
        from convert import validate_portable_profile
        from test_recorded_pen188 import authored

        data = authored('Rotation', '<params id="rotation"/>', {'KisPrecisionOption/precisionLevel': '3'})
        with tempfile.TemporaryDirectory() as tmp:
            result = preset(data, 'pen.kpp', Catalog(Path(tmp)), {})
            descriptor = result['descriptor']
            self.assertEqual(descriptor['version'], 188)
            self.assertEqual(descriptor['behavior']['precision'],
                             {'level': 3, 'auto': False, 'imprecisePosition': True})
            validate_portable_profile(descriptor)

    def test_wash_final_composite_keeps_dab_precision(self):
        from convert import validate_portable_profile

        extra = ('<param name="PaintOpAction">2</param>'
                 '<param name="KisPrecisionOption/precisionLevel">2</param>')
        for mode, version in (('greater', 198), ('dissolve', 201)):
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as tmp:
                result = preset(kpp(mode=mode, resources=extra), 'wash.kpp', Catalog(Path(tmp)), {})
                descriptor = result['descriptor']
                self.assertEqual(descriptor['version'], version)
                self.assertEqual(descriptor['behavior']['precision']['level'], 2)
                validate_portable_profile(descriptor)

    def test_native_color_sources_keep_precision_for_uniform_paint_or_fallback(self):
        from convert import validate_portable_profile

        for kind in ('gradient', 'uniform_random', 'total_random', 'pattern', 'lockedpattern'):
            with self.subTest(kind=kind), tempfile.TemporaryDirectory() as tmp:
                extra = (f'<param name="ColorSource/Type">{kind}</param>'
                         '<param name="KisPrecisionOption/precisionLevel">2</param>')
                result = preset(kpp(resources=extra), 'color.kpp', Catalog(Path(tmp)), {})
                descriptor = result['descriptor']
                self.assertEqual(descriptor['version'], 290)
                self.assertEqual(descriptor['behavior']['precision']['level'], 2)
                validate_portable_profile(descriptor)

    def test_native_airbrush_retains_precision(self):
        extra = (
            '<param name="PaintOpSettings/isAirbrushing">true</param>'
            '<param name="KisPrecisionOption/AutoPrecisionEnabled">true</param>'
        )
        # The native timer policy is chosen by the public entry point only.
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'airbrush.kpp'
            path.write_bytes(kpp(resources=extra))
            catalog = Catalog(Path(tmp) / 'out')
            convert_krita(path, catalog, {})
            self.assertEqual(catalog.skipped, [])
            descriptor = catalog.brushes[0]['descriptor']
            self.assertEqual(descriptor['version'], 195)
            self.assertEqual(descriptor['behavior']['timing']['rate'], 20.0)
            self.assertEqual(descriptor['behavior']['precision'],
                             {'level': 5, 'auto': True, 'imprecisePosition': True})

    def test_independent_mask_keeps_root_precision(self):
        from test_independent_mask190 import native

        for timer, version in (({}, 190), ({'PaintOpSettings/isAirbrushing': 'true'}, 195)):
            with self.subTest(version=version), tempfile.TemporaryDirectory() as tmp:
                _, catalog = native(tmp, {'KisPrecisionOption/precisionLevel': '2', 'PaintOpAction': '2', **timer})
                self.assertEqual(catalog.skipped, [])
                descriptor = catalog.brushes[0]['descriptor']
                self.assertEqual(descriptor['version'], version)
                root = descriptor['behavior']
                self.assertEqual(root['precision']['level'], 2)
                self.assertEqual(root['dual']['sampling'], 'independent')
                self.assertNotIn('precision', root['dual']['brush']['behavior'])

    def test_independent_child_retains_its_own_precision(self):
        from test_independent_mask190 import native

        with tempfile.TemporaryDirectory() as tmp:
            _, catalog = native(tmp, {
                'KisPrecisionOption/precisionLevel': '2',
                'MaskingBrush/Preset/KisPrecisionOption/precisionLevel': '4',
            })
            self.assertEqual(catalog.skipped, [])
            root = catalog.brushes[0]['descriptor']['behavior']
            self.assertEqual(root['precision']['level'], 2)
            self.assertEqual(root['dual']['brush']['behavior']['precision']['level'], 4)

    def test_tangent_uses_only_base_paintop_position_hints(self):
        extra = (
            '<param name="KisPrecisionOption/AutoPrecisionEnabled">true</param>'
            '<param name="PressureRotation">true</param>'
            '<param name="RotationUseCurve">false</param>'
        )
        with tempfile.TemporaryDirectory() as tmp:
            result = preset(kpp(resources=extra, engine='tangentnormal'), 'normal.kpp', Catalog(Path(tmp)), {})
            self.assertEqual(result['descriptor']['behavior']['precision'],
                             {'level': 5, 'auto': True, 'imprecisePosition': False})

    def test_clone_retains_nondefault_precision(self):
        extra = '<param name="KisPrecisionOption/precisionLevel">2</param>'
        with tempfile.TemporaryDirectory() as tmp:
            result = preset(kpp(resources=extra, engine='duplicate'), 'clone.kpp', Catalog(Path(tmp)), {})
            self.assertEqual(result['descriptor']['behavior']['precision'],
                             {'level': 2, 'auto': False, 'imprecisePosition': False})

    def test_filter_retains_precision_in_ordinary_and_smudge_modes(self):
        for smudge in ('false', 'true'):
            with self.subTest(smudge=smudge), tempfile.TemporaryDirectory() as tmp:
                extra = (
                    '<param name="Filter/id">invert</param>'
                    f'<param name="Filter/smudgeMode">{smudge}</param>'
                    '<param name="KisPrecisionOption/precisionLevel">2</param>'
                )
                result = preset(kpp(resources=extra, engine='filter', mode='copy'), 'filter.kpp', Catalog(Path(tmp)), {})
                self.assertEqual(result['descriptor']['behavior']['precision'],
                                 {'level': 2, 'auto': False, 'imprecisePosition': False})

    def test_hatching_retains_precision_for_the_fixed_selection_mask(self):
        extra = '<param name="KisPrecisionOption/precisionLevel">2</param>'
        with tempfile.TemporaryDirectory() as tmp:
            result = preset(kpp(resources=extra, engine='hatchingbrush'), 'hatch.kpp', Catalog(Path(tmp)), {})
            self.assertIn('hatching', result['descriptor'])
            self.assertEqual(result['descriptor']['behavior']['precision'],
                             {'level': 2, 'auto': False, 'imprecisePosition': False})

    def test_native_auto_noise_bypasses_cache_at_all_levels(self):
        definition = ('<Brush type="auto_brush" density=".44" randomness=".5">'
                      '<MaskGenerator type="circle" id="default" diameter="40" ratio="1" hfade="1" vfade="1"/>'
                      '</Brush>')
        extra = '<param name="KisPrecisionOption/precisionLevel">1</param>'
        with tempfile.TemporaryDirectory() as tmp:
            result = preset(kpp(definition, resources=extra), 'noise.kpp', Catalog(Path(tmp)), {})
            self.assertIn('autoNoise', result['descriptor']['tip'])
            self.assertNotIn('precision', result['descriptor']['behavior'])
            self.assertTrue(any(note['feature'] == 'pixelPrecision' and note['status'] == 'supported'
                                for note in result['compatibility']))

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

    def test_retains_pipe_dimensions_or_uses_existing_frame_geometry(self):
        def frame(width, height, value):
            header = struct.pack('>7I', 29, 2, width, height, 1, 0x47494d50, 25)
            return header + bytes(1) + bytes([value]) * (width * height)

        extra = '<param name="KisPrecisionOption/precisionLevel">2</param>'
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            path = directory / 'image.kpp'
            path.write_bytes(kpp('<Brush type="gbr_brush" filename="tip.gih"/>', resources=extra))
            header = b'Authored pipe\n2 ncells:2 dim:1 rank0:2 sel0:incremental\n'
            for last_width in (8, 12):
                with self.subTest(last_width=last_width):
                    source = header + frame(8, 4, 64) + frame(last_width, 4, 128)
                    catalog = Catalog(directory / f'output{last_width}')
                    convert_krita(path, catalog, {'tip.gih': source})
                    self.assertEqual(catalog.skipped, [])
                    descriptor = catalog.brushes[0]['descriptor']
                    precision = descriptor['behavior']['precision']
                    if last_width == 8:
                        self.assertEqual(precision['bitmapSize'], {'width': 8, 'height': 4})
                    else:
                        self.assertNotIn('bitmapSize', precision)
                        self.assertEqual(descriptor['tip']['animation']['geometry']['frames'][1]['sourceWidth'], 12)
