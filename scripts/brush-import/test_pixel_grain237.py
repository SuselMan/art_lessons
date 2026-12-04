import copy,json,tempfile,unittest
from pathlib import Path
from test_krita import kpp
from brush_contract import Catalog
from krita_import import convert_krita
from convert import portable_bundle
class PixelGrain237(unittest.TestCase):
 def test_public_portable_and_scope(self):
  for native,expected in (('grain_merge','grainMerge'),('grain_extract','grainExtract')):
   with self.subTest(native=native),tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);p=root/'x.kpp';p.write_bytes(kpp(mode=native));c=Catalog(root/'out');convert_krita(p,c)
    self.assertEqual(c.skipped,[]);row=c.brushes[0];self.assertEqual(row['descriptor']['version'],237);self.assertEqual(row['descriptor']['behavior']['rendering']['blendMode'],expected)
    env={'library':c.write(),'assets':{}};f=root/'out.json';f.write_text(json.dumps(env));out=Catalog(root/'copy');portable_bundle(f,out);self.assertEqual(out.brushes,[row])
    for change in ('version','erase','texture','behavior_null','render_null'):
     bad=copy.deepcopy(env);d=bad['library']['brushes'][0]['descriptor']
     if change=='version':d['version']=27
     elif change=='erase':d['behavior']['erase']=True
     elif change=='texture':d['texture']={}
     elif change=='behavior_null':d['behavior']=None
     else:d['behavior']['rendering']=None
     f.write_text(json.dumps(bad))
     with self.assertRaises(ValueError):portable_bundle(f,Catalog(root/('bad-'+change)))
if __name__=='__main__':unittest.main()
