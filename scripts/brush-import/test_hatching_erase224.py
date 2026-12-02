"""Native Hatching erase compositing uses the ordinary eraser path."""
import base64, copy, json, tempfile, unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset
from test_krita import kpp
from convert import portable_bundle

class HatchingErase224(unittest.TestCase):
 def test_eraser_mode_uses_existing_erase_path_and_overrides_composite(self):
  for composite,kind,text in [('normal','string','true'),('multiply','internal','true'),('unknown','bytearray','dHJ1ZQ==')]:
   with self.subTest(composite=composite,kind=kind),tempfile.TemporaryDirectory() as tmp:
    flag=f'<param name="EraserMode" type="{kind}">{text}</param>'
    actual=preset(kpp(engine='hatchingbrush',mode=composite,resources=flag),'actual.kpp',Catalog(Path(tmp)/'a'),{})
    reference=preset(kpp(engine='hatchingbrush',mode='erase'),'reference.kpp',Catalog(Path(tmp)/'b'),{})
    a=actual['descriptor'].copy();b=reference['descriptor'].copy();a.pop('id');b.pop('id');self.assertEqual(a,b)
    self.assertTrue(a['behavior']['erase']);self.assertEqual(a['version'],224)
 def test_eraser_mode_rejects_unimplemented_scopes(self):
  # 86308ed92: EraserMode with Wash is now admitted (see test_background_and_wash_remain_closed).
  for extra in ('<param name="MaskingBrush/Enabled">yes</param>','<param name="PaintOpSettings/isAirbrushing">true</param>'):
   with self.subTest(extra=extra),tempfile.TemporaryDirectory() as tmp:
    with self.assertRaises(ValueError):preset(kpp(engine='hatchingbrush',resources='<param name="EraserMode">true</param>'+extra),'erase.kpp',Catalog(Path(tmp)),{})
  with tempfile.TemporaryDirectory() as tmp:
   with self.assertRaisesRegex(ValueError,'EraserMode encoding'):
    preset(kpp(engine='hatchingbrush',resources='<param name="EraserMode">yes</param>'),'erase.kpp',Catalog(Path(tmp)),{})
 def test_import_and_portable_scope(self):
  with tempfile.TemporaryDirectory() as tmp:
   catalog=Catalog(Path(tmp)/'native');record=preset(kpp(engine='hatchingbrush',mode='erase'),'erase.kpp',catalog,{});d=record['descriptor']
   self.assertEqual(d['version'],224)
   self.assertIs(d['behavior']['erase'],True)
   catalog.brushes.append(record);library=catalog.write();assets={a['id']:base64.b64encode((catalog.output/a['file']).read_bytes()).decode() for a in library['assets']};envelope={'library':library,'assets':assets}
   path=Path(tmp)/'portable.json';path.write_text(json.dumps(envelope));out=Catalog(Path(tmp)/'valid');portable_bundle(path,out);self.assertEqual(out.brushes,catalog.brushes)
   for i,patch in enumerate((lambda x:x.update(texture={}),lambda x:x['hatching'].update(opaqueBackground=True),lambda x:x['behavior'].update(dual={}),lambda x:x['behavior'].update(erase=False))):
    bad=copy.deepcopy(d);patch(bad)
    env=copy.deepcopy(envelope);env['library']['brushes'][0]['descriptor']=bad;path.write_text(json.dumps(env));out=Catalog(Path(tmp)/('bad'+str(i)))
    with self.assertRaises(ValueError):portable_bundle(path,out)
    self.assertEqual(list(out.output.iterdir()),[])
 def test_background_and_wash_remain_closed(self):
  with tempfile.TemporaryDirectory() as tmp:
   with self.assertRaisesRegex(ValueError,'Hatching Erase224'):
    preset(kpp(engine='hatchingbrush',mode='erase',resources='<param name="Hatching/bool_opaquebackground">true</param>'),'erase.kpp',Catalog(Path(tmp)/'bg'),{})
   # 86308ed92/b10ba413c: erase through Wash is carried as Hatching Wash263.
   for i,(mode,extra) in enumerate((('erase',''),('normal','<param name="EraserMode">true</param>'))):
    d=preset(kpp(engine='hatchingbrush',mode=mode,resources='<param name="PaintOpAction">2</param>'+extra),'erase.kpp',Catalog(Path(tmp)/str(i)),{})['descriptor']
    self.assertEqual((d['version'],d['behavior']['erase'],d['behavior']['rendering']['accumulation']),(263,True,'alphaDarken'))
