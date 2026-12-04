"""QVariant boolean witnesses for public native195 airbrush settings.

Qt 5.15.13 QVariant(QString/QByteArray).convert(Bool) gives false only for
empty, '0', case-insensitive 'false'; whitespace and 'no' remain true.
"""
import base64,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class NativeTimingQtBool872(unittest.TestCase):
 def test_public_kpp_preserves_qt_boolean_flags(self):
  for key,field in (('PaintOpSettings/ignoreSpacing','ignoreDistanceSpacing'),('PaintOpSettings/updateSpacingBetweenDabs','updateSpacingBetweenDabs')):
   for kind in ('string','bytearray'):
    for value,expected in (('false',False),('FALSE',False),('0',False),('true',True),('no',True),(' false ',True),(' 0 ',True)):
     with self.subTest(key=key,kind=kind,value=value),tempfile.TemporaryDirectory() as tmp:
      encoded=base64.b64encode(value.encode()).decode() if kind=='bytearray' else value
      xml='<param name="PaintOpSettings/isAirbrushing">true</param><param name="'+key+'" type="'+kind+'">'+encoded+'</param>'
      p=Path(tmp)/'test.kpp';p.write_bytes(kpp(engine='paintbrush',resources=xml));c=Catalog(Path(tmp)/'out');convert_krita(p,c)
      self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['version'],195)
      self.assertIs(c.brushes[0]['descriptor']['behavior']['timing'][field],expected)
