import base64,copy,json,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from convert import validate_portable_profile,portable_bundle
from krita_import import preset
from test_krita import kpp

class MyPaintExternalErase255(unittest.TestCase):
 def test_kpp_flags_and_portable_identity(self):
  for extra,reset in (('<param name="EraserMode">true</param>',True),('<param name="CompositeOp">erase</param>',False),('<param name="EraserMode" type="bytearray">'+base64.b64encode(b'no').decode()+'</param>',True)):
   with self.subTest(extra=extra),tempfile.TemporaryDirectory() as tmp:
    is_composite=extra=='<param name="CompositeOp">erase</param>'
    source=kpp(engine='mypaintbrush',mode='erase' if is_composite else 'normal',resources='' if is_composite else extra)
    catalog=Catalog(Path(tmp)/'source');row=preset(source,'x.kpp',catalog,{});d=row['descriptor']
    self.assertEqual(d['version'],255);self.assertIs(d['mypaint']['kritaEraseResetBase'],reset);self.assertTrue(d['mypaint']['erase']);validate_portable_profile(d)
    catalog.brushes.append(row);bundle=Path(tmp)/'portable.json';bundle.write_text(json.dumps({'library':catalog.write(),'assets':{}}))
    target=Catalog(Path(tmp)/'copy');portable_bundle(bundle,target);self.assertEqual(target.brushes,[row])
    from brush_contract import finalize_identity
    old=copy.deepcopy(d);old['version']=244;del old['mypaint']['kritaEraseResetBase'];finalize_identity(old,source)
    self.assertNotEqual(old['id'],d['id'])
    bad=copy.deepcopy(d);bad['version']=55
    with self.assertRaisesRegex(ValueError,'erase255'):validate_portable_profile(bad)
    for key,value in (('kernel','bogus'),('settings','bogus'),('baseRadius',float('nan')),('extra',True)):
     forged=copy.deepcopy(row);forged['descriptor']['mypaint'][key]=value
     library=catalog.write();library['brushes']=[forged];bundle.write_text(json.dumps({'library':library,'assets':{}}))
     with self.subTest(key=key),self.assertRaises(ValueError):portable_bundle(bundle,Catalog(Path(tmp)/('bad-'+key)))
    forged=copy.deepcopy(row);forged['descriptor']['behavior']['rendering']['blendMode']='multiply'
    library=catalog.write();library['brushes']=[forged];bundle.write_text(json.dumps({'library':library,'assets':{}}))
    with self.assertRaises(ValueError):portable_bundle(bundle,Catalog(Path(tmp)/'bad-render'))
 def test_timed_erase_retains_historical_behavior_with_warning(self):
  extra='<param name="EraserMode">true</param><param name="PaintOpSettings/isAirbrushing">true</param><param name="PaintOpSettings/rate">20</param>'
  with tempfile.TemporaryDirectory() as tmp:
   row=preset(kpp(engine='mypaintbrush',resources=extra),'x.kpp',Catalog(Path(tmp)),{})
   self.assertEqual(row['descriptor']['version'],177)
   self.assertTrue(any(note['feature']=='mypaintExternalErase' for note in row['compatibility']))
