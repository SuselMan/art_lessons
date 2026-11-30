"""Curve width and history use QVariant::toInt, not Python float parsing."""
import base64,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset
from test_krita import kpp

class CurveQtInt(unittest.TestCase):
    def test_explicit_integers_and_invalid_numeric_spellings(self):
        for field in ('lineWidth','strokeHistorySize'):
            for kind in ('string','bytearray'):
                for raw,expected in [('3',3),(' +3 ',3),('3.0',None),('3e0',None),('',None)]:
                    with self.subTest(field=field,kind=kind,raw=raw),tempfile.TemporaryDirectory() as tmp:
                        value=base64.b64encode(raw.encode()).decode() if kind=='bytearray' else raw
                        extra=f'<param name="Curve/{field}" type="{kind}">{value}</param>'
                        data=kpp(engine='curvebrush',resources=extra)
                        if expected is None and field=='lineWidth':expected=0
                        if expected is None:
                            with self.assertRaises(ValueError):preset(data,'bad.kpp',Catalog(Path(tmp)),{})
                        else:
                            row=preset(data,'good.kpp',Catalog(Path(tmp)),{})
                            actual=row['sourceDefaults']['sizePx'] if field=='lineWidth' else row['descriptor']['curveTrace']['history']
                            self.assertEqual(actual,expected)
