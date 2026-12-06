"""Native Color Smudge texture QVariant options and 2/3 fallback."""
import base64,copy,io,tempfile,unittest
from pathlib import Path
from PIL import Image
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class SmudgeTextureQt872(unittest.TestCase):
 def test_texture_booleans_keep_native_true_and_source_identity(self):
  image=Image.new('RGBA',(2,2));image.putdata([(0,0,0,0),(80,50,90,80),(180,20,90,170),(255,255,255,255)])
  png=io.BytesIO();image.save(png,format='PNG')
  flags=('Texture/Pattern/Enabled','Texture/Pattern/Invert','Texture/Pattern/UseSoftTexturing','Texture/Pattern/isRandomOffsetX','Texture/Pattern/isRandomOffsetY','Texture/Pattern/AutoInvertOnErase','PressureTexture/Strength/','Texture/Strength/UseCurve')
  for flag in flags:
   for mode in ('1','2','3','12'):
    with self.subTest(flag=flag,mode=mode),tempfile.TemporaryDirectory() as tmp:
     expected=None;ids=[]
     for i,(kind,value) in enumerate((('string','true'),('string','no'),('string',' false '),('bytearray','yes'),('bytearray',' 0 '))):
      encoded=base64.b64encode(value.encode()).decode() if kind=='bytearray' else value
      rows={'Texture/Pattern/Enabled':('string','true'),'PressureTexture/Strength/':('string','true'),'Texture/Strength/UseCurve':('string','true')};rows[flag]=(kind,encoded)
      options=''.join('<param name="'+key+'" type="'+typ+'">'+val+'</param>'for key,(typ,val)in rows.items())
      xml=('<param name="SmudgeRateUseNewEngine">true</param><param name="SmudgeRateMode">0</param>'
           '<param name="Texture/Pattern/PatternFileName">a.png</param><param name="Texture/Pattern/TexturingMode">'+mode+'</param><param name="Texture/Strength/Value">.37</param>'+options)
      p=Path(tmp)/f'{i}.kpp';p.write_bytes(kpp(engine='colorsmudge',resources=xml));c=Catalog(Path(tmp)/f'out{i}');convert_krita(p,c,{'a.png':png.getvalue()})
      self.assertEqual(c.skipped,[]);b=c.brushes[0];d=copy.deepcopy(b['descriptor']);ids.append(d.pop('id'));self.assertIn('texture',d)
      self.assertEqual(d['texture']['strength'],.37);self.assertTrue(d['behavior']['modulations']['grainDepth'])
      if mode in ('2','3'):self.assertEqual(d['texture']['application']['mode'],'subtract')
      assets={k:(c.output/a['file']).read_bytes()for k,a in c.assets.items()}
      if expected is None:expected=(d,assets)
      else:self.assertEqual((d,assets),expected)
     self.assertEqual(len(set(ids)),len(ids))

 def test_qt_integer_offsets_and_cutoffs(self):
  image=Image.new('L',(2,2));image.putdata([10,70,160,240]);png=io.BytesIO();image.save(png,format='PNG')
  for key in ('OffsetX','OffsetY','CutoffPolicy','CutoffLeft','CutoffRight'):
   for value,kind,normalized in (('1.5','string','0'),('1e0','string','0'),('4294967296','string','0'),('\u00a02\u00a0','string','2'),('\u00a02\u00a0','bytearray','0')):
    with self.subTest(key=key,value=ascii(value),kind=kind),tempfile.TemporaryDirectory() as tmp:
     rows=[]
     for i,text in enumerate((value,normalized)):
      encoded=base64.b64encode(text.encode()).decode() if kind=='bytearray' else text
      xml=('<param name="SmudgeRateUseNewEngine">true</param><param name="SmudgeRateMode">0</param><param name="Texture/Pattern/Enabled">true</param>'
           '<param name="Texture/Pattern/PatternFileName">a.png</param><param name="Texture/Pattern/TexturingMode">2</param><param name="Texture/Pattern/'+key+'" type="'+kind+'">'+encoded+'</param>')
      p=Path(tmp)/f'{i}.kpp';p.write_bytes(kpp(engine='colorsmudge',resources=xml));c=Catalog(Path(tmp)/f'out{i}');convert_krita(p,c,{'a.png':png.getvalue()})
      self.assertEqual(c.skipped,[]);d=copy.deepcopy(c.brushes[0]['descriptor']);identity=d.pop('id');assets={k:(c.output/a['file']).read_bytes()for k,a in c.assets.items()};rows.append((identity,d,assets))
     self.assertNotEqual(rows[0][0],rows[1][0]);self.assertEqual(rows[0][1:],rows[1][1:])

 def test_false_enabled_stays_off(self):
  for kind,value in (('string','false'),('string','FALSE'),('string','0'),('bytearray','false'),('bytearray','0')):
   with self.subTest(kind=kind,value=value),tempfile.TemporaryDirectory() as tmp:
    encoded=base64.b64encode(value.encode()).decode() if kind=='bytearray' else value
    xml='<param name="SmudgeRateUseNewEngine">true</param><param name="SmudgeRateMode">0</param><param name="Texture/Pattern/Enabled" type="'+kind+'">'+encoded+'</param>'
    p=Path(tmp)/'off.kpp';p.write_bytes(kpp(engine='colorsmudge',resources=xml));c=Catalog(Path(tmp)/'out');convert_krita(p,c)
    self.assertEqual(c.skipped,[]);self.assertNotIn('texture',c.brushes[0]['descriptor'])
