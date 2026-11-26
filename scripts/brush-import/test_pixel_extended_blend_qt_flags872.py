import base64,tempfile,unittest
from pathlib import Path
from test_krita import kpp
from brush_contract import Catalog
from krita_import import convert_krita
class PixelExtendedBlendQtFlags872(unittest.TestCase):
 def test_native_true_flags_rejected_before_lowering(self):
  modes=('allanon','grain_merge','grain_extract','negation','additive_subtractive')
  keys=('MaskingBrush/Enabled','EraserMode','Krita/erase','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);index=0
   for mode in modes:
    for key in keys:
     for value in ('true','1','yes','no'):
      for typed in (False,True):
       with self.subTest(mode=mode,key=key,value=value,typed=typed):
        text=base64.b64encode(value.encode()).decode() if typed else value;attr=' type="bytearray"' if typed else ''
        path=root/(str(index)+'.kpp');path.write_bytes(kpp(mode=mode,resources='<param name="'+key+'"'+attr+'>'+text+'</param>'));c=Catalog(root/('out'+str(index)));convert_krita(path,c);index+=1
        self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
 def test_native_false_flags_preserve_root_import(self):
  modes=('allanon','grain_merge','grain_extract','negation','additive_subtractive')
  keys=('MaskingBrush/Enabled','EraserMode','Krita/erase','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);index=0
   for mode in modes:
    for key in keys:
     for value in ('false','0'):
      for typed in (False,True):
       with self.subTest(mode=mode,key=key,value=value,typed=typed):
        text=base64.b64encode(value.encode()).decode() if typed else value;attr=' type="bytearray"' if typed else ''
        path=root/(str(index)+'.kpp');path.write_bytes(kpp(mode=mode,resources='<param name="'+key+'"'+attr+'>'+text+'</param>'));c=Catalog(root/('out'+str(index)));convert_krita(path,c);index+=1
        self.assertEqual(c.skipped,[]);self.assertEqual(len(c.brushes),1)
if __name__=='__main__':unittest.main()
