"""Public Spray background color flags use Qt string booleans."""
import base64,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class SprayBackgroundQt872(unittest.TestCase):
 def test_background_qt_flags(self):
  for native,key in (('fillBackground','fillBackground'),('mixBgColor','mixBackground')):
   for value,expected in [('true',True),('yes',True),('no',True),('YES',True),(' false ',True),('false',False),('0',False),('',False)]:
    for typed in (False,True):
     with self.subTest(native=native,value=value,typed=typed),tempfile.TemporaryDirectory() as tmp:
      text=base64.b64encode(value.encode()).decode() if typed else value
      flag='<param name="ColorOption/'+native+'"'+(' type="bytearray"' if typed else '')+'>'+text+'</param>'
      opts='<param name="PaintOpAction">1</param><param name="Spray/diameter">100</param><param name="Spray/scale">1</param><param name="Spray/particleCount">12</param>'+flag
      path=Path(tmp)/'x.kpp';path.write_bytes(kpp(engine='spraybrush',resources=opts));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
      self.assertEqual(c.skipped,[]);color=c.brushes[0]['descriptor']['spray']['color']
      if expected:self.assertTrue(color[key])
      else:self.assertNotIn(key,color)
