import copy,json,tempfile,unittest
from pathlib import Path
from test_krita import kpp
from brush_contract import Catalog
from krita_import import convert_krita
from convert import portable_bundle
class PixelHsi252(unittest.TestCase):
 def test_public_and_portable_root(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);p=root/'x.kpp';p.write_bytes(kpp(mode='color_hsi'));c=Catalog(root/'out');convert_krita(p,c)
   self.assertEqual(c.skipped,[]);row=c.brushes[0];self.assertEqual(row['descriptor']['version'],252);self.assertEqual(row['descriptor']['behavior']['rendering']['blendMode'],'hsiColor')
   env={'library':c.write(),'assets':{}};f=root/'out.json';f.write_text(json.dumps(env));out=Catalog(root/'copy');portable_bundle(f,out);self.assertEqual(out.brushes,[row])
   for change in ('version','erase','texture','behavior_null','behavior_list','render_null','legacy_behavior_null','legacy_render_null'):
    bad=copy.deepcopy(env);d=bad['library']['brushes'][0]['descriptor']
    if change=='version':d['version']=27
    elif change=='erase':d['behavior']['erase']=True
    elif change=='texture':d['texture']={}
    elif change=='behavior_null':d['behavior']=None
    elif change=='behavior_list':d['behavior']=[]
    elif change=='render_null':d['behavior']['rendering']=None
    elif change=='legacy_behavior_null':d['version']=27;d['behavior']=None
    else:d['version']=27;d['behavior']['rendering']=None
    f.write_text(json.dumps(bad))
    with self.assertRaises(ValueError):portable_bundle(f,Catalog(root/('bad-'+change)))
 def test_all_public_modes(self):
  for native,mode in (('color_hsi','hsiColor'),('hue_hsi','hsiHue'),('saturation_hsi','hsiSaturation'),('inc_saturation_hsi','hsiIncreaseSaturation'),('dec_saturation_hsi','hsiDecreaseSaturation'),('intensity','hsiIntensity'),('inc_intensity','hsiIncreaseIntensity'),('dec_intensity','hsiDecreaseIntensity')):
   with self.subTest(native=native),tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);p=root/'x.kpp';p.write_bytes(kpp(mode=native));c=Catalog(root/'out');convert_krita(p,c)
    self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertEqual(d['version'],252);self.assertEqual(d['behavior']['rendering']['blendMode'],mode)
 def test_extended_modes_rejected_in_modern_smudge_and_burnt_edges(self):
  from convert import validate_portable_mixer,validate_portable_profile
  from test_krita_color_smudge import ColorSmudgeImportTests
  smudge=ColorSmudgeImportTests().brush({'SmudgeRateUseNewEngine':'true'}).brushes[0]['descriptor']
  for mode in ('hsiColor','hsiHue','hsiSaturation','hsiIncreaseSaturation','hsiDecreaseSaturation','hsiIntensity','hsiIncreaseIntensity','hsiDecreaseIntensity'):
   d=copy.deepcopy(smudge);d['mixer']['colorRateComposite']=mode
   with self.assertRaises(ValueError):validate_portable_mixer(d)
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);p=root/'x.kpp';p.write_bytes(kpp(mode='color_hsi'));c=Catalog(root/'out');convert_krita(p,c);base=c.brushes[0]['descriptor']
   for mode in ('hsiColor','hsiHue','hsiSaturation','hsiIncreaseSaturation','hsiDecreaseSaturation','hsiIntensity','hsiIncreaseIntensity','hsiDecreaseIntensity'):
    with self.subTest(burnt=mode):
     d=copy.deepcopy(base);d['version']=27;d['behavior']['rendering']['blendMode']='normal';d['behavior']['rendering']['burntEdgesMode']=mode
     with self.assertRaisesRegex(ValueError,'Extended composite is rendering-only'):validate_portable_profile(d)
if __name__=='__main__':unittest.main()
