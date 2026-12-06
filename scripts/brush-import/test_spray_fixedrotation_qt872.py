"""Public Spray 2.3 fixed rotation uses Qt string bool and integer angle."""
import base64,io,math,tempfile,unittest,xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image
from brush_contract import Catalog
from krita_import import convert_krita
from native_mask190 import png_preset
from test_sketch_spray194 import native194

class SprayFixedRotationQt872(unittest.TestCase):
 def test_fixed_rotation_qt_flags_and_angles(self):
  for flag,angle,expected in [('true','45',45),('yes','45',45),('no','65536',0),('YES','1.5',0),(' false ','1e2',0),('false','45',0)]:
   for typed in (False,True):
    with self.subTest(flag=flag,angle=angle,typed=typed),tempfile.TemporaryDirectory() as tmp:
     raw=native194('spraybrush',params={'ShapeDynamicsVersion':'2.3','ShapeDynamics/enabled':'true','ShapeDynamics/fixedRotation':flag,'ShapeDynamics/fixedAngle':angle})
     if typed:
      node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset'])
      for p in node.findall('param'):
       if p.get('name') in ('ShapeDynamics/fixedRotation','ShapeDynamics/fixedAngle'):
        p.set('type','bytearray');p.text=base64.b64encode((p.text or '').encode()).decode()
      raw=png_preset(node)
     path=Path(tmp)/'x.kpp';path.write_bytes(raw);c=Catalog(Path(tmp)/'out');convert_krita(path,c)
     self.assertEqual(c.skipped,[]);self.assertAlmostEqual(c.brushes[0]['descriptor']['spray']['dynamics']['fixedAngle'],math.radians(expected))
 def test_quint16_angle_preserves_complete_turns_for_interpolation(self):
  for angle in ('-90','-1','361','65535'):
   for typed in (False,True):
    with self.subTest(angle=angle,typed=typed),tempfile.TemporaryDirectory() as tmp:
     raw=native194('spraybrush',params={'ShapeDynamicsVersion':'2.3','ShapeDynamics/enabled':'true','ShapeDynamics/fixedRotation':'true','ShapeDynamics/fixedAngle':angle,'ShapeDynamics/randomRotation':'true','ShapeDynamics/randomRotationWeight':'.25'})
     if typed:
      node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset']);p=next(p for p in node.findall('param') if p.get('name')=='ShapeDynamics/fixedAngle')
      p.set('type','bytearray');p.text=base64.b64encode(angle.encode()).decode();raw=png_preset(node)
     path=Path(tmp)/'x.kpp';path.write_bytes(raw);c=Catalog(Path(tmp)/'out');convert_krita(path,c)
     self.assertEqual(c.skipped,[]);self.assertAlmostEqual(c.brushes[0]['descriptor']['spray']['dynamics']['fixedAngle'],math.radians(int(angle) & 0xffff))
 def test_quint16_large_angle_without_interpolation_reduces_complete_turns(self):
  for value,expected in [('-90',286),('-1',15),('361',1),('65535',15)]:
   with self.subTest(value=value),tempfile.TemporaryDirectory() as tmp:
    raw=native194('spraybrush',params={'ShapeDynamicsVersion':'2.3','ShapeDynamics/enabled':'true','ShapeDynamics/fixedRotation':'true','ShapeDynamics/fixedAngle':value})
    path=Path(tmp)/'x.kpp';path.write_bytes(raw);c=Catalog(Path(tmp)/'out');convert_krita(path,c)
    self.assertEqual(c.skipped,[]);row=c.brushes[0];self.assertAlmostEqual(row['descriptor']['spray']['dynamics']['fixedAngle'],math.radians(expected))
    # e280301ff folds the angle in krita_spray and no longer emits sprayFixedAngleTurns.
    self.assertEqual(row['descriptor']['version'],194)
