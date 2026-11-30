import copy,json,tempfile,unittest
from pathlib import Path
from test_krita import kpp
from brush_contract import Catalog
from krita_import import convert_krita
from convert import portable_bundle,validate_portable_profile

MODES=(('tint','hsyTint'),('luminize','hsyLuminize'),('inc_saturation','hsyIncreaseSaturation'),('dec_saturation','hsyDecreaseSaturation'),('inc_luminosity','hsyIncreaseLuminosity'),('dec_luminosity','hsyDecreaseLuminosity'))
class PixelHsy254(unittest.TestCase):
 def test_public_portable_and_boundaries(self):
  for native,mode in MODES:
   with self.subTest(native=native),tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);p=root/'x.kpp';p.write_bytes(kpp(mode=native));c=Catalog(root/'out');convert_krita(p,c)
    self.assertEqual(c.skipped,[]);row=c.brushes[0];d=row['descriptor'];self.assertEqual(d['version'],254);self.assertEqual(d['behavior']['rendering']['blendMode'],mode)
    env={'library':c.write(),'assets':{}};f=root/'out.json';f.write_text(json.dumps(env));out=Catalog(root/'copy');portable_bundle(f,out);self.assertEqual(out.brushes,[row])
    for key in ('erase','texture','version','burnt'):
     bad=copy.deepcopy(d)
     if key=='erase':bad['behavior']['erase']=True
     elif key=='texture':bad['texture']={}
     elif key=='version':bad['version']=27
     else:bad['version']=27;bad['behavior']['rendering']['blendMode']='normal';bad['behavior']['rendering']['burntEdgesMode']=mode
     if key=='burnt':
      with self.assertRaises(ValueError):validate_portable_profile(bad)
     else:
      altered=copy.deepcopy(env);altered['library']['brushes'][0]['descriptor']=bad;f.write_text(json.dumps(altered))
      with self.assertRaises(ValueError):portable_bundle(f,Catalog(root/('bad-'+key)))
if __name__=='__main__':unittest.main()
