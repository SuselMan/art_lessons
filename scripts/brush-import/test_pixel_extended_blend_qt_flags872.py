import base64,io,tempfile,unittest,xml.etree.ElementTree as ET
from PIL import Image,PngImagePlugin
from pathlib import Path
from test_krita import kpp
from brush_contract import Catalog
from krita_import import convert_krita
class PixelExtendedBlendQtFlags872(unittest.TestCase):
 def test_native_true_flags_rejected_before_lowering(self):
  modes=('allanon','grain_merge','grain_extract','negation','additive_subtractive','arc_tangent','geometric_mean','parallel','gamma_dark','gamma_light','gamma_illumination','glow','reflect','heat','freeze','glow_heat','heat_glow','reflect_freeze','freeze_reflect','heat_glow_freeze_reflect_hybrid','interpolation','interpolation 2x','penumbra a','penumbra b','penumbra c','penumbra d','soft_light_ifs_illusions','soft_light_pegtop_delphi','pnorm_a','pnorm_b','easy dodge','easy burn')
  keys=('MaskingBrush/Enabled','EraserMode','Krita/erase','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing')
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);index=0
   for mode in modes:
    for key in keys:
     for value in ('true','1','yes','no'):
      for typed in (False,True):
       with self.subTest(mode=mode,key=key,value=value,typed=typed):
        text=base64.b64encode(value.encode()).decode() if typed else value;attr=' type="bytearray"' if typed else ''
        path=root/(str(index)+'.kpp');path.write_bytes(kpp(mode=mode,resources=('<param name="PaintOpAction">2</param>' if key=='MaskingBrush/Enabled' else '')+'<param name="'+key+'"'+attr+'>'+text+'</param>'));c=Catalog(root/('out'+str(index)));convert_krita(path,c);index+=1
        self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
 def test_native_false_flags_preserve_root_import(self):
  modes=('allanon','grain_merge','grain_extract','negation','additive_subtractive','arc_tangent','geometric_mean','parallel','gamma_dark','gamma_light','gamma_illumination','glow','reflect','heat','freeze','glow_heat','heat_glow','reflect_freeze','freeze_reflect','heat_glow_freeze_reflect_hybrid','interpolation','interpolation 2x','penumbra a','penumbra b','penumbra c','penumbra d','soft_light_ifs_illusions','soft_light_pegtop_delphi','pnorm_a','pnorm_b','easy dodge','easy burn')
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
 def test_typed_composite_op_keeps_guard_and_valid_import(self):
  modes=('allanon','grain_merge','grain_extract','negation','additive_subtractive','arc_tangent','geometric_mean','parallel','gamma_dark','gamma_light','gamma_illumination','glow','reflect','heat','freeze','glow_heat','heat_glow','reflect_freeze','freeze_reflect','heat_glow_freeze_reflect_hybrid','interpolation','interpolation 2x','penumbra a','penumbra b','penumbra c','penumbra d','soft_light_ifs_illusions','soft_light_pegtop_delphi','pnorm_a','pnorm_b','easy dodge','easy burn')
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   for index,mode in enumerate(modes):
    for flag in ('false','yes'):
     with self.subTest(mode=mode,flag=flag):
      raw=kpp(mode=mode,resources=('<param name="PaintOpAction">2</param>' if flag=='yes' else '')+'<param name="MaskingBrush/Enabled">'+flag+'</param>');image=Image.open(io.BytesIO(raw));xml=ET.fromstring(image.info['preset']);node=next(p for p in xml.findall('param') if p.get('name')=='CompositeOp')
      node.set('type','bytearray');node.text=base64.b64encode(node.text.encode()).decode();meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',ET.tostring(xml,encoding='unicode'));out=io.BytesIO();image.save(out,format='PNG',pnginfo=meta)
      path=root/(str(index)+'-'+flag+'.kpp');path.write_bytes(out.getvalue());c=Catalog(root/('out-'+str(index)+'-'+flag));convert_krita(path,c)
      if flag=='yes':self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
      else:self.assertEqual(c.skipped,[]);self.assertEqual(len(c.brushes),1)
if __name__=='__main__':unittest.main()
