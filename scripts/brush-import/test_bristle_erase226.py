"""Fixed-hair Bristle eraser retains request coverage and rejects ink."""
import base64, copy, json, tempfile, unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset
from test_krita import kpp
from convert import portable_bundle

class BristleErase226(unittest.TestCase):
 def test_eraser_mode_takes_precedence_and_retains_existing_scope(self):
  for composite,kind,text in [('normal','string','true'),('multiply','internal','true'),('unknown','bytearray','dHJ1ZQ==')]:
   with self.subTest(composite=composite,kind=kind),tempfile.TemporaryDirectory() as tmp:
    common='<param name="HairyBristle/antialias">true</param><param name="HairyBristle/useCompositing">true</param>'
    flag=f'<param name="EraserMode" type="{kind}">{text}</param>'
    actual=preset(kpp(engine='hairybrush',mode=composite,resources=common+flag),'actual.kpp',Catalog(Path(tmp)/'a'),{})
    expected=preset(kpp(engine='hairybrush',mode='erase',resources=common),'ref.kpp',Catalog(Path(tmp)/'b'),{})
    a=actual['descriptor'].copy();b=expected['descriptor'].copy();a.pop('id');b.pop('id');self.assertEqual(a,b)
    self.assertEqual(a['version'],226);self.assertTrue(a['behavior']['erase'])
 def test_eraser_mode_fails_closed_for_ink_mask_timer_and_unknown_boolean(self):
  for extra in ('<param name="HairyInk/enabled">yes</param>','<param name="MaskingBrush/Enabled">yes</param>','<param name="PaintOpSettings/isAirbrushing">true</param>'):
   with self.subTest(extra=extra),tempfile.TemporaryDirectory() as tmp:
    with self.assertRaises(ValueError):preset(kpp(engine='hairybrush',resources='<param name="EraserMode">true</param>'+extra),'bad.kpp',Catalog(Path(tmp)),{})
  with tempfile.TemporaryDirectory() as tmp:
   with self.assertRaisesRegex(ValueError,'EraserMode encoding'):
    preset(kpp(engine='hairybrush',resources='<param name="EraserMode">yes</param>'),'bad.kpp',Catalog(Path(tmp)),{})
 def test_import_and_portable_scope(self):
  with tempfile.TemporaryDirectory() as tmp:
   extra='<param name="HairyBristle/antialias">true</param><param name="HairyBristle/useCompositing">true</param>'
   catalog=Catalog(Path(tmp)/'native');record=preset(kpp(engine='hairybrush',mode='erase',resources=extra),'erase.kpp',catalog,{});d=record['descriptor']
   self.assertEqual(d['version'],226);self.assertIs(d['behavior']['erase'],True);self.assertNotIn('initialization',d['bristle'])
   catalog.brushes.append(record);library=catalog.write();assets={a['id']:base64.b64encode((catalog.output/a['file']).read_bytes()).decode() for a in library['assets']};envelope={'library':library,'assets':assets}
   path=Path(tmp)/'portable.json';path.write_text(json.dumps(envelope));out=Catalog(Path(tmp)/'valid');portable_bundle(path,out);self.assertEqual(out.brushes,catalog.brushes)
   for i,patch in enumerate((lambda x:x.update(texture={}),lambda x:x['behavior'].update(dual={}),lambda x:x['behavior'].update(erase=False),lambda x:x['bristle'].update(compositing=None))):
    bad=copy.deepcopy(d);patch(bad)
    env=copy.deepcopy(envelope);env['library']['brushes'][0]['descriptor']=bad;path.write_text(json.dumps(env));out=Catalog(Path(tmp)/('bad'+str(i)))
    with self.assertRaises(ValueError):portable_bundle(path,out)
    self.assertEqual(list(out.output.iterdir()),[])
 def test_ink_and_mask_remain_closed(self):
  with tempfile.TemporaryDirectory() as tmp:
   for i,extra in enumerate(('<param name="HairyInk/enabled">true</param>','<param name="MaskingBrush/Enabled">true</param>')):
    with self.assertRaisesRegex(ValueError,'Bristle Erase226'):
     preset(kpp(engine='hairybrush',mode='erase',resources=extra),'erase.kpp',Catalog(Path(tmp)/str(i)),{})

 def test_non_aa_and_non_compositing_hairs_erase(self):
  for aa,comp in (('false','false'),('true','false'),('false','true')):
   with self.subTest(aa=aa,comp=comp),tempfile.TemporaryDirectory() as tmp:
    extra=f'<param name="HairyBristle/antialias">{aa}</param><param name="HairyBristle/useCompositing">{comp}</param>'
    d=preset(kpp(engine='hairybrush',resources=extra+'<param name="EraserMode">true</param>'),'erase.kpp',Catalog(Path(tmp)),{})['descriptor']
    self.assertEqual(d['version'],226);self.assertIs(d['behavior']['erase'],True)
    self.assertEqual((d['bristle']['antialias'],d['bristle']['compositing']),(aa=='true',comp=='true'))
