import base64,copy,json,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from convert import portable_bundle
from krita_import import convert_krita
from test_krita import kpp

class CloneReset213(unittest.TestCase):
 def test_public_bool_identity_and_portable_guards(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   for index,(value,kind,expected) in enumerate((('true','string',True),('no','string',True),('yes','bytearray',True),('false','string',False),('0','bytearray',False))):
    text=base64.b64encode(value.encode()).decode() if kind=='bytearray' else value
    raw=kpp(engine='duplicate',resources='<param name="Duplicateop/ResetSourcePoint" type="'+kind+'">'+text+'</param>');path=root/(str(index)+'.kpp');path.write_bytes(raw);c=Catalog(root/('out'+str(index)));convert_krita(path,c);self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertEqual(d['version'],213 if expected else 54);self.assertEqual(d['clone'].get('resetSourcePoint'),True if expected else None)
    if not expected:continue
    env={'library':c.write(),'assets':{k:base64.b64encode((c.output/v['file']).read_bytes()).decode()for k,v in c.assets.items()}};p=root/(str(index)+'.json');p.write_text(json.dumps(env));out=Catalog(root/('portable'+str(index)));portable_bundle(p,out);self.assertEqual(out.brushes,c.brushes)
    for label,change in [('false',lambda x:x['clone'].update(resetSourcePoint=False)),('old',lambda x:x.update(version=54)),('missing',lambda x:x.pop('clone'))]:
     bad=copy.deepcopy(env);change(bad['library']['brushes'][0]['descriptor']);p.write_text(json.dumps(bad))
     with self.subTest(value=value,label=label),self.assertRaises(ValueError):portable_bundle(p,Catalog(root/(str(index)+label)))
 def test_unsupported_true_combination_rejected(self):
  for extra in ('<param name="Duplicateop/MoveSourcePoint">false</param>','<param name="Duplicateop/Healing">true</param>','<param name="Duplicateop/CloneFromProjection">true</param>'):
   with tempfile.TemporaryDirectory() as tmp:
    raw=kpp(engine='duplicate',resources='<param name="Duplicateop/ResetSourcePoint">true</param>'+extra);p=Path(tmp)/'x.kpp';p.write_bytes(raw);c=Catalog(Path(tmp)/'out');convert_krita(p,c);self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
