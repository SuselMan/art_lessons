import base64,json,tempfile,unittest
from pathlib import Path
from test_krita import kpp
from brush_contract import Catalog
from krita_import import convert_krita
from convert import portable_bundle
class PixelEquivalence872(unittest.TestCase):
 def test_public_alias_uses_difference_but_keeps_source_identity(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);rows=[]
   for mode in ('equivalence','diff'):
    p=root/(mode+'.kpp');p.write_bytes(kpp(mode=mode));c=Catalog(root/('out-'+mode));convert_krita(p,c);self.assertEqual(c.skipped,[]);rows.append(c.brushes[0])
    row=c.brushes[0];self.assertEqual(row['descriptor']['version'],27);self.assertEqual(row['descriptor']['behavior']['rendering']['blendMode'],'difference')
    f=root/(mode+'.json');f.write_text(json.dumps({'library':c.write(),'assets':{}}));out=Catalog(root/('copy-'+mode));portable_bundle(f,out);self.assertEqual(out.brushes,[row])
   self.assertNotEqual(rows[0]['descriptor']['id'],rows[1]['descriptor']['id'])
   self.assertTrue(any(n['feature']=='equivalence' for n in rows[0]['compatibility']))
 def test_qt_true_mask_is_rejected_for_plain_and_typed_kpp(self):
  for key in ('MaskingBrush/Enabled','EraserMode','Krita/erase','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'):
   for value in ('true','1','yes','no'):
    for typed in (False,True):
     with self.subTest(key=key,value=value,typed=typed),tempfile.TemporaryDirectory() as tmp:
      text=base64.b64encode(value.encode()).decode() if typed else value;attr=' type="bytearray"' if typed else ''
      p=Path(tmp)/'x.kpp';p.write_bytes(kpp(mode='equivalence',resources=('<param name="PaintOpAction">2</param>' if key=='MaskingBrush/Enabled' else '')+'<param name="'+key+'"'+attr+'>'+text+'</param>'));c=Catalog(Path(tmp)/'out');convert_krita(p,c)
      self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
if __name__=='__main__':unittest.main()
