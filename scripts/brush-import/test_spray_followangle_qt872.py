"""Public Spray 2.3 follow drawing angle flag uses Qt bool with bounded weight."""
import base64,io,tempfile,unittest,xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image
from brush_contract import Catalog
from krita_import import convert_krita
from native_mask190 import png_preset
from test_sketch_spray194 import native194

class SprayFollowDrawingAngleQt872(unittest.TestCase):
 def test_qt_true_and_false_flags(self):
  for value,expected in [('true',.25),('yes',.25),('no',.25),('YES',.25),(' false ',.25),('false',0),('0',0),('',0)]:
   for typed in (False,True):
    with self.subTest(value=value,typed=typed),tempfile.TemporaryDirectory() as tmp:
     raw=native194('spraybrush',params={'ShapeDynamicsVersion':'2.3','ShapeDynamics/enabled':'true','ShapeDynamics/followDrawingAngle':value,'ShapeDynamics/followDrawingAngleWeigth':'.25'})
     if typed:
      node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset'])
      for p in node.findall('param'):
       if p.get('name') in ('ShapeDynamics/followDrawingAngle','ShapeDynamics/followDrawingAngleWeigth'):
        p.set('type','bytearray');p.text=base64.b64encode((p.text or '').encode()).decode()
      raw=png_preset(node)
     path=Path(tmp)/'x.kpp';path.write_bytes(raw);c=Catalog(Path(tmp)/'out');convert_krita(path,c)
     self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['spray']['dynamics']['pathAngle'],expected)
 def test_noncanonical_enabled_requires_explicit_valid_weight(self):
  for weight in (None,'','bad','nan','1_0','1.1'):
   with self.subTest(weight=weight),tempfile.TemporaryDirectory() as tmp:
    params={'ShapeDynamicsVersion':'2.3','ShapeDynamics/enabled':'true','ShapeDynamics/followDrawingAngle':'yes'}
    if weight is not None:params['ShapeDynamics/followDrawingAngleWeigth']=weight
    path=Path(tmp)/'x.kpp';path.write_bytes(native194('spraybrush',params=params));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
    self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
