"""Missing modern ShapeDynamics/enabled uses native false."""
import io,tempfile,unittest,xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image
from brush_contract import Catalog
from krita_import import convert_krita
from native_mask190 import png_preset
from test_sketch_spray194 import native194

class SprayDynamicsDefaultQt872(unittest.TestCase):
 def test_missing_modern_enabled_does_not_inherit_shape_switch(self):
  for shape in ('true','false'):
   with self.subTest(shape=shape),tempfile.TemporaryDirectory() as tmp:
    raw=native194('spraybrush',params={'ShapeDynamicsVersion':'2.3','ShapeDynamics/enabled':'true','ShapeDynamics/randomSize':'true','SprayShape/enabled':shape})
    node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset'])
    for p in list(node.findall('param')):
     if p.get('name')=='ShapeDynamics/enabled':node.remove(p)
    path=Path(tmp)/'x.kpp';path.write_bytes(png_preset(node));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
    self.assertEqual(c.skipped,[]);self.assertFalse(c.brushes[0]['descriptor']['spray']['dynamics']['randomSize'])
