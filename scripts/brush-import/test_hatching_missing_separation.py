import tempfile
import unittest
import zipfile
from pathlib import Path

from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp


class HatchingMissingSeparationTests(unittest.TestCase):
    def test_public_import_keeps_native_zero_and_explicit_positive(self):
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
                    self.assertEqual(catalog.skipped, [])
                    hatch = catalog.brushes[0]['descriptor']['hatching']
                    self.assertEqual(hatch['separation'], 6 if name == 'positive' else 0)

    def test_bundle_keeps_valid_neighbor(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = root / 'hatching.bundle'
            with zipfile.ZipFile(path, 'w') as bundle:
                bundle.writestr('paintoppresets/missing.kpp', kpp(engine='hatchingbrush', implicit_hatching_separation=True))
                bundle.writestr('paintoppresets/valid.kpp', kpp(engine='hatchingbrush'))
            catalog = Catalog(root / 'out')
            convert_krita(path, catalog)
            self.assertEqual({row['source']: row['descriptor']['hatching']['separation'] for row in catalog.brushes},
                             {'missing.kpp': 0, 'valid.kpp': 6})
            self.assertEqual(catalog.skipped, [])


if __name__ == '__main__':
    unittest.main()
