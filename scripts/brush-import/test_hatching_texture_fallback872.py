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

 def test_strength_and_curve_qt_boolean_modes(self):
  image=Image.new('RGBA',(2,2),(80,120,200,96));png=io.BytesIO();image.save(png,format='PNG');payload=base64.b64encode(png.getvalue()).decode()
  with tempfile.TemporaryDirectory() as tmp:
   for mode in (1,2,3):
    baseline=None
    for index,(checked,curve,kind) in enumerate((('true','true','string'),('true','no','string'),('yes','no','string'),('no','yes','bytearray'),('no','yes','internal'))):
     if kind=='bytearray':checked=base64.b64encode(checked.encode()).decode();curve=base64.b64encode(curve.encode()).decode()
     xml=('<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">a.png</param><param name="Texture/Pattern/Pattern">'+payload+'</param>'
          '<param name="Texture/Pattern/TexturingMode">'+str(mode)+'</param><param name="PressureTexture/Strength/" type="'+kind+'">'+checked+'</param>'
          '<param name="Texture/Strength/UseCurve" type="'+kind+'">'+curve+'</param><param name="Texture/Strength/Value">.37</param>'
          '<param name="Texture/Strength/Sensor"><![CDATA[<params id="pressure"><curve>0,0;1,1;</curve></params>]]></param>')
     raw=kpp(engine='hatchingbrush',resources=xml);path=Path(tmp)/f'{mode}-{index}.kpp';path.write_bytes(raw);catalog=Catalog(Path(tmp)/f'out-{mode}-{index}');convert_krita(path,catalog);self.assertEqual(catalog.skipped,[])
     d=copy.deepcopy(catalog.brushes[0]['descriptor']);d.pop('id');self.assertEqual(d['texture']['strength'],.37);self.assertTrue(d['behavior']['modulations']['grainDepth'])
     if baseline is None:baseline=d
     else:self.assertEqual(d,baseline)

 def test_texture_enabled_qt_boolean_and_source_identity(self):
  image=Image.new('RGBA',(2,2),(20,90,180,70));png=io.BytesIO();image.save(png,format='PNG');payload=base64.b64encode(png.getvalue()).decode()
  with tempfile.TemporaryDirectory() as tmp:
   for mode in (2,3):
    baseline=None;ids=[]
    for index,(value,kind) in enumerate((('true','string'),('yes','string'),('no','bytearray'))):
     if kind=='bytearray':value=base64.b64encode(value.encode()).decode()
     xml=('<param name="Texture/Pattern/Enabled" type="'+kind+'">'+value+'</param><param name="Texture/Pattern/PatternFileName">a.png</param>'
          '<param name="Texture/Pattern/Pattern">'+payload+'</param><param name="Texture/Pattern/TexturingMode">'+str(mode)+'</param>')
     raw=kpp(engine='hatchingbrush',resources=xml);path=Path(tmp)/f'{mode}-{index}.kpp';path.write_bytes(raw);c=Catalog(Path(tmp)/f'out-{mode}-{index}');convert_krita(path,c);self.assertEqual(c.skipped,[])
     d=copy.deepcopy(c.brushes[0]['descriptor']);ids.append(d.pop('id'));self.assertEqual(d['texture']['application']['mode'],'subtract')
     if baseline is None:baseline=d
     else:self.assertEqual(d,baseline)
    self.assertEqual(len(set(ids)),3)

 def test_family_checked_with_texture(self):
  image=Image.new('RGBA',(2,2),(20,90,180,70));png=io.BytesIO();image.save(png,format='PNG');payload=base64.b64encode(png.getvalue()).decode()
  with tempfile.TemporaryDirectory() as tmp:
   for option,key in (('Angle','angle'),('Crosshatching','cross'),('Thickness','thickness')):
    baseline=None
    for index,value in enumerate(('true','no')):
     xml=('<param name="PaintOpAction">1</param><param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">a.png</param>'
          '<param name="Texture/Pattern/Pattern">'+payload+'</param><param name="Texture/Pattern/TexturingMode">2</param>'
          '<param name="Pressure'+option+'">'+value+'</param><param name="'+option+'UseCurve">true</param>'
          '<param name="'+option+'Sensor"><![CDATA[<params id="pressure"><curve>0,0;1,1;</curve></params>]]></param>')
     raw=kpp(engine='hatchingbrush',resources=xml);path=Path(tmp)/f'{option}-{index}.kpp';path.write_bytes(raw);c=Catalog(Path(tmp)/f'out-{option}-{index}');convert_krita(path,c);self.assertEqual(c.skipped,[])
     d=c.brushes[0]['descriptor'];row=d['hatching']['dynamics'][key];self.assertTrue(row)
     if baseline is None:baseline=row
     else:self.assertEqual(row,baseline)

 def test_hatching_preferences_qt_boolean_on_fallback(self):
  image=Image.new('RGBA',(2,2),(20,90,180,70));png=io.BytesIO();image.save(png,format='PNG');payload=base64.b64encode(png.getvalue()).decode()
  with tempfile.TemporaryDirectory() as tmp:
   for flag in ('antialias','opaquebackground','subpixelprecision','perpendicular','nocrosshatching'):
    baseline=None
    for index,(value,kind) in enumerate((('true','string'),('no','string'),('yes','bytearray'))):
     if kind=='bytearray':value=base64.b64encode(value.encode()).decode()
     extra='<param name="Hatching/bool_nocrosshatching">false</param>' if flag=='perpendicular' else ''
     if flag=='nocrosshatching':extra='<param name="Hatching/bool_perpendicular">true</param>'
     xml=('<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">a.png</param><param name="Texture/Pattern/Pattern">'+payload+'</param>'
          '<param name="Texture/Pattern/TexturingMode">2</param>'+extra+'<param name="Hatching/bool_'+flag+'" type="'+kind+'">'+value+'</param>')
     raw=kpp(engine='hatchingbrush',resources=xml);path=Path(tmp)/f'{flag}-{index}.kpp';path.write_bytes(raw);c=Catalog(Path(tmp)/f'out-{flag}-{index}');convert_krita(path,c);self.assertEqual(c.skipped,[])
     h=c.brushes[0]['descriptor']['hatching']
     if baseline is None:
      baseline=h;self.assertTrue(h.get({'antialias':'antialias','opaquebackground':'opaqueBackground','subpixelprecision':'subpixel'}.get(flag,'style')))
     else:self.assertEqual(h,baseline)

 def test_texture_options_qt_booleans_on_fallback(self):
  image=Image.new('RGBA',(2,2));image.putdata([(10,20,30,0),(220,30,50,80),(40,200,70,170),(90,100,240,255)]);png=io.BytesIO();image.save(png,format='PNG');payload=base64.b64encode(png.getvalue()).decode()
  with tempfile.TemporaryDirectory() as tmp:
   for flag in ('Invert','UseSoftTexturing','isRandomOffsetX'):
    baseline=None
    for index,(value,kind) in enumerate((('true','string'),('no','string'),('yes','bytearray'))):
     if kind=='bytearray':value=base64.b64encode(value.encode()).decode()
     xml=('<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">a.png</param><param name="Texture/Pattern/Pattern">'+payload+'</param>'
          '<param name="Texture/Pattern/TexturingMode">2</param><param name="Texture/Pattern/'+flag+'" type="'+kind+'">'+value+'</param>')
     raw=kpp(engine='hatchingbrush',resources=xml);path=Path(tmp)/f'{flag}-{index}.kpp';path.write_bytes(raw);c=Catalog(Path(tmp)/f'out-{flag}-{index}');convert_krita(path,c);self.assertEqual(c.skipped,[])
     d=copy.deepcopy(c.brushes[0]['descriptor']);d.pop('id');pattern=(c.output/c.assets[d['texture']['id']]['file']).read_bytes()
     if baseline is None:baseline=(d,pattern)
     else:self.assertEqual((d,pattern),baseline)
   xml=('<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/TexturingMode">3</param><param name="Texture/Pattern/AutoInvertOnErase">no</param>')
   path=Path(tmp)/'refused.kpp';path.write_bytes(kpp(engine='hatchingbrush',resources=xml));c=Catalog(Path(tmp)/'refused');convert_krita(path,c);self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)

 def test_fallback_rejects_unverified_boolean_spellings(self):
  with tempfile.TemporaryDirectory() as tmp:
   for index,(key,value) in enumerate((('Texture/Pattern/Invert','YES'),('Texture/Pattern/Invert',' NO '))):
    xml='<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/TexturingMode">2</param><param name="'+key+'">'+value+'</param>'
    p=Path(tmp)/f'{index}.kpp';p.write_bytes(kpp(engine='hatchingbrush',resources=xml));c=Catalog(Path(tmp)/f'out-{index}');convert_krita(p,c);self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped);self.assertIn('unsupported boolean',str(c.skipped))

 def textured(self,tmp,name,xml):
  image=Image.new('RGBA',(2,2),(40,200,70,170));png=io.BytesIO();image.save(png,format='PNG')
  xml+='<param name="Texture/Pattern/PatternFileName">a.png</param><param name="Texture/Pattern/Pattern">'+base64.b64encode(png.getvalue()).decode()+'</param>'
  p=Path(tmp)/f'{name}.kpp';p.write_bytes(kpp(engine='hatchingbrush',resources=xml));c=Catalog(Path(tmp)/f'out-{name}');convert_krita(p,c)
  self.assertEqual(c.skipped,[]);d=copy.deepcopy(c.brushes[0]['descriptor']);d.pop('id');self.assertIn('texture',d)
  return d

 def test_qvariant_flags_match_canonical_true(self):
  # Texture/Pattern/Enabled and Hatching/bool_antialias are read through QVariant::toBool (af5908ed2).
  with tempfile.TemporaryDirectory() as tmp:
   for index,(key,value) in enumerate((('Texture/Pattern/Enabled','YES'),('Hatching/bool_antialias',' NO '))):
    enabled='' if key=='Texture/Pattern/Enabled' else '<param name="Texture/Pattern/Enabled">true</param>'
    xml=enabled+'<param name="Texture/Pattern/TexturingMode">2</param><param name="'+key+'">{}</param>'
    self.assertEqual(self.textured(tmp,f'q{index}',xml.format(value)),self.textured(tmp,f'c{index}',xml.format('true')))

 def test_sensor_yes_no_matches_canonical_true(self):
  # Sensor checked flags are QVariant booleans before the fallback (af5908ed2).
  with tempfile.TemporaryDirectory() as tmp:
   for index,(key,value) in enumerate((('PressureSize','no'),('PressureOpacity','yes'))):
    xml='<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/TexturingMode">2</param><param name="'+key+'">{}</param>'
    self.assertEqual(self.textured(tmp,f'q{index}',xml.format(value)),self.textured(tmp,f'c{index}',xml.format('true')))
