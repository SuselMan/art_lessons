"""Narrow Pixel auto-mask ratios retain Krita's authored shape."""
import base64,json,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from convert import portable_bundle
from krita_import import convert_krita
from test_krita import kpp

class PixelThin233(unittest.TestCase):
 def test_ratios_survive_public_import_and_portable(self):
  for ratio in (.01,.03,.06):
   with self.subTest(ratio=ratio),tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);definition=f'<Brush type="auto_brush" spacing="0.2"><MaskGenerator type="circle" diameter="20" ratio="{ratio}" hfade="1" vfade="1"/></Brush>'
    path=root/'shape.kpp';path.write_bytes(kpp(definition));c=Catalog(root/'out');convert_krita(path,c)
    self.assertEqual(c.skipped,[]);self.assertEqual(len(c.brushes),1)
    d=c.brushes[0]['descriptor'];self.assertEqual(d['version'],277);self.assertAlmostEqual(d['tip']['aspect'],1/ratio);self.assertEqual(d['tip']['generatorRatio'],ratio)
    env={'library':c.write(),'assets':{k:base64.b64encode((c.output/v['file']).read_bytes()).decode() for k,v in c.assets.items()}}
    saved=root/'roundtrip.json';saved.write_text(json.dumps(env));out=Catalog(root/'portable');portable_bundle(saved,out);self.assertEqual(out.brushes,c.brushes)
 def test_other_families_and_extreme_ratios_fail_closed(self):
  for engine,ratio in (('colorsmudge','.03'),('paintbrush','.001')):
   with self.subTest(engine=engine,ratio=ratio),tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);definition=f'<Brush type="auto_brush"><MaskGenerator type="circle" diameter="20" ratio="{ratio}" hfade="1" vfade="1"/></Brush>'
    path=root/'shape.kpp';path.write_bytes(kpp(definition,engine=engine));c=Catalog(root/'out');convert_krita(path,c)
    self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
