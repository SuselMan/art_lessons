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
    self.assertEqual(r['source'],'named.kpp');self.assertEqual(r['descriptor']['id'],finalize_identity(dict(r['descriptor']),raw,identity_revision='text-legacy-scale-v1')['id'])
    self.assertTrue(any(n['feature']=='nativeTextTip' and n['status']=='approximate' for n in r['compatibility']))
    c.brushes.append(r);payload={'library':c.write(),'assets':{a:base64.b64encode((c.output/v['file']).read_bytes()).decode() for a,v in c.assets.items()}}
    path=Path(t)/'portable.json';path.write_text(json.dumps(payload));out=Catalog(Path(t)/'round');portable_bundle(path,out);self.assertEqual(out.brushes,c.brushes)

 def test_bristle_pipe_uses_initial_glyph_for_hairs(self):
  font='DejaVu Sans,12,-1,5,50,0,0,0,0,0'
  with tempfile.TemporaryDirectory() as t:
   rows=[]
   for i,attrs in enumerate(('text="B"','text="BA" pipe="true"')):
    raw=kpp('<Brush type="kis_text_brush" '+attrs+' font="'+font+'"/>',engine='hairybrush')
    rows.append(preset(raw,'x.kpp',Catalog(Path(t)/str(i)),{}))
   self.assertEqual(rows[0]['descriptor']['bristle']['hairs'],rows[1]['descriptor']['bristle']['hairs'])
   self.assertNotIn('animation',rows[1]['descriptor']['tip'])
   self.assertTrue(any(n['feature']=='bristleTextPipe' and n['status']=='approximate' for n in rows[1]['compatibility']))

 def test_bristle_empty_pipe_fails_closed(self):
  with tempfile.TemporaryDirectory() as t:
   raw=kpp('<Brush type="kis_text_brush" text="" pipe="true" font="DejaVu Sans,12,-1,5,50,0,0,0,0,0"/>',engine='hairybrush')
   with self.assertRaisesRegex(ValueError,'Empty text pipe'):preset(raw,'x.kpp',Catalog(Path(t)),{})

 def test_unequal_glyph_pipe_survives_portable_roundtrip(self):
  for engine in ('hatchingbrush','duplicate','tangentnormal'):
   with self.subTest(engine=engine),tempfile.TemporaryDirectory() as t:
    raw=kpp('<Brush type="kis_text_brush" text="WiW" pipe="true" font="DejaVu Sans,12,-1,5,50,0,0,0,0,0"/>',engine=engine)
    c=Catalog(Path(t));row=preset(raw,'x.kpp',c,{});a=row['descriptor']['tip']['animation']
    self.assertEqual(a['mode'],'incremental')
    self.assertEqual(a['frames'][0],a['frames'][2])
    self.assertNotEqual(a['geometry']['frames'][0]['sourceWidth'],a['geometry']['frames'][1]['sourceWidth'])
    c.brushes.append(row);payload={'library':c.write(),'assets':{a:base64.b64encode((c.output/v['file']).read_bytes()).decode() for a,v in c.assets.items()}}
    path=Path(t)/'portable.json';path.write_text(json.dumps(payload));out=Catalog(Path(t)/'out');portable_bundle(path,out);self.assertEqual(out.brushes,c.brushes)

 def test_hatching_text_pipe_rejects_over_budget_bank(self):
  font='DejaVu Sans,100,-1,5,50,0,0,0,0,0'
  raw=kpp('<Brush type="kis_text_brush" text="'+('A'*256)+'" pipe="true" font="'+font+'"/>',engine='hatchingbrush')
  with tempfile.TemporaryDirectory() as t:
   c=Catalog(Path(t))
   with self.assertRaisesRegex(ValueError,'bounded alpha bank'):preset(raw,'x.kpp',c,{})
