import copy,json,tempfile,unittest
from pathlib import Path
from test_krita import kpp
from brush_contract import Catalog
from krita_import import convert_krita
from convert import portable_bundle
class PixelAdditiveSubtractive239(unittest.TestCase):
 def test_public_and_portable_root(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);p=root/'x.kpp';p.write_bytes(kpp(mode='additive_subtractive'));c=Catalog(root/'out');convert_krita(p,c)
   self.assertEqual(c.skipped,[]);row=c.brushes[0];self.assertEqual(row['descriptor']['version'],239);self.assertEqual(row['descriptor']['behavior']['rendering']['blendMode'],'additiveSubtractive')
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
if __name__=='__main__':unittest.main()
