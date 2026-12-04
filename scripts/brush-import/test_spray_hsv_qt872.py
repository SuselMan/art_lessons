"""Public Spray HSV option uses Qt boolean and integer conversions."""
import base64,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class SprayHsvQt872(unittest.TestCase):
 def test_active_qt_booleans_and_integer_channels(self):
  for flag in ('true','yes','no','YES',' false '):
   for typed in (False,True):
    for hue,expected in (('90',.5),('1.5',0),('1e1',0),('garbage',0)):
     with self.subTest(flag=flag,typed=typed,hue=hue),tempfile.TemporaryDirectory() as tmp:
      def field(key,value):
       text=base64.b64encode(value.encode()).decode() if typed else value
       return '<param name="'+key+'"'+(' type="bytearray"' if typed else '')+'>'+text+'</param>'
      opts='<param name="PaintOpAction">1</param><param name="Spray/diameter">100</param><param name="Spray/scale">1</param><param name="Spray/particleCount">12</param>'+field('ColorOption/useRandomHSV',flag)+field('ColorOption/hue',hue)
      path=Path(tmp)/'x.kpp';path.write_bytes(kpp(engine='spraybrush',resources=opts));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
      self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['spray']['color']['hue'],expected)
 def test_qt_false_leaves_hsv_inactive(self):
  for flag in ('','0','false','FALSE'):
   with self.subTest(flag=flag),tempfile.TemporaryDirectory() as tmp:
    opts='<param name="PaintOpAction">1</param><param name="Spray/diameter">100</param><param name="Spray/scale">1</param><param name="Spray/particleCount">12</param><param name="ColorOption/useRandomHSV">'+flag+'</param><param name="ColorOption/hue">90</param>'
    path=Path(tmp)/'x.kpp';path.write_bytes(kpp(engine='spraybrush',resources=opts));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
    self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['spray']['color']['hue'],0)
