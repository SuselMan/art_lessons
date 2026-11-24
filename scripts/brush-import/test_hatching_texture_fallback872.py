"""Hatching falls back to subtract before compiling texture patterns."""
import base64, copy, io, tempfile, unittest
from pathlib import Path
from PIL import Image
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class HatchingTextureFallback(unittest.TestCase):
 def test_public_modes_share_compiled_alpha_and_strength(self):
  image=Image.new('RGBA',(2,2));image.putdata([(10,20,30,0),(220,30,50,80),(40,200,70,170),(90,100,240,255)])
  png=io.BytesIO();image.save(png,format='PNG');payload=base64.b64encode(png.getvalue()).decode()
  with tempfile.TemporaryDirectory() as tmp:
   baseline=None;ids=[]
   for mode,kind in ((1,'string'),(2,'string'),(3,'bytearray')):
    value=str(mode) if kind=='string' else base64.b64encode(str(mode).encode()).decode()
    xml=('<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">a.png</param>'
         '<param name="Texture/Pattern/Pattern">'+payload+'</param><param name="Texture/Pattern/TexturingMode" type="'+kind+'">'+value+'</param>'
         '<param name="PressureTexture/Strength/">true</param><param name="Texture/Strength/Value">0.37</param>')
    raw=kpp(engine='hatchingbrush',resources=xml);path=Path(tmp)/f'{mode}.kpp';path.write_bytes(raw);catalog=Catalog(Path(tmp)/str(mode));convert_krita(path,catalog)
    self.assertEqual(catalog.skipped,[]);result=catalog.brushes[0];d=copy.deepcopy(result['descriptor']);ids.append(d.pop('id'));texture=d['texture'];self.assertEqual(texture['strength'],.37);self.assertEqual(texture['application']['mode'],'subtract')
    asset=catalog.assets[texture['id']];pixels=(catalog.output/asset['file']).read_bytes()
    notes=[x for x in result['compatibility'] if x['feature']=='nativeTextureModeFallback'];self.assertEqual(len(notes),int(mode!=1))
    if baseline is None:baseline=(d,pixels)
    else:self.assertEqual((d,pixels),baseline)
   self.assertEqual(len(set(ids)),3)
