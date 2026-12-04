"""Krita Spray UI admits aspect=0 and scale=0 (KisSprayOpOptionWidget ranges)."""
import tempfile
import unittest
from pathlib import Path

import convert
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp


class SprayZeroGeometry(unittest.TestCase):
    def test_zero_aspect_and_scale_import_without_loss(self):
        for key in ('aspect', 'scale'):
            with self.subTest(key=key), tempfile.TemporaryDirectory() as tmp:
                path = Path(tmp) / 's.kpp'
                path.write_bytes(kpp(engine='spraybrush', resources=f'<param name="Spray/{key}">0</param>'))
                catalog = Catalog(Path(tmp) / 'out')
                convert_krita(path, catalog)
                self.assertEqual(catalog.skipped, [])
                brush = catalog.brushes[0]
                self.assertEqual(brush['descriptor']['spray'][key], 0)
                self.assertFalse([n for n in brush['compatibility'] if n['status'] == 'unsupported'])
                convert.validate_portable_profile(brush['descriptor'])


if __name__ == '__main__':
    unittest.main()
