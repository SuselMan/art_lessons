import copy,json,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog,finalize_identity
from convert import portable_bundle,validate_portable_profile
from krita_import import preset
from test_mypaint_timer177 import MyPaintTimer177

class MyPaintTimedErase256(unittest.TestCase):
 def test_public_flags_and_portable_guards(self):
  f=MyPaintTimer177()
  for erase,extra,reset in ((True,'',False),(False,'<param name="EraserMode">true</param>',True)):
   with self.subTest(reset=reset),tempfile.TemporaryDirectory() as tmp:
    source=f.raw(erase=erase,extra=extra);root=Path(tmp);catalog=Catalog(root/'source');row=preset(source,'x.kpp',catalog,{});d=row['descriptor']
    self.assertEqual(d['version'],256);self.assertIs(d['mypaint']['kritaEraseResetBase'],reset);self.assertEqual(d['behavior']['timing']['rate'],20)
    old=copy.deepcopy(d);old['version']=177;del old['mypaint']['kritaEraseResetBase'];finalize_identity(old,source);self.assertNotEqual(d['id'],old['id']);validate_portable_profile(old)
    catalog.brushes.append(row);bundle=root/'brush.json';bundle.write_text(json.dumps({'library':catalog.write(),'assets':{}}));other=Catalog(root/'out');portable_bundle(bundle,other);self.assertEqual(other.brushes,[row])
    for change in ('kernel','setting','blend','child','flag'):
     bad=copy.deepcopy(d)
     if change=='kernel':bad['mypaint']['kernel']='bogus'
     if change=='setting':bad['mypaint']['settings']='bogus'
     if change=='blend':bad['behavior']['rendering']['blendMode']='multiply'
     if change=='flag':del bad['mypaint']['kritaEraseResetBase']
     with self.subTest(change=change),self.assertRaises(ValueError):validate_portable_profile(bad,parent={} if change=='child' else None)
