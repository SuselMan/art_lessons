"""Curve eraser preserves native request coverage before destination-out."""
import copy, tempfile, unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset
from test_krita import kpp
from convert import validate_portable_profile

class CurveErase225(unittest.TestCase):
 def test_import_and_portable_scope(self):
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(engine='curvebrush',resources='<param name="CompositeOp">erase</param>'),'erase.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],225);self.assertIs(d['behavior']['erase'],True)
   validate_portable_profile(d)
   for patch in (lambda x:x.update(texture={}),lambda x:x['behavior'].update(dual={}),lambda x:x['behavior'].update(erase=False)):
    bad=copy.deepcopy(d);patch(bad)
    with self.assertRaises(ValueError):validate_portable_profile(bad)
 def test_mask_remains_closed(self):
  with tempfile.TemporaryDirectory() as tmp:
   with self.assertRaisesRegex(ValueError,'Curve Erase225'):
    preset(kpp(engine='curvebrush',resources='<param name="CompositeOp">erase</param><param name="MaskingBrush/Enabled">true</param>'),'erase.kpp',Catalog(Path(tmp)),{})
