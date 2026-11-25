"""Public root Pixel retains Qt getBool for the texture enabled flag."""
import base64,copy,io,tempfile,unittest
from pathlib import Path
from PIL import Image,PngImagePlugin
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class PixelTextureEnabledQt872(unittest.TestCase):
 def test_unnamed_preset_uses_original_filename(self):
  from xml.etree import ElementTree as ET
  raw=kpp(engine='paintbrush',resources='<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">a.png</param>')
  image=Image.open(io.BytesIO(raw));image.load();root=ET.fromstring(image.info['preset']);root.attrib.pop('name')
  meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',ET.tostring(root,encoding='unicode'));output=io.BytesIO();image.save(output,format='PNG',pnginfo=meta)
  pattern=Image.new('L',(2,2),128);png=io.BytesIO();pattern.save(png,format='PNG')
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp)/'my-brush.kpp';p.write_bytes(output.getvalue());c=Catalog(Path(tmp)/'out');convert_krita(p,c,{'a.png':png.getvalue()})
   self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['name'],'my-brush');self.assertEqual(c.brushes[0]['source'],'my-brush.kpp')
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

 def test_texture_qt_flags_match_canonical_true_without_losing_effect(self):
  image=Image.new('RGBA',(2,2));image.putdata([(0,0,0,0),(100,50,70,80),(200,90,10,170),(255,255,255,255)])
  png=io.BytesIO();image.save(png,format='PNG')
  for key in ('Invert','UseSoftTexturing','isRandomOffsetX','isRandomOffsetY','AutoInvertOnErase'):
   for mode in ('1','2','3'):
    for action in ('1','2'):
     with self.subTest(key=key,mode=mode,action=action),tempfile.TemporaryDirectory() as tmp:
      expected=None;ids=[];off=None
      for i,(kind,value) in enumerate((('string','true'),('string','no'),('string',' false '),('bytearray','yes'),('bytearray',' 0 '),('string','false'))):
       encoded=base64.b64encode(value.encode()).decode() if kind=='bytearray' else value
       xml=('<param name="PaintOpAction">'+action+'</param><param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">a.png</param>'
            '<param name="Texture/Pattern/TexturingMode">'+mode+'</param><param name="Texture/Pattern/'+key+'" type="'+kind+'">'+encoded+'</param>')
       raw=kpp(engine='paintbrush',resources=xml);p=Path(tmp)/f'{i}.kpp';p.write_bytes(raw);c=Catalog(Path(tmp)/f'out{i}');convert_krita(p,c,{'a.png':png.getvalue()})
       self.assertEqual(c.skipped,[]);d=copy.deepcopy(c.brushes[0]['descriptor']);ids.append(d.pop('id'));assets={k:(c.output/a['file']).read_bytes()for k,a in c.assets.items()}
       if value=='false':off=(d,assets)
       elif expected is None:expected=(d,assets)
       else:self.assertEqual((d,assets),expected)
      self.assertEqual(len(set(ids)),len(ids))
      # Soft has no material field in 2/3; test its active alpha mode only.
      if key!='UseSoftTexturing' or mode=='1':self.assertNotEqual(expected,off)

 def test_strength_and_curve_qt_true_retain_scalar_and_dynamics(self):
  image=Image.new('L',(2,2));image.putdata([0,64,128,255]);png=io.BytesIO();image.save(png,format='PNG')
  for flag in ('PressureTexture/Strength/','Texture/Strength/UseCurve'):
   for mode in ('1','2','3'):
    for action in ('1','2'):
     with self.subTest(flag=flag,mode=mode,action=action),tempfile.TemporaryDirectory() as tmp:
      expected=None;ids=[]
      for i,(kind,value) in enumerate((('string','true'),('string','no'),('string',' false '),('bytearray','yes'),('bytearray',' 0 '))):
       encoded=base64.b64encode(value.encode()).decode() if kind=='bytearray' else value
       checks={name:('string','true')for name in ('PressureTexture/Strength/','Texture/Strength/UseCurve')};checks[flag]=(kind,encoded)
       options=''.join('<param name="'+key+'" type="'+typ+'">'+val+'</param>'for key,(typ,val) in checks.items())
       xml=('<param name="PaintOpAction">'+action+'</param><param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">a.png</param>'
            '<param name="Texture/Pattern/TexturingMode">'+mode+'</param><param name="Texture/Strength/Value">.37</param>'
            '<param name="Texture/Strength/Sensor"><![CDATA[<params id="pressure"><curve>0,0;1,1;</curve></params>]]></param>'+options)
       raw=kpp(engine='paintbrush',resources=xml);p=Path(tmp)/f'{i}.kpp';p.write_bytes(raw);c=Catalog(Path(tmp)/f'out{i}');convert_krita(p,c,{'a.png':png.getvalue()})
       self.assertEqual(c.skipped,[]);d=copy.deepcopy(c.brushes[0]['descriptor']);ids.append(d.pop('id'))
       self.assertEqual(d['texture']['strength'],.37);self.assertTrue(d['behavior']['modulations']['grainDepth'])
       assets={k:(c.output/a['file']).read_bytes()for k,a in c.assets.items()}
       if expected is None:expected=(d,assets)
       else:self.assertEqual((d,assets),expected)
      self.assertEqual(len(set(ids)),len(ids))

 def test_strength_false_and_curve_false_remain_distinct(self):
  image=Image.new('L',(2,2),128);png=io.BytesIO();image.save(png,format='PNG')
  for checked,usecurve,scalar,modulated in (('false','true',1,False),('true','false',.37,False),('true','true',.37,True)):
   with self.subTest(checked=checked,usecurve=usecurve),tempfile.TemporaryDirectory() as tmp:
    xml=('<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">a.png</param>'
         '<param name="PressureTexture/Strength/">'+checked+'</param><param name="Texture/Strength/UseCurve">'+usecurve+'</param><param name="Texture/Strength/Value">.37</param>')
    p=Path(tmp)/'test.kpp';p.write_bytes(kpp(engine='paintbrush',resources=xml));c=Catalog(Path(tmp)/'out');convert_krita(p,c,{'a.png':png.getvalue()})
    self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertEqual(d['texture']['strength'],scalar)
    self.assertEqual(bool(d['behavior'].get('modulations',{}).get('grainDepth')),modulated)
