"""Explicit QByteArray Curve opacity is decoded before numeric conversion."""
import base64,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset
from test_krita import kpp

class CurveOpacityByteArray(unittest.TestCase):
    def test_decoded_opacity_matches_plain_input(self):
        for value in ('','0','0.7','  +.5  ','1e-1'):
            with self.subTest(value=value),tempfile.TemporaryDirectory() as tmp:
                nodes='<param name="Curve/lineWidth">4</param><param name="Curve/strokeHistorySize">3</param>'
                encoded=base64.b64encode(value.encode()).decode()
                typed=nodes+f'<param name="Curve/curvesOpacity" type="bytearray">{encoded}</param>'
                plain=nodes+f'<param name="Curve/curvesOpacity">{value}</param>'
                a=preset(kpp(engine='curvebrush',resources=typed),'a.kpp',Catalog(Path(tmp)/'a'),{})['descriptor']
                b=preset(kpp(engine='curvebrush',resources=plain),'b.kpp',Catalog(Path(tmp)/'b'),{})['descriptor']
                self.assertNotEqual(a['id'],b['id']);a.pop('id');b.pop('id');self.assertEqual(a,b)
    def test_unknown_typed_numeric_encoding_fails_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            encoded=base64.b64encode(b'nonsense').decode()
            data=kpp(engine='curvebrush',resources=f'<param name="Curve/curvesOpacity" type="bytearray">{encoded}</param>')
            with self.assertRaisesRegex(ValueError,'typed Curve numeric encoding'):
                preset(data,'bad.kpp',Catalog(Path(tmp)),{})
