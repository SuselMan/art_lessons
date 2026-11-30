"""Public Spray 2.3 random size flag uses Qt string booleans."""
import base64,io,tempfile,unittest,xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image
from brush_contract import Catalog
from krita_import import convert_krita
from native_mask190 import png_preset
from test_sketch_spray194 import native194

class SprayRandomSizeQt872(unittest.TestCase):
 def test_random_size_qt_flags(self):
  for value,expected in [('true',True),('yes',True),('no',True),('YES',True),(' false ',True),('false',False),('0',False),('',False)]:
   for typed in (False,True):
    with self.subTest(value=value,typed=typed),tempfile.TemporaryDirectory() as tmp:
     raw=native194('spraybrush',params={'ShapeDynamicsVersion':'2.3','ShapeDynamics/enabled':'true','ShapeDynamics/randomSize':value})
     if typed:
      node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset']);p=next(p for p in node.findall('param') if p.get('name')=='ShapeDynamics/randomSize')
      p.set('type','bytearray');p.text=base64.b64encode(value.encode()).decode();raw=png_preset(node)
     path=Path(tmp)/'x.kpp';path.write_bytes(raw);c=Catalog(Path(tmp)/'out');convert_krita(path,c)
     self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['spray']['dynamics']['randomSize'],expected)
