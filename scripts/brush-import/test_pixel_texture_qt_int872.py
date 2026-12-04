"""Pixel texture integer options follow pinned Krita getInt/QVariant."""
import base64,copy,io,tempfile,unittest
from pathlib import Path
from PIL import Image
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class PixelTextureQtInt872(unittest.TestCase):
 def test_original_text_and_native_integer_are_render_equivalent(self):
  image=Image.new('L',(2,2));image.putdata([10,70,160,240]);png=io.BytesIO();image.save(png,format='PNG')
  cases=(('1.5','string','0'),('1e0','string','0'),('4294967296','string','0'),('\u00a02\u00a0','string','2'),('\u00a02\u00a0','bytearray','0'))
  for key in ('OffsetX','OffsetY','CutoffPolicy','CutoffLeft','CutoffRight'):
   for mode in ('1','2','3'):
    for value,kind,normalized in cases:
     with self.subTest(key=key,mode=mode,value=ascii(value),kind=kind),tempfile.TemporaryDirectory() as tmp:
      rows=[]
      for i,text in enumerate((value,normalized)):
       encoded=base64.b64encode(text.encode()).decode() if kind=='bytearray' else text
       xml=('<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">a.png</param>'
            '<param name="Texture/Pattern/TexturingMode">'+mode+'</param><param name="Texture/Pattern/'+key+'" type="'+kind+'">'+encoded+'</param>')
       p=Path(tmp)/f'{i}.kpp';p.write_bytes(kpp(engine='paintbrush',resources=xml));c=Catalog(Path(tmp)/f'out{i}');convert_krita(p,c,{'a.png':png.getvalue()})
       self.assertEqual(c.skipped,[]);d=copy.deepcopy(c.brushes[0]['descriptor']);identity=d.pop('id')
       assets={k:(c.output/a['file']).read_bytes() for k,a in c.assets.items()};rows.append((identity,d,assets))
      self.assertNotEqual(rows[0][0],rows[1][0]);self.assertEqual(rows[0][1:],rows[1][1:])
