"""An omitted mode must not silently become BuildUp for these paintops."""
import tempfile
import unittest
from pathlib import Path

from brush_contract import Catalog
from krita_import import preset
from test_krita import kpp


class ImplicitWashTests(unittest.TestCase):
    def test_implicit_wash_does_not_hide_duplicate_parameters(self):
        for engine in ('sketchbrush', 'spraybrush'):
            with self.subTest(engine=engine), tempfile.TemporaryDirectory() as tmp:
                duplicate = '<param name="CompositeOp">normal</param>'
                with self.assertRaisesRegex(ValueError, 'Duplicate Krita parameter'):
                    preset(kpp(engine=engine, implicit_action=True, resources=duplicate), 'duplicate.kpp', Catalog(Path(tmp)), {})

    def test_missing_action_is_rejected_for_each_engine(self):
        for engine in ('curvebrush', 'gridbrush'):
            with self.subTest(engine=engine), tempfile.TemporaryDirectory() as tmp:
                with self.assertRaisesRegex(ValueError, 'Implicit Krita Wash'):
                    preset(kpp(engine=engine, implicit_action=True), 'implicit.kpp', Catalog(Path(tmp)), {})

    def test_sketch_spray_missing_action_matches_explicit_wash(self):
        for engine in ('sketchbrush', 'spraybrush'):
            with self.subTest(engine=engine), tempfile.TemporaryDirectory() as tmp:
                implicit = preset(kpp(engine=engine, implicit_action=True), 'implicit.kpp', Catalog(Path(tmp) / 'implicit'), {})['descriptor']
                explicit = preset(kpp(engine=engine, resources='<param name="PaintOpAction">2</param>'), 'explicit.kpp', Catalog(Path(tmp) / 'explicit'), {})['descriptor']
                implicit.pop('id'); explicit.pop('id')
                self.assertEqual(implicit, explicit)
                self.assertEqual(implicit['behavior']['rendering']['accumulation'], 'alphaDarken')

    def test_explicit_buildup_remains_available(self):
        for engine in ('sketchbrush', 'curvebrush', 'particlebrush', 'gridbrush', 'spraybrush'):
            with self.subTest(engine=engine), tempfile.TemporaryDirectory() as tmp:
                grid = '<param name="Grid/scale">1</param>' if engine == 'gridbrush' else ''
                result = preset(kpp(engine=engine, resources='<param name="PaintOpAction">1</param>'+grid), 'explicit.kpp', Catalog(Path(tmp)), {})
                self.assertEqual(result['descriptor']['behavior']['rendering']['accumulation'], 'directOver')

    def test_pixel_implicit_action_remains_available(self):
        with tempfile.TemporaryDirectory() as tmp:
            result = preset(kpp(), 'pixel.kpp', Catalog(Path(tmp)), {})
            self.assertEqual(result['descriptor']['behavior']['rendering']['accumulation'], 'directOver')

    def test_explicit_supported_wash_remains_available(self):
        for engine in ('sketchbrush', 'particlebrush', 'gridbrush', 'spraybrush'):
            with self.subTest(engine=engine), tempfile.TemporaryDirectory() as tmp:
                grid = '<param name="Grid/scale">1</param>' if engine == 'gridbrush' else ''
                result = preset(kpp(engine=engine, resources='<param name="PaintOpAction">2</param>'+grid), 'wash.kpp', Catalog(Path(tmp)), {})
                self.assertEqual(result['descriptor']['behavior']['rendering']['accumulation'], 'alphaDarken')
