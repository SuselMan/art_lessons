"""Self-authored nativeKPP, notvendor/nativeGUIpixelproof."""
import copy,tempfile,json,base64,unittest,zipfile
from pathlib import Path
from test_krita import kpp
from krita_import import convert_krita
from brush_contract import Catalog
from convert import portable_bundle,validate_portable_profile
class Unsharp159(unittest.TestCase):
 def test_public_kpp_factory_fallback_and_root_precedence(self):
  nested='<param name="Filter/configuration"><![CDATA[<params><param name="halfSize">9</param><param name="amount">2</param><param name="threshold">3</param><param name="lightnessOnly">false</param></params>]]></param>'
  explicit='<filterconfig><param name="halfSize">4</param><param name="amount">1.5</param><param name="threshold">2</param><param name="lightnessOnly">false</param></filterconfig>'
  with tempfile.TemporaryDirectory()as tmp:
   root=Path(tmp)
   for mode in ('copy','multiply'):
    for smudge in (False,True):
     for label,config,expected in [('nested',nested,(1,.5,0,True)),('root',nested+explicit,(4,1.5,2,False)),('maximum',explicit.replace('>4<','>99.99<'),(99.99,1.5,2,False))]:
      for bundle in (False,True):
       with self.subTest(mode=mode,smudge=smudge,label=label,bundle=bundle):
        raw=kpp(engine='filter',mode=mode,resources='<param name="Filter/id">unsharp</param><param name="Filter/smudgeMode">'+str(smudge).lower()+'</param>'+config)
        stem='%s-%s-%s-%s'%(mode,smudge,label,bundle);path=root/(stem+('.bundle'if bundle else'.kpp'))
        if bundle:
         with zipfile.ZipFile(path,'w')as z:z.writestr('paintoppresets/own.kpp',raw)
        else:path.write_bytes(raw)
        cat=Catalog(root/('out-'+stem));convert_krita(path,cat);self.assertEqual(cat.skipped,[])
        f=cat.brushes[0]['descriptor']['filter'];self.assertEqual((f['radiusX'],f['amount'],f['threshold'],f['lightnessOnly']),expected)
 def record(self,root,light=True,smudge=True,amount=.5,threshold=0,radius=1):
  config='<filterconfig><param name="halfSize">'+str(radius)+'</param><param name="amount">'+str(amount)+'</param><param name="threshold">'+str(threshold)+'</param><param name="lightnessOnly">'+str(light).lower()+'</param></filterconfig>'
  file=root/'Own159.kpp';file.write_bytes(kpp(engine='filter',mode='copy',resources='<param name="Filter/id">unsharp</param><param name="Filter/smudgeMode">'+str(smudge).lower()+'</param>'+config));cat=Catalog(root/'native');convert_krita(file,cat);return cat
 def test_native_both_branches_portable_including_maximum_radius(self):
  for light in[False,True]:
   for radius in[0,16,99.99]:
    with tempfile.TemporaryDirectory()as t:
     root=Path(t);cat=self.record(root,light,radius=radius,amount=.001);self.assertEqual(cat.skipped,[]);d=cat.brushes[0]['descriptor'];self.assertEqual(d['version'],159);self.assertEqual(d['filter']['spatialPolicy'],'unsharp-lab-halo-v1');self.assertEqual(d['filter']['lightnessOnly'],light);env={'library':cat.write(),'assets':{k:base64.b64encode((cat.output/v['file']).read_bytes()).decode()for k,v in cat.assets.items()}};f=root/'own.grafetto-brushes.json';f.write_text(json.dumps(env));out=Catalog(root/'portable');portable_bundle(f,out);self.assertEqual(out.brushes,cat.brushes)
 def test_krita_ui_amount_range_and_portable_scope(self):
  for smudge in (False, True):
   for amount in (6, 99.99):
    with self.subTest(smudge=smudge, amount=amount), tempfile.TemporaryDirectory() as t:
     root=Path(t);cat=self.record(root,smudge=smudge,amount=amount);self.assertEqual(cat.skipped,[])
     self.assertEqual(cat.brushes[0]['descriptor']['filter']['amount'],amount)
     env={'library':cat.write(),'assets':{k:base64.b64encode((cat.output/v['file']).read_bytes()).decode()for k,v in cat.assets.items()}}
     f=root/'portable.grafetto-brushes.json';f.write_text(json.dumps(env));out=Catalog(root/'portable');portable_bundle(f,out);self.assertEqual(out.brushes,cat.brushes)
  with tempfile.TemporaryDirectory() as t:
   cat=self.record(Path(t),amount=100);self.assertEqual(cat.brushes,[]);self.assertTrue(cat.skipped)
 def test_current_native_mask_and_invalid_legacy_markers(self):
  with tempfile.TemporaryDirectory()as t:
   cat=self.record(Path(t),smudge=False)
   self.assertEqual(cat.skipped, [])
   descriptor=cat.brushes[0]['descriptor']
   self.assertEqual(descriptor['version'],192)
   self.assertEqual(descriptor['filter']['maskPolicy'],'native-dab-v1')
   self.assertFalse(descriptor['filter']['smudgeMode'])
   self.assertEqual(descriptor['filter']['spatialPolicy'],'unsharp-lab-halo-v1')
  with tempfile.TemporaryDirectory()as t:d=self.record(Path(t)).brushes[0]['descriptor']
  for case in['version','policy','threshold','aspect','erase','dual']:
   x=copy.deepcopy(d)
   if case=='version':x['version']=158
   elif case=='policy':x['filter']['spatialPolicy']='gaussian-halo-v1'
   elif case=='threshold':x['filter']['threshold']=.1
   elif case=='aspect':x['filter']['radiusY']=2
   else:x['behavior'][case]=True if case=='erase'else{}
   with self.subTest(case=case),self.assertRaises(ValueError):validate_portable_profile(x)
