"""Native Hatching erase compositing uses the ordinary eraser path."""
import copy, tempfile, unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset
from test_krita import kpp
from convert import validate_portable_profile

class HatchingErase224(unittest.TestCase):
 def test_import_and_portable_scope(self):
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(engine='hatchingbrush',resources='<param name="CompositeOp">erase</param>'),'erase.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],224)
   self.assertIs(d['behavior']['erase'],True)
   validate_portable_profile(d)
   for patch in (lambda x:x.update(texture={}),lambda x:x['hatching'].update(opaqueBackground=True),lambda x:x['behavior'].update(dual={}),lambda x:x['behavior'].update(erase=False)):
    bad=copy.deepcopy(d);patch(bad)
    with self.assertRaises(ValueError):validate_portable_profile(bad)
 def test_background_and_wash_remain_closed(self):
  with tempfile.TemporaryDirectory() as tmp:
   for i,extra in enumerate(('<param name="Hatching/bool_opaquebackground">true</param>','<param name="PaintOpAction">2</param>')):
    with self.assertRaisesRegex(ValueError,'Hatching Erase224'):
     preset(kpp(engine='hatchingbrush',resources='<param name="CompositeOp">erase</param>'+extra),'erase.kpp',Catalog(Path(tmp)/str(i)),{})
