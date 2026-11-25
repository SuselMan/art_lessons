"""Public native Spray canvas sampling uses Qt string booleans."""
import base64,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class SpraySampleQt872(unittest.TestCase):
 def test_random_opacity_qt_flags(self):
  for value,expected in [('true',True),('yes',True),('no',True),('YES',True),(' false ',True),('false',False),('0',False),('',False)]:
   for typed in (False,True):
    with self.subTest(value=value,typed=typed),tempfile.TemporaryDirectory() as tmp:
     text=base64.b64encode(value.encode()).decode() if typed else value
     flag='<param name="ColorOption/sampleInputColor"'+(' type="bytearray"' if typed else '')+'>'+text+'</param>'
     opts='<param name="PaintOpAction">1</param><param name="Spray/diameter">100</param><param name="Spray/scale">1</param><param name="Spray/particleCount">12</param>'+flag
     path=Path(tmp)/'x.kpp';path.write_bytes(kpp(engine='spraybrush',resources=opts));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
     self.assertEqual(c.skipped,[]);color=c.brushes[0]['descriptor']['spray']['color']
     if expected:self.assertTrue(color['sampleInput']);self.assertEqual(color['sourcePolicy'],'canonical-begin-v1')
     else:self.assertNotIn('sampleInput',color)
 def test_new_qt_true_flags_reject_image_snapshot_scope(self):
  import io,xml.etree.ElementTree as ET
  from PIL import Image
  from krita_import import preset
  from native_mask190 import png_preset
  from test_sketch_spray194 import native194,rgba_png
  tip='<Brush type="png_brush" filename="own.png" brushApplication="1"/>'
  cases=[(None,{'SprayShape/enabled':'true','SprayShape/shape':'4','SprayShape/imageUrl':'own.png'}),(tip,{'SprayShape/enabled':'false'})]
  for tip,shape in cases:
   for value,typed in (('yes',False),('no',True),('true',True)):
    with self.subTest(tip=tip,value=value,typed=typed),tempfile.TemporaryDirectory() as tmp:
     raw=native194('spraybrush',tip,{**shape,'ColorOption/sampleInputColor':value})
     if typed:
      node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset'])
      p=next(p for p in node.findall('param') if p.get('name')=='ColorOption/sampleInputColor')
      p.set('type','bytearray');p.text=base64.b64encode(value.encode()).decode();raw=png_preset(node)
     with self.assertRaisesRegex(ValueError,'snapshot policy'):
      preset(raw,'x.kpp',Catalog(Path(tmp)/'out'),{'own.png':rgba_png()})
   with tempfile.TemporaryDirectory() as tmp:
    raw=native194('spraybrush',tip,{**shape,'ColorOption/sampleInputColor':'true'})
    row=preset(raw,'x.kpp',Catalog(Path(tmp)/'out'),{'own.png':rgba_png()})
    self.assertTrue(row['descriptor']['spray']['color']['sampleInput'])
