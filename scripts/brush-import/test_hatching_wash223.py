"""Ordinary native Hatching Wash uses the versioned alpha-darken path."""
import copy, json, tempfile, unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset
from test_krita import kpp
from convert import portable_bundle, validate_portable_profile

class HatchingWash223(unittest.TestCase):
 def test_import_and_portable_validation(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);c=Catalog(root/'native');record=preset(kpp(engine='hatchingbrush',resources='<param name="PaintOpAction">2</param>'),'wash.kpp',c,{});c.brushes.append(record);d=record['descriptor']
   self.assertEqual(d['version'],223)
   self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken')
   validate_portable_profile(d)
   env={'library':c.write(),'assets':{}};path=root/'fixture.json';path.write_text(json.dumps(env));good=Catalog(root/'good');portable_bundle(path,good);self.assertEqual(good.brushes,c.brushes)
   for index,patch in enumerate((lambda x:x.update(texture={}),lambda x:x['hatching'].update(opaqueBackground=True),lambda x:x['behavior'].update(dual={}))):
    bad=copy.deepcopy(env);patch(bad['library']['brushes'][0]['descriptor']);path.write_text(json.dumps(bad));out=Catalog(root/f'bad{index}')
    with self.subTest(index=index),self.assertRaises(ValueError):portable_bundle(path,out)
    self.assertFalse(out.brushes);self.assertFalse(out.assets);self.assertEqual(list(out.output.iterdir()),[])
 def test_opaque_background_is_refused(self):
  with tempfile.TemporaryDirectory() as tmp:
   with self.assertRaisesRegex(ValueError,'Hatching Wash223'):
    preset(kpp(engine='hatchingbrush',resources='<param name="PaintOpAction">2</param><param name="Hatching/bool_opaquebackground">true</param>'),'wash.kpp',Catalog(Path(tmp)),{})
