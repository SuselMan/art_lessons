"""Public engine text tips retain a captured static resource."""
import base64,json,tempfile,unittest
from pathlib import Path
from convert import portable_bundle
from test_krita import kpp
from krita_import import preset
from brush_contract import Catalog,finalize_identity

class EngineTextTip872(unittest.TestCase):
 def test_static_text_tip_on_brush_based_engines(self):
  for engine in ('hatchingbrush','duplicate','tangentnormal','sketchbrush','hairybrush'):
   with self.subTest(engine=engine),tempfile.TemporaryDirectory() as t:
    raw=kpp('<Brush type="kis_text_brush" text="AB" font="DejaVu Sans,12,-1,5,50,0,0,0,0,0"/>',engine=engine)
    c=Catalog(Path(t));r=preset(raw,'named.kpp',c,{})
    self.assertEqual(r['source'],'named.kpp');self.assertEqual(r['descriptor']['id'],finalize_identity(dict(r['descriptor']),raw)['id'])
    self.assertTrue(any(n['feature']=='nativeTextTip' and n['status']=='approximate' for n in r['compatibility']))
    c.brushes.append(r);payload={'library':c.write(),'assets':{a:base64.b64encode((c.output/v['file']).read_bytes()).decode() for a,v in c.assets.items()}}
    path=Path(t)/'portable.json';path.write_text(json.dumps(payload));out=Catalog(Path(t)/'round');portable_bundle(path,out);self.assertEqual(out.brushes,c.brushes)
