"""Native UI Grid division range at the public KPP entry."""
import tempfile
import unittest
from pathlib import Path

from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp


class GridDivision25(unittest.TestCase):
    def test_public_import_keeps_native_ui_endpoints(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for division in (0, 16, 17, 25, 26):
                with self.subTest(division=division):
                    data = kpp(engine='gridbrush', resources=(
                        '<param name="Grid/gridWidth">20</param>'
                        '<param name="Grid/gridHeight">20</param>'
                        '<param name="Grid/scale">1</param>'
                        f'<param name="Grid/divisionLevel">{division}</param>'))
                    path = root / f'{division}.kpp'
                    path.write_bytes(data)
                    catalog = Catalog(root / f'out-{division}')
                    convert_krita(path, catalog)
                    if division == 26:
                        self.assertEqual(catalog.brushes, [])
                        self.assertTrue(catalog.skipped)
                    else:
                        self.assertEqual(catalog.skipped, [])
                        self.assertEqual(catalog.brushes[0]['descriptor']['grid']['division'], division)
