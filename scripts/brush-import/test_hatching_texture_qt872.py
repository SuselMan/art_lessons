"""Qt text booleans through ordinary public Hatching texture bridge."""
import base64,copy,io,json,tempfile,unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image
from brush_contract import Catalog
from krita_import import convert_krita
from convert import portable_bundle
from test_krita import kpp

class HatchingTextureQt872(unittest.TestCase):
 def test_public_opaque_wash_texture(self):
  png=io.BytesIO();Image.new('L',(2,2),128).save(png,format='PNG')
  xml=('<param name="PaintOpAction">2</param><param name="Hatching/bool_opaquebackground">true</param>'
       '<param name="Texture/Pattern/Enabled">no</param><param name="Texture/Pattern/PatternFileName">a.png</param>')
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp)/'wash.kpp';p.write_bytes(kpp(engine='hatchingbrush',resources=xml));c=Catalog(Path(tmp)/'out');convert_krita(p,c,{'a.png':png.getvalue()})
   self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor']
   self.assertEqual(d['version'],267);self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken');self.assertIn('texture',d)
   library=c.write();assets={a['id']:base64.b64encode((c.output/a['file']).read_bytes()).decode() for a in library['assets']}
   bundle=Path(tmp)/'portable.json';bundle.write_text(json.dumps({'library':library,'assets':assets}))
   restored=Catalog(Path(tmp)/'restored');portable_bundle(bundle,restored);self.assertEqual(restored.brushes,c.brushes)

 def test_wash_auto_invert_compiles_paired_texture_and_roundtrips(self):
  image=Image.new('L',(2,2));image.putdata([0,40,160,255]);png=io.BytesIO();image.save(png,format='PNG')
  xml=('<param name="PaintOpAction">2</param><param name="Hatching/bool_opaquebackground">true</param>'
       '<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">a.png</param>'
       '<param name="Texture/Pattern/AutoInvertOnErase">true</param>')
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp)/'wash.kpp';p.write_bytes(kpp(engine='hatchingbrush',resources=xml));c=Catalog(Path(tmp)/'out');convert_krita(p,c,{'a.png':png.getvalue()})
   self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertEqual(d['version'],267)
   texture=d['texture'];self.assertNotEqual(texture['id'],texture['eraseId'])
   normal=(c.output/c.assets[texture['id']]['file']).read_bytes();erased=(c.output/c.assets[texture['eraseId']]['file']).read_bytes();self.assertNotEqual(normal,erased)
   library=c.write();assets={a['id']:base64.b64encode((c.output/a['file']).read_bytes()).decode() for a in library['assets']}
   bundle=Path(tmp)/'portable.json';bundle.write_text(json.dumps({'library':library,'assets':assets}))
   restored=Catalog(Path(tmp)/'restored');portable_bundle(bundle,restored);self.assertEqual(restored.brushes,c.brushes)

 def test_wash_erase_auto_invert_public_portable(self):
  image=Image.new('L',(2,2));image.putdata([0,40,160,255]);png=io.BytesIO();image.save(png,format='PNG')
  xml=('<param name="PaintOpAction">2</param><param name="Hatching/bool_opaquebackground">true</param>'
       '<param name="EraserMode">true</param><param name="Texture/Pattern/Enabled">true</param>'
       '<param name="Texture/Pattern/PatternFileName">a.png</param><param name="Texture/Pattern/AutoInvertOnErase">true</param>')
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp)/'erase.kpp';p.write_bytes(kpp(engine='hatchingbrush',resources=xml));c=Catalog(Path(tmp)/'out');convert_krita(p,c,{'a.png':png.getvalue()})
   self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertEqual(d['version'],267);self.assertIs(d['behavior']['erase'],True)
   self.assertNotEqual(d['texture']['id'],d['texture']['eraseId'])
   library=c.write();assets={a['id']:base64.b64encode((c.output/a['file']).read_bytes()).decode() for a in library['assets']}
   bundle=Path(tmp)/'portable.json';bundle.write_text(json.dumps({'library':library,'assets':assets}))
   restored=Catalog(Path(tmp)/'restored');portable_bundle(bundle,restored);self.assertEqual(restored.brushes,c.brushes)

 def test_wash_normalizes_qt_values_in_private_bridge(self):
  captured=[]
  from krita_import import preset as original_preset
  def bridge(data,*args,**kwargs):
   if not kwargs.get('_adapter_private'):return original_preset(data,*args,**kwargs)
   captured.append(ET.fromstring(Image.open(io.BytesIO(data)).info['preset']))
   raise ValueError('stop after bridge capture')
  with tempfile.TemporaryDirectory() as tmp:
   xml=('<param name="PaintOpAction">2</param><param name="Texture/Pattern/Enabled">no</param><param name="Texture/Pattern/PatternFileName">a.png</param>'
        '<param name="Texture/Pattern/Invert" type="bytearray">'+base64.b64encode(b'yes').decode()+'</param>'
        '<param name="Texture/Pattern/OffsetX" type="bytearray">'+base64.b64encode(b'1.5').decode()+'</param>')
   p=Path(tmp)/'wash.kpp';p.write_bytes(kpp(engine='hatchingbrush',resources=xml));c=Catalog(Path(tmp)/'out')
   png=io.BytesIO();Image.new('L',(2,2),128).save(png,format='PNG')
   with patch('krita_import.preset',side_effect=bridge):convert_krita(p,c,{'a.png':png.getvalue()})
  self.assertEqual(len(captured),1,c.skipped)
  nodes={node.get('name'):node for node in captured[0].findall('param')}
  for key,value in (('PaintOpAction','1'),('Texture/Pattern/Enabled','true'),('Texture/Pattern/Invert','true'),('Texture/Pattern/OffsetX','0')):
   self.assertEqual(nodes[key].text,value);self.assertNotEqual(nodes[key].get('type'),'bytearray')
  self.assertEqual(c.brushes,[])

 def test_true_options_match_qt_and_retain_authored_identity(self):
  image=Image.new('L',(2,2));image.putdata([10,60,150,240]);png=io.BytesIO();image.save(png,format='PNG')
  flags=('Texture/Pattern/Enabled','Texture/Pattern/Invert','Texture/Pattern/UseSoftTexturing','Texture/Pattern/isRandomOffsetX','Texture/Pattern/isRandomOffsetY','PressureTexture/Strength/','Texture/Strength/UseCurve')
  for flag in flags:
   for mode in ('0','1'):
    with self.subTest(flag=flag,mode=mode),tempfile.TemporaryDirectory() as tmp:
     baseline=None;ids=[]
     for i,(kind,value) in enumerate((('string','true'),('string','no'),('string',' false '),('bytearray','yes'),('bytearray',' 0 '))):
      encoded=base64.b64encode(value.encode()).decode() if kind=='bytearray' else value
      rows={'Texture/Pattern/Enabled':('string','true'),'PressureTexture/Strength/':('string','true'),'Texture/Strength/UseCurve':('string','true')};rows[flag]=(kind,encoded)
      options=''.join('<param name="'+key+'" type="'+typ+'">'+val+'</param>'for key,(typ,val)in rows.items())
      xml=('<param name="PaintOpAction">1</param><param name="Texture/Pattern/PatternFileName">a.png</param>'
           '<param name="Texture/Pattern/TexturingMode">'+mode+'</param><param name="Texture/Strength/Value">.37</param>'+options)
      p=Path(tmp)/f'{i}.kpp';p.write_bytes(kpp(engine='hatchingbrush',resources=xml));c=Catalog(Path(tmp)/f'out{i}');convert_krita(p,c,{'a.png':png.getvalue()})
      self.assertEqual(c.skipped,[]);d=copy.deepcopy(c.brushes[0]['descriptor']);ids.append(d.pop('id'));self.assertEqual(d['texture']['strength'],.37)
      self.assertTrue(d['behavior']['modulations']['grainDepth']);assets={k:(c.output/a['file']).read_bytes()for k,a in c.assets.items()}
      if baseline is None:baseline=(d,assets)
      else:self.assertEqual((d,assets),baseline)
     self.assertEqual(len(set(ids)),len(ids))
 def test_qt_true_erase_inversion_is_not_silently_discarded(self):
  for value in ('true','no',' false '):
   with self.subTest(value=value),tempfile.TemporaryDirectory() as tmp:
    xml=('<param name="PaintOpAction">1</param><param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/AutoInvertOnErase">'+value+'</param>')
    p=Path(tmp)/'a.kpp';p.write_bytes(kpp(engine='hatchingbrush',resources=xml));c=Catalog(Path(tmp)/'out');convert_krita(p,c)
    self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)

 def test_build_up_erase_pairs_across_scalar_modes(self):
  image=Image.new('L',(2,2));image.putdata([0,40,160,255]);png=io.BytesIO();image.save(png,format='PNG')
  for mode in (0,1,2,3,4,11):
   for erase in ('false','true'):
    with self.subTest(mode=mode,erase=erase),tempfile.TemporaryDirectory() as tmp:
     xml=(f'<param name="PaintOpAction">1</param><param name="EraserMode">{erase}</param>'
          f'<param name="Texture/Pattern/TexturingMode">{mode}</param><param name="Texture/Pattern/Enabled">true</param>'
          '<param name="Texture/Pattern/PatternFileName">a.png</param><param name="Texture/Pattern/AutoInvertOnErase">true</param>')
     p=Path(tmp)/'paired.kpp';p.write_bytes(kpp(engine='hatchingbrush',resources=xml));c=Catalog(Path(tmp)/'out');convert_krita(p,c,{'a.png':png.getvalue()})
     self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertEqual(d['version'],275)
     self.assertEqual(bool(d['behavior'].get('erase')),erase=='true')
     self.assertNotEqual(d['texture']['id'],d['texture']['eraseId'])
     if mode in (2,3):self.assertEqual(d['texture']['application']['mode'],'subtract')

 def test_qt_integer_offsets_and_cutoffs(self):
  image=Image.new('L',(2,2));image.putdata([10,70,160,240]);png=io.BytesIO();image.save(png,format='PNG')
  for key in ('OffsetX','OffsetY','CutoffPolicy','CutoffLeft','CutoffRight'):
   for value,kind,normalized in (('1.5','string','0'),('1e0','string','0'),('4294967296','string','0'),('\u00a02\u00a0','string','2'),('\u00a02\u00a0','bytearray','0')):
    with self.subTest(key=key,value=ascii(value),kind=kind),tempfile.TemporaryDirectory() as tmp:
     rows=[]
     for i,text in enumerate((value,normalized)):
      encoded=base64.b64encode(text.encode()).decode() if kind=='bytearray' else text
      xml=('<param name="PaintOpAction">1</param><param name="Texture/Pattern/Enabled">true</param>'
           '<param name="Texture/Pattern/PatternFileName">a.png</param><param name="Texture/Pattern/TexturingMode">1</param><param name="Texture/Pattern/'+key+'" type="'+kind+'">'+encoded+'</param>')
      p=Path(tmp)/f'{i}.kpp';p.write_bytes(kpp(engine='hatchingbrush',resources=xml));c=Catalog(Path(tmp)/f'out{i}');convert_krita(p,c,{'a.png':png.getvalue()})
      self.assertEqual(c.skipped,[]);d=copy.deepcopy(c.brushes[0]['descriptor']);identity=d.pop('id');assets={k:(c.output/a['file']).read_bytes()for k,a in c.assets.items()};rows.append((identity,d,assets))
     self.assertNotEqual(rows[0][0],rows[1][0]);self.assertEqual(rows[0][1:],rows[1][1:])

 def test_false_enable_and_false_strength_remain_inactive(self):
  png=io.BytesIO();Image.new('L',(2,2),128).save(png,format='PNG')
  for flag in ('Texture/Pattern/Enabled','PressureTexture/Strength/','Texture/Strength/UseCurve'):
   with self.subTest(flag=flag),tempfile.TemporaryDirectory() as tmp:
    values={'Texture/Pattern/Enabled':'true','PressureTexture/Strength/':'true','Texture/Strength/UseCurve':'true'};values[flag]='false'
    options=''.join('<param name="'+key+'">'+value+'</param>'for key,value in values.items())
    xml=('<param name="PaintOpAction">1</param><param name="Texture/Pattern/PatternFileName">a.png</param><param name="Texture/Strength/Value">.37</param>'+options)
    p=Path(tmp)/'sample.kpp';p.write_bytes(kpp(engine='hatchingbrush',resources=xml));c=Catalog(Path(tmp)/'out');convert_krita(p,c,{'a.png':png.getvalue()})
    self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor']
    if flag=='Texture/Pattern/Enabled':self.assertNotIn('texture',d)
    else:
     self.assertEqual(d['texture']['strength'],1 if flag=='PressureTexture/Strength/' else .37)
     self.assertNotIn('grainDepth',d['behavior'].get('modulations',{}))
