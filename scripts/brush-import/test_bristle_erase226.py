"""Fixed-hair Bristle eraser retains request coverage and rejects ink."""
import copy, tempfile, unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset
from test_krita import kpp
from convert import validate_portable_profile

class BristleErase226(unittest.TestCase):
 def test_import_and_portable_scope(self):
  with tempfile.TemporaryDirectory() as tmp:
   extra='<param name="CompositeOp">erase</param><param name="HairyBristle/antialias">true</param><param name="HairyBristle/useCompositing">true</param>'
   d=preset(kpp(engine='hairybrush',resources=extra),'erase.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],226);self.assertIs(d['behavior']['erase'],True);self.assertNotIn('initialization',d['bristle'])
   validate_portable_profile(d)
   for patch in (lambda x:x.update(texture={}),lambda x:x['behavior'].update(dual={}),lambda x:x['behavior'].update(erase=False),lambda x:x['bristle'].update(compositing=False)):
    bad=copy.deepcopy(d);patch(bad)
    with self.assertRaises(ValueError):validate_portable_profile(bad)
 def test_ink_and_mask_remain_closed(self):
  with tempfile.TemporaryDirectory() as tmp:
   for i,extra in enumerate(('<param name="HairyInk/enabled">true</param>','<param name="MaskingBrush/Enabled">true</param>')):
    with self.assertRaisesRegex(ValueError,'Bristle Erase226'):
     preset(kpp(engine='hairybrush',resources='<param name="CompositeOp">erase</param>'+extra),'erase.kpp',Catalog(Path(tmp)/str(i)),{})
