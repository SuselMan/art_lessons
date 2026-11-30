"""Pinned KisColorOptionData reads an absent colorPerParticle as false."""
import tempfile
import unittest
from pathlib import Path

from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp


class SprayColorPerParticleDefault(unittest.TestCase):
    def test_public_default_and_explicit_values(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for timed in (False, True):
                for value, expected in ((None, False), ('false', False), ('true', True)):
                    with self.subTest(timed=timed, value=value):
                        params = '<param name="PaintOpAction">1</param><param name="ColorOption/useRandomOpacity">true</param>'
                        if value is not None:
                            params += '<param name="ColorOption/colorPerParticle">' + value + '</param>'
                        if timed:
                            params += '<param name="PaintOpSettings/isAirbrushing">true</param>'
                        stem = str(timed) + str(value)
                        path = root / (stem + '.kpp')
                        path.write_bytes(kpp(engine='spraybrush', resources=params))
                        catalog = Catalog(root / ('out-' + stem))
                        convert_krita(path, catalog)
                        self.assertEqual(catalog.skipped, [])
                        self.assertEqual(len(catalog.brushes), 1)
                        self.assertEqual(catalog.brushes[0]['descriptor']['spray']['color']['perParticle'], expected)
