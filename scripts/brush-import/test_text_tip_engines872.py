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
   for i,attrs in enumerate(('text="A"','text="AB" pipe="true"')):
    raw=kpp('<Brush type="kis_text_brush" '+attrs+' font="'+font+'"/>',engine='hairybrush')
    rows.append(preset(raw,'x.kpp',Catalog(Path(t)/str(i)),{}))
   self.assertEqual(rows[0]['descriptor']['bristle']['hairs'],rows[1]['descriptor']['bristle']['hairs'])
   self.assertNotIn('animation',rows[1]['descriptor']['tip'])
   self.assertTrue(any(n['feature']=='bristleTextPipe' and n['status']=='approximate' for n in rows[1]['compatibility']))

 def test_bristle_pipe_nonminimal_first_is_not_guessed(self):
  with tempfile.TemporaryDirectory() as t:
   raw=kpp('<Brush type="kis_text_brush" text="BA" pipe="true" font="DejaVu Sans,12,-1,5,50,0,0,0,0,0"/>',engine='hairybrush')
   with self.assertRaisesRegex(ValueError,'clone ordering'):preset(raw,'x.kpp',Catalog(Path(t)),{})

 def test_bristle_empty_pipe_fails_closed(self):
  with tempfile.TemporaryDirectory() as t:
   raw=kpp('<Brush type="kis_text_brush" text="" pipe="true" font="DejaVu Sans,12,-1,5,50,0,0,0,0,0"/>',engine='hairybrush')
   with self.assertRaisesRegex(ValueError,'Empty text pipe'):preset(raw,'x.kpp',Catalog(Path(t)),{})

 def test_hatching_text_pipe_keeps_equal_glyph_sequence_and_rejects_unequal(self):
  font='DejaVu Sans,12,-1,5,50,0,0,0,0,0'
  with tempfile.TemporaryDirectory() as t:
   rows=[]
   for text in ('ABA','Wi'):
    raw=kpp('<Brush type="kis_text_brush" text="'+text+'" pipe="true" font="'+font+'"/>',engine='hatchingbrush')
    c=Catalog(Path(t)/text)
    if text=='Wi':
     with self.assertRaisesRegex(ValueError,'equal glyph geometry'):preset(raw,'x.kpp',c,{})
     continue
    row=preset(raw,'x.kpp',c,{});animation=row['descriptor']['tip']['animation'];self.assertEqual(animation['mode'],'incremental')
    self.assertEqual(animation['frames'][0],animation['frames'][2]);self.assertNotEqual(animation['frames'][0],animation['frames'][1]);self.assertNotIn('geometry',animation)
    self.assertTrue(any(n['feature']=='hatchingTextPipe' and n['status']=='approximate' for n in row['compatibility']))
    c.brushes.append(row);payload={'library':c.write(),'assets':{a:base64.b64encode((c.output/v['file']).read_bytes()).decode() for a,v in c.assets.items()}}
    path=Path(t)/'portable.json';path.write_text(json.dumps(payload));out=Catalog(Path(t)/'round-hatch');portable_bundle(path,out);self.assertEqual(out.brushes,c.brushes)

 def test_hatching_text_pipe_rejects_over_budget_bank(self):
  font='DejaVu Sans,100,-1,5,50,0,0,0,0,0'
  raw=kpp('<Brush type="kis_text_brush" text="'+('A'*256)+'" pipe="true" font="'+font+'"/>',engine='hatchingbrush')
  with tempfile.TemporaryDirectory() as t:
   c=Catalog(Path(t))
   with self.assertRaisesRegex(ValueError,'bounded alpha bank'):preset(raw,'x.kpp',c,{})

 def test_clone_text_pipe_keeps_equal_glyph_sequence(self):
  font='DejaVu Sans,12,-1,5,50,0,0,0,0,0'
  with tempfile.TemporaryDirectory() as t:
   raw=kpp('<Brush type="kis_text_brush" text="ABA" pipe="true" font="'+font+'"/>',engine='duplicate')
   c=Catalog(Path(t)/'in');row=preset(raw,'x.kpp',c,{});d=row['descriptor'];a=d['tip']['animation']
   self.assertEqual(a['mode'],'incremental');self.assertEqual(a['frames'][0],a['frames'][2]);self.assertNotEqual(a['frames'][0],a['frames'][1]);self.assertNotIn('geometry',a)
   self.assertTrue(any(n['feature']=='cloneTextPipe' and n['status']=='approximate' for n in row['compatibility']))
   c.brushes.append(row);payload={'library':c.write(),'assets':{a:base64.b64encode((c.output/v['file']).read_bytes()).decode() for a,v in c.assets.items()}}
   path=Path(t)/'portable.json';path.write_text(json.dumps(payload));out=Catalog(Path(t)/'out');portable_bundle(path,out);self.assertEqual(out.brushes,c.brushes)
   raw=kpp('<Brush type="kis_text_brush" text="Wi" pipe="true" font="'+font+'"/>',engine='duplicate')
   with self.assertRaisesRegex(ValueError,'equal glyph geometry'):preset(raw,'x.kpp',Catalog(Path(t)/'bad'),{})

 def test_tangent_text_pipe_keeps_equal_glyph_sequence(self):
  font='DejaVu Sans,12,-1,5,50,0,0,0,0,0'
  with tempfile.TemporaryDirectory() as t:
   raw=kpp('<Brush type="kis_text_brush" text="ABA" pipe="true" font="'+font+'"/>',engine='tangentnormal')
   c=Catalog(Path(t)/'in');row=preset(raw,'x.kpp',c,{});a=row['descriptor']['tip']['animation']
   self.assertEqual(a['mode'],'incremental');self.assertEqual(a['frames'][0],a['frames'][2]);self.assertNotEqual(a['frames'][0],a['frames'][1]);self.assertNotIn('geometry',a)
   self.assertTrue(any(n['feature']=='tangentTextPipe' and n['status']=='approximate' for n in row['compatibility']))
   c.brushes.append(row);payload={'library':c.write(),'assets':{a:base64.b64encode((c.output/v['file']).read_bytes()).decode() for a,v in c.assets.items()}}
   path=Path(t)/'portable.json';path.write_text(json.dumps(payload));out=Catalog(Path(t)/'out');portable_bundle(path,out);self.assertEqual(out.brushes,c.brushes)
   raw=kpp('<Brush type="kis_text_brush" text="Wi" pipe="true" font="'+font+'"/>',engine='tangentnormal')
   with self.assertRaisesRegex(ValueError,'equal glyph geometry'):preset(raw,'x.kpp',Catalog(Path(t)/'bad'),{})
