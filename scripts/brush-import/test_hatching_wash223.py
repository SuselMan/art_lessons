"""Ordinary native Hatching Wash uses the versioned alpha-darken path."""
import copy, tempfile, unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset
from test_krita import kpp
from convert import validate_portable_profile

class HatchingWash223(unittest.TestCase):
 def test_import_and_portable_validation(self):
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(engine='hatchingbrush',resources='<param name="PaintOpAction">2</param>'),'wash.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],223)
   self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken')
   validate_portable_profile(d)
   for patch in (lambda x:x.update(texture={}),lambda x:x['hatching'].update(opaqueBackground=True),lambda x:x['behavior'].update(dual={})):
    bad=copy.deepcopy(d);patch(bad)
    with self.assertRaises(ValueError):validate_portable_profile(bad)
 def test_opaque_background_is_refused(self):
  with tempfile.TemporaryDirectory() as tmp:
   with self.assertRaisesRegex(ValueError,'Hatching Wash223'):
    preset(kpp(engine='hatchingbrush',resources='<param name="PaintOpAction">2</param><param name="Hatching/bool_opaquebackground">true</param>'),'wash.kpp',Catalog(Path(tmp)),{})
