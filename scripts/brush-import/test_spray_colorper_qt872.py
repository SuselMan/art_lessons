"""Public native Spray per-particle color uses Qt string booleans."""
import base64,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class SprayColorPerQt872(unittest.TestCase):
 def test_color_policy_qt_flags(self):
  for value,expected in [('true',True),('yes',True),('no',True),('YES',True),(' false ',True),('false',False),('0',False),('',False)]:
   for typed in (False,True):
    with self.subTest(value=value,typed=typed),tempfile.TemporaryDirectory() as tmp:
     text=base64.b64encode(value.encode()).decode() if typed else value
     flag='<param name="ColorOption/colorPerParticle"'+(' type="bytearray"' if typed else '')+'>'+text+'</param>'
     opts='<param name="PaintOpAction">1</param><param name="Spray/diameter">100</param><param name="Spray/scale">1</param><param name="Spray/particleCount">12</param>'+flag
     path=Path(tmp)/'x.kpp';path.write_bytes(kpp(engine='spraybrush',resources=opts));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
     self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['spray']['color']['perParticle'],expected)

 def test_wash_and_timed_spray_keep_the_native_color_policy(self):
  for action,timer,flag,expected in (
      ('2','','<param name="ColorOption/colorPerParticle"> false </param>',True),
      ('1','<param name="PaintOpSettings/isAirbrushing">true</param>','<param name="ColorOption/colorPerParticle" type="bytearray">/w==</param>',True),
      ('2','','<param name="ColorOption/colorPerParticle" type="bytearray">RkFMU0U=</param>',False)):
   with self.subTest(action=action,flag=flag),tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'x.kpp'
    opts=f'<param name="PaintOpAction">{action}</param><param name="Spray/particleCount">4</param>{timer}{flag}'
    path.write_bytes(kpp(engine='spraybrush',resources=opts));catalog=Catalog(Path(tmp)/'out')
    convert_krita(path,catalog)
    self.assertEqual(catalog.skipped,[])
    self.assertEqual(catalog.brushes[0]['descriptor']['spray']['color']['perParticle'],expected)
