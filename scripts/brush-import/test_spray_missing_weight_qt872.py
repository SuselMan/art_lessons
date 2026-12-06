"""Missing Spray 2.3 rotation weights use Krita getDouble zero."""
import tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_sketch_spray194 import native194

class SprayMissingWeightQt872(unittest.TestCase):
 def test_active_canonical_switch_missing_weight_is_zero(self):
  for flag,key in (('randomRotation','randomAngle'),('followCursor','radialAngle'),('followDrawingAngle','pathAngle')):
   with self.subTest(flag=flag),tempfile.TemporaryDirectory() as tmp:
    params={'ShapeDynamicsVersion':'2.3','ShapeDynamics/enabled':'true','ShapeDynamics/'+flag:'true'}
    path=Path(tmp)/'x.kpp';path.write_bytes(native194('spraybrush',params=params));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
    self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['spray']['dynamics'][key],0)
 def test_new_qt_true_missing_weight_is_zero(self):
  for flag in ('randomRotation','followCursor','followDrawingAngle'):
   with self.subTest(flag=flag),tempfile.TemporaryDirectory() as tmp:
    params={'ShapeDynamicsVersion':'2.3','ShapeDynamics/enabled':'true','ShapeDynamics/'+flag:'yes'}
    path=Path(tmp)/'x.kpp';path.write_bytes(native194('spraybrush',params=params));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
    self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['spray']['dynamics'][{'randomRotation':'randomAngle','followCursor':'radialAngle','followDrawingAngle':'pathAngle'}[flag]],0)
