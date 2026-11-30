"""Curve option flags use QVariant QString/QByteArray boolean conversion."""
import base64,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset
from test_krita import kpp

class CurveFlagsQt(unittest.TestCase):
    def test_qt_flags_in_public_kpp(self):
        for key,field in [('smoothing','smoothing'),('makeConnection','connect')]:
            for kind in ('string','bytearray'):
                for value,expected in [('',False),('0',False),('FALSE',False),('true',True),('no',True),('yes',True),(' false ',True)]:
                    with self.subTest(key=key,kind=kind,value=value),tempfile.TemporaryDirectory() as tmp:
                        text=base64.b64encode(value.encode()).decode() if kind=='bytearray' else value
                        extra=f'<param name="Curve/{key}" type="{kind}">{text}</param><param name="Curve/strokeHistorySize">3</param><param name="Curve/lineWidth">4</param>'
                        record=preset(kpp(engine='curvebrush',resources=extra),'flag.kpp',Catalog(Path(tmp)),{})
                        self.assertIs(record['descriptor']['curveTrace'][field],expected)
