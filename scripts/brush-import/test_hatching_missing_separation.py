import tempfile
import unittest
import zipfile
from pathlib import Path

from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp


class HatchingMissingSeparationTests(unittest.TestCase):
    def test_public_import_rejects_native_zero_and_keeps_explicit_positive(self):
        cases = [('missing', '', True), ('zero', '<param name="Hatching/separation">0</param>', False),
                 ('positive', '<param name="Hatching/separation">6</param>', False)]
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name, params, missing in cases:
                with self.subTest(name=name):
                    path = root / (name + '.kpp')
                    path.write_bytes(kpp(engine='hatchingbrush', resources=params, implicit_hatching_separation=missing))
                    catalog = Catalog(root / ('out-' + name))
                    convert_krita(path, catalog)
                    self.assertEqual(len(catalog.brushes), int(name == 'positive'))
                    self.assertEqual(len(catalog.skipped), int(name != 'positive'))
                    if missing:
                        self.assertIn('missing separation', catalog.skipped[0]['reasons'][0])

    def test_bundle_keeps_valid_neighbor(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = root / 'hatching.bundle'
            with zipfile.ZipFile(path, 'w') as bundle:
                bundle.writestr('paintoppresets/missing.kpp', kpp(engine='hatchingbrush', implicit_hatching_separation=True))
                bundle.writestr('paintoppresets/valid.kpp', kpp(engine='hatchingbrush'))
            catalog = Catalog(root / 'out')
            convert_krita(path, catalog)
            self.assertEqual([row['source'] for row in catalog.brushes], ['valid.kpp'])
            self.assertIn('missing separation', catalog.skipped[0]['reasons'][0])


if __name__ == '__main__':
    unittest.main()
