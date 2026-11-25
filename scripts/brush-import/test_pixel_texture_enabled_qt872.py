"""Public root Pixel retains Qt getBool for the texture enabled flag."""
import base64,copy,io,tempfile,unittest
from pathlib import Path
from PIL import Image
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class PixelTextureEnabledQt872(unittest.TestCase):
 def test_string_and_bytearray_enabled_match_true_and_keep_source_identity(self):
  image=Image.new('RGBA',(2,2));image.putdata([(0,0,0,0),(100,50,70,80),(200,90,10,170),(255,255,255,255)])
  png=io.BytesIO();image.save(png,format='PNG')
  for mode in ('2','3','12'):
   for action in ('1','2'):
    with self.subTest(mode=mode,action=action),tempfile.TemporaryDirectory() as tmp:
     baseline=None;ids=[]
     for i,(kind,value) in enumerate((('string','true'),('string','yes'),('string','no'),('string',' false '),('bytearray','no'),('bytearray',' 0 '))):
      encoded=base64.b64encode(value.encode()).decode() if kind=='bytearray' else value
      xml=('<param name="PaintOpAction">'+action+'</param><param name="Texture/Pattern/Enabled" type="'+kind+'">'+encoded+'</param>'
           '<param name="Texture/Pattern/PatternFileName">a.png</param><param name="Texture/Pattern/TexturingMode">'+mode+'</param>')
      raw=kpp(engine='paintbrush',resources=xml);p=Path(tmp)/f'{i}.kpp';p.write_bytes(raw);c=Catalog(Path(tmp)/f'out{i}');convert_krita(p,c,{'a.png':png.getvalue()})
      self.assertEqual(c.skipped,[]);b=c.brushes[0];d=copy.deepcopy(b['descriptor']);ids.append(d.pop('id'));self.assertIn('texture',d)
      assets={key:(c.output/asset['file']).read_bytes()for key,asset in c.assets.items()}
      if baseline is None:baseline=(d,assets)
      else:self.assertEqual((d,assets),baseline)
     self.assertEqual(len(set(ids)),len(ids))
 def test_false_values_keep_texture_off(self):
  for kind,value in (('string','false'),('string','FALSE'),('string','0'),('bytearray','false'),('bytearray','0')):
   with self.subTest(kind=kind,value=value),tempfile.TemporaryDirectory() as tmp:
    encoded=base64.b64encode(value.encode()).decode() if kind=='bytearray' else value
    p=Path(tmp)/'off.kpp';p.write_bytes(kpp(engine='paintbrush',resources='<param name="Texture/Pattern/Enabled" type="'+kind+'">'+encoded+'</param>'))
    c=Catalog(Path(tmp)/'out');convert_krita(p,c);self.assertEqual(c.skipped,[]);self.assertNotIn('texture',c.brushes[0]['descriptor'])
