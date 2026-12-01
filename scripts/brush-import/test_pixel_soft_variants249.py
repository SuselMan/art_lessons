import copy,json,tempfile,unittest
from pathlib import Path
from test_krita import kpp
from brush_contract import Catalog
from krita_import import convert_krita
from convert import portable_bundle
class PixelSoftVariants249(unittest.TestCase):
 def test_public_and_portable_root(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);p=root/'x.kpp';p.write_bytes(kpp(mode='soft_light_ifs_illusions'));c=Catalog(root/'out');convert_krita(p,c)
   self.assertEqual(c.skipped,[]);row=c.brushes[0];self.assertEqual(row['descriptor']['version'],249);self.assertEqual(row['descriptor']['behavior']['rendering']['blendMode'],'softLightIFS')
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
  for native,mode in (('soft_light_ifs_illusions','softLightIFS'),('soft_light_pegtop_delphi','softLightPegtop'),('shade_ifs_illusions','shadeIFS'),('fog_darken_ifs_illusions','fogDarkenIFS'),('flat_light','flatLight'),('super_light','superLight'),('tint_ifs_illusions','tintIFS'),('fog_lighten_ifs_illusions','fogLightenIFS'),('luminosity_sai','luminositySAI')):
   with self.subTest(native=native),tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);p=root/'x.kpp';p.write_bytes(kpp(mode=native));c=Catalog(root/'out');convert_krita(p,c)
    self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertEqual(d['version'],249);self.assertEqual(d['behavior']['rendering']['blendMode'],mode)
 def test_extended_modes_rejected_in_modern_smudge_and_burnt_edges(self):
  from convert import validate_portable_mixer,validate_portable_profile
  from test_krita_color_smudge import ColorSmudgeImportTests
  smudge=ColorSmudgeImportTests().brush({'SmudgeRateUseNewEngine':'true'}).brushes[0]['descriptor']
  for mode in ('softLightIFS','softLightPegtop','shadeIFS','fogDarkenIFS','flatLight','superLight','tintIFS','fogLightenIFS','luminositySAI'):
   d=copy.deepcopy(smudge);d['mixer']['colorRateComposite']=mode
   with self.assertRaises(ValueError):validate_portable_mixer(d)
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);p=root/'x.kpp';p.write_bytes(kpp(mode='soft_light_ifs_illusions'));c=Catalog(root/'out');convert_krita(p,c);base=c.brushes[0]['descriptor']
   for mode in ('softLightIFS','softLightPegtop','shadeIFS','fogDarkenIFS','flatLight','superLight','tintIFS','fogLightenIFS','luminositySAI'):
    with self.subTest(burnt=mode):
     d=copy.deepcopy(base);d['version']=27;d['behavior']['rendering']['blendMode']='normal';d['behavior']['rendering']['burntEdgesMode']=mode
     with self.assertRaisesRegex(ValueError,'Extended composite is rendering-only'):validate_portable_profile(d)
if __name__=='__main__':unittest.main()
