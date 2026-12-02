"""Public KPP ingestion of the scoped native Precision policy."""
from pathlib import Path
import tempfile
import unittest

from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp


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
