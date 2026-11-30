import tempfile
import unittest
import zipfile
from pathlib import Path

from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp


class MissingCurveWidthTests(unittest.TestCase):
    def test_root_and_timed_native_width(self):
        cases = (
            ('missing', '', 0, 259),
            ('zero', '<param name="Curve/lineWidth">0</param>', 0, 259),
            ('explicit', '<param name="Curve/lineWidth">1</param>', 1, 53),
            ('timed', '<param name="PaintOpSettings/isAirbrushing">true</param>', 0, 195),
            ('erase', '<param name="EraserMode">true</param>', 0, 225),
        )
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name, resources, width, version in cases:
                with self.subTest(name=name):
                    path = root / (name + '.kpp')
                    path.write_bytes(kpp(engine='curvebrush', resources=resources, implicit_curve_width=True))
                    catalog = Catalog(root / ('out-' + name))
                    convert_krita(path, catalog)
                    row, = catalog.brushes
                    self.assertEqual(row['sourceDefaults']['sizePx'], width)
                    self.assertEqual(row['descriptor']['version'], version)
                    self.assertEqual(row['descriptor']['curveTrace']['version'], 3 if width == 0 else 2)

    def test_bundle_continues_after_empty_history(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = root / 'curves.bundle'
            with zipfile.ZipFile(path, 'w') as bundle:
                bundle.writestr('paintoppresets/missing.kpp', kpp(engine='curvebrush', implicit_curve_history=True))
                bundle.writestr('paintoppresets/valid.kpp', kpp(engine='curvebrush', implicit_curve_width=True))
            catalog = Catalog(root / 'out')
            convert_krita(path, catalog)
            self.assertEqual([row['source'] for row in catalog.brushes], ['valid.kpp'])
            self.assertIn('missing strokeHistorySize', catalog.skipped[0]['reasons'][0])
