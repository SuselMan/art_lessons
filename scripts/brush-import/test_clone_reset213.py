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
    self.assertEqual(d['clone']['localSourcePolicy'],'canonical-begin-v1')
    env={'library':c.write(),'assets':{k:base64.b64encode((c.output/v['file']).read_bytes()).decode()for k,v in c.assets.items()}};p=root/(str(index)+'.json');p.write_text(json.dumps(env));out=Catalog(root/('portable'+str(index)));portable_bundle(p,out);self.assertEqual(out.brushes,c.brushes)
    for label,change in [('false',lambda x:x['clone'].update(resetSourcePoint=False)),('old',lambda x:x.update(version=54)),('missing',lambda x:x.pop('clone'))]:
     bad=copy.deepcopy(env);change(bad['library']['brushes'][0]['descriptor']);p.write_text(json.dumps(bad))
     with self.subTest(value=value,label=label),self.assertRaises(ValueError):portable_bundle(p,Catalog(root/(str(index)+label)))
 def test_unsupported_true_combination_rejected(self):
  # 37904d0a0: reset combined with Healing/projection keeps that family and records the reset in cloneSourceOrigin.
  # 42aec792b: like native sourceNode(), non-projection Healing records the picked source layer.
  for extra,version in (('<param name="Duplicateop/Healing">true</param>',152),('<param name="Duplicateop/CloneFromProjection">true</param>',149)):
   with self.subTest(version=version),tempfile.TemporaryDirectory() as tmp:
    raw=kpp(engine='duplicate',resources='<param name="Duplicateop/ResetSourcePoint">true</param>'+extra);p=Path(tmp)/'x.kpp';p.write_bytes(raw);c=Catalog(Path(tmp)/'out');convert_krita(p,c);self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor']
    self.assertEqual(d['version'],version);self.assertNotIn('resetSourcePoint',d['clone']);self.assertEqual(d['cloneSourceOrigin'],{'offsetX':0,'offsetY':0,'reset':True,**({} if version==149 else {'sourceLayerPolicy':'picked-layer-v1'})})
    env={'library':c.write(),'assets':{k:base64.b64encode((c.output/v['file']).read_bytes()).decode()for k,v in c.assets.items()}};bundle=Path(tmp)/'x.json'
    bundle.write_text(json.dumps(env));out=Catalog(Path(tmp)/'portable');portable_bundle(bundle,out);self.assertEqual(out.brushes,c.brushes)
    # The recorded reset is only valid on a moving source.
    bad=copy.deepcopy(env);bad['library']['brushes'][0]['descriptor']['clone']['moveSourcePoint']=False;bundle.write_text(json.dumps(bad))
    with self.assertRaises(ValueError):portable_bundle(bundle,Catalog(Path(tmp)/'bad'))

 def test_fixed_source_ignores_reset_as_native_uses_the_hotspot(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);path=root/'fixed.kpp'
   path.write_bytes(kpp(engine='duplicate',resources='<param name="Duplicateop/ResetSourcePoint">true</param><param name="Duplicateop/MoveSourcePoint">false</param>'))
   catalog=Catalog(root/'out');convert_krita(path,catalog)
   self.assertEqual(catalog.skipped,[])
   self.assertEqual(catalog.brushes[0]['descriptor']['clone'],{'version':1,'moveSourcePoint':False})
