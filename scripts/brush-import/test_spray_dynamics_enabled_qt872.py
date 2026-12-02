"""Narrow public Spray ShapeDynamics 2.3 enabled Qt bool."""
import base64,io,tempfile,unittest,xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image
from brush_contract import Catalog
from krita_import import convert_krita
from native_mask190 import png_preset
from test_sketch_spray194 import native194

class SprayDynamicsEnabledQt872(unittest.TestCase):
 def test_timed_fixed_angle_qstring_unicode_whitespace(self):
  import math,convert
  from stationary195 import validate_portable195
  for source,expected in (('\u00a012\u00a0',12),('\u2003-1\u2003',15),('\u202f361\u202f',1),('\u008545\u0085',45)):
   for kind in (None,'string','internal','unknown','bytearray'):
    with self.subTest(source=source,kind=kind),tempfile.TemporaryDirectory() as tmp:
     root=Path(tmp);params={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':'yes','ShapeDynamics/fixedRotation':'yes','ShapeDynamics/fixedAngle':source,'SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'}
     raw=native194('spraybrush',params=params)
     if kind is not None:
      node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset']);p=next(p for p in node.findall('param') if p.get('name')=='ShapeDynamics/fixedAngle');p.set('type',kind)
      if kind=='bytearray':p.text=base64.b64encode(source.encode()).decode()
      raw=png_preset(node)
     path=root/'x.kpp';path.write_bytes(raw);catalog=Catalog(root/'out');convert_krita(path,catalog)
     self.assertEqual(catalog.skipped,[]);d=catalog.brushes[0]['descriptor'];self.assertAlmostEqual(d['spray']['dynamics']['fixedAngle'],math.radians(0 if kind=='bytearray' else expected));self.assertEqual(d['version'],195)
     validate_portable195(d,{k:v['size'] for k,v in catalog.assets.items()},convert.validate_portable_profile,convert.validate_portable_dynamics,raw_assets={k:(catalog.output/v['file']).read_bytes() for k,v in catalog.assets.items()})
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);raw=native194('spraybrush',params={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':'yes','ShapeDynamics/fixedRotation':'yes','ShapeDynamics/fixedAngle':'12','SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'})
   node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset']);p=next(p for p in node.findall('param') if p.get('name')=='ShapeDynamics/fixedAngle');p.set('type','bytearray');p.text=base64.b64encode('\u00a012\x00x'.encode()).decode()
   path=root/'nul.kpp';path.write_bytes(png_preset(node));catalog=Catalog(root/'out');convert_krita(path,catalog);self.assertFalse(catalog.brushes);self.assertTrue(catalog.skipped)
 def test_timed_fixed_angle_ascii_whitespace_qt_conversion(self):
  import math,convert
  from stationary195 import validate_portable195
  for active in ('true','yes'):
   for fixed in ('true','yes'):
    for source,expected in ((' 12 ',12),('\t+45\r',45),(' -1 ',15),(' 361 ',1)):
     for typed in (False,True):
      with self.subTest(active=active,fixed=fixed,source=source,typed=typed),tempfile.TemporaryDirectory() as tmp:
       root=Path(tmp);params={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':active,'ShapeDynamics/fixedRotation':fixed,'ShapeDynamics/fixedAngle':'12' if typed else source,'SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'}
       raw=native194('spraybrush',params=params)
       if typed:
        node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset']);p=next(p for p in node.findall('param') if p.get('name')=='ShapeDynamics/fixedAngle');p.set('type','bytearray');p.text=base64.b64encode(source.encode()).decode();raw=png_preset(node)
       path=root/'x.kpp';path.write_bytes(raw);catalog=Catalog(root/'out');convert_krita(path,catalog)
       self.assertEqual(catalog.skipped,[]);d=catalog.brushes[0]['descriptor'];self.assertAlmostEqual(d['spray']['dynamics']['fixedAngle'],math.radians(expected));self.assertEqual(d['version'],195)
       validate_portable195(d,{k:v['size'] for k,v in catalog.assets.items()},convert.validate_portable_profile,convert.validate_portable_dynamics,raw_assets={k:(catalog.output/v['file']).read_bytes() for k,v in catalog.assets.items()})
  # e280301ff: int32 overflow is Qt toInt zero, not a rejected angle.
  for source in (' 2147483648 ',):
   with self.subTest(source=source),tempfile.TemporaryDirectory() as tmp:
    params={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':'yes','ShapeDynamics/fixedRotation':'yes','ShapeDynamics/fixedAngle':source,'SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'}
    root=Path(tmp);path=root/'overflow.kpp';path.write_bytes(native194('spraybrush',params=params));catalog=Catalog(root/'out');convert_krita(path,catalog)
    self.assertEqual(catalog.skipped,[]);self.assertEqual(catalog.brushes[0]['descriptor']['spray']['dynamics']['fixedAngle'],0)
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);raw=native194('spraybrush',params={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':'yes','ShapeDynamics/fixedRotation':'yes','ShapeDynamics/fixedAngle':'12','SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'})
   node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset']);p=next(p for p in node.findall('param') if p.get('name')=='ShapeDynamics/fixedAngle');p.set('type','bytearray');p.text=base64.b64encode(b'\v12\f').decode()
   path=root/'control.kpp';path.write_bytes(png_preset(node));catalog=Catalog(root/'out');convert_krita(path,catalog);self.assertFalse(catalog.brushes);self.assertTrue(catalog.skipped)
 def test_timed_fixed_rotation_qt_flags_and_uint16_angles(self):
  import copy,json,math,convert
  from brush_contract import finalize_identity
  for active in ('true','yes'):
   for fixed in ('yes','no',' false '):
    for angle in ('0','45','360'):
     for typed in (False,True):
      with self.subTest(active=active,fixed=fixed,angle=angle,typed=typed),tempfile.TemporaryDirectory() as tmp:
       root=Path(tmp);params={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':active,'ShapeDynamics/randomSize':'true','ShapeDynamics/fixedRotation':fixed,'ShapeDynamics/fixedAngle':angle,'SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'}
       raw=native194('spraybrush',params=params)
       if typed:
        node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset'])
        for p in node.findall('param'):
         if p.get('name') in ('ShapeDynamics/enabled','ShapeDynamics/fixedRotation','ShapeDynamics/fixedAngle'):
          p.set('type','bytearray');p.text=base64.b64encode((p.text or '').encode()).decode()
        raw=png_preset(node)
       path=root/'timed.kpp';path.write_bytes(raw);catalog=Catalog(root/'out');convert_krita(path,catalog)
       self.assertEqual(catalog.skipped,[]);d=catalog.brushes[0]['descriptor'];self.assertEqual(d['version'],195)
       self.assertAlmostEqual(d['spray']['dynamics']['fixedAngle'],math.radians(int(angle)))
       self.assertEqual(d['behavior']['strokeInput'],{'version':1,'initialDirection':'cursorHistory'})
       if angle!='0':
        old=copy.deepcopy(d);old['spray']['dynamics']['fixedAngle']=0;self.assertNotEqual(finalize_identity(old,raw)['id'],d['id'])
       env={'library':catalog.write(),'assets':{k:base64.b64encode((catalog.output/v['file']).read_bytes()).decode() for k,v in catalog.assets.items()}}
       portable=root/'own.grafetto-brushes.json';portable.write_text(json.dumps(env));restored=Catalog(root/'restored');convert.portable_bundle(portable,restored);self.assertEqual(restored.brushes,catalog.brushes)
 def test_timed_fixed_rotation_reads_native_qt_angles(self):
  import math
  base={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':'yes','ShapeDynamics/randomSize':'true','ShapeDynamics/fixedRotation':'yes','ShapeDynamics/fixedAngle':'45','SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'}
  # e280301ff: non-ASCII digits and int overflow are Qt toInt zero; aspect is independent.
  for extra,angle,aspect in (({'ShapeDynamics/fixedAngle':'١٢'},0,1),({'ShapeDynamics/fixedAngle':'2147483648'},0,1),({'Spray/aspect':'.5'},45,.5)):
   with self.subTest(extra=extra),tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);path=root/'x.kpp';path.write_bytes(native194('spraybrush',params={**base,**extra}));catalog=Catalog(root/'out');convert_krita(path,catalog)
    self.assertEqual(catalog.skipped,[]);d=catalog.brushes[0]['descriptor'];self.assertEqual(d['version'],195)
    self.assertAlmostEqual(d['spray']['dynamics']['fixedAngle'],math.radians(angle));self.assertEqual(d['spray']['aspect'],aspect);self.assertTrue(d['spray']['dynamics']['randomSize'])
 def test_timed_fixed_angle_invalid_ascii_matches_qt_zero(self):
  import copy,math,convert
  from brush_contract import finalize_identity
  for active in ('true','yes'):
   for fixed in ('true','yes'):
    for source in ('','bad','1.5','1_0','1e3','NaN','0x10'):
     for typed in (False,True):
      with self.subTest(active=active,fixed=fixed,source=source,typed=typed),tempfile.TemporaryDirectory() as tmp:
       root=Path(tmp);params={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':active,'ShapeDynamics/fixedRotation':fixed,'ShapeDynamics/fixedAngle':source,'SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'}
       raw=native194('spraybrush',params=params)
       if typed:
        node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset']);p=next(p for p in node.findall('param') if p.get('name')=='ShapeDynamics/fixedAngle');p.set('type','bytearray');p.text=base64.b64encode(source.encode()).decode();raw=png_preset(node)
       path=root/'x.kpp';path.write_bytes(raw);catalog=Catalog(root/'out');convert_krita(path,catalog)
       self.assertEqual(catalog.skipped,[]);d=catalog.brushes[0]['descriptor'];self.assertEqual(d['version'],195);self.assertEqual(d['spray']['dynamics']['fixedAngle'],0)
       from stationary195 import validate_portable195
       validate_portable195(d,{k:v['size'] for k,v in catalog.assets.items()},convert.validate_portable_profile,convert.validate_portable_dynamics,raw_assets={k:(catalog.output/v['file']).read_bytes() for k,v in catalog.assets.items()})
       if source=='1.5':
        old=copy.deepcopy(d);old['spray']['dynamics']['fixedAngle']=math.radians(1.5);self.assertNotEqual(finalize_identity(old,raw)['id'],d['id'])
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);params={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':'yes','ShapeDynamics/fixedRotation':'yes','ShapeDynamics/randomRotation':'yes','ShapeDynamics/randomRotationWeight':'.25','SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'}
   path=root/'missing.kpp';path.write_bytes(native194('spraybrush',params=params));catalog=Catalog(root/'out');convert_krita(path,catalog)
   self.assertEqual(catalog.skipped,[]);d=catalog.brushes[0]['descriptor']['spray']['dynamics'];self.assertEqual((d['fixedAngle'],d['randomAngle']),(0,.25))
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);params={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':'yes','ShapeDynamics/fixedRotation':'yes','ShapeDynamics/fixedAngle':'12','SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'}
   node=ET.fromstring(Image.open(io.BytesIO(native194('spraybrush',params=params))).info['preset']);p=next(p for p in node.findall('param') if p.get('name')=='ShapeDynamics/fixedAngle');p.set('type','bytearray');p.text=base64.b64encode(b'12\0x').decode()
   path=root/'nul.kpp';path.write_bytes(png_preset(node));catalog=Catalog(root/'out');convert_krita(path,catalog);self.assertFalse(catalog.brushes);self.assertTrue(catalog.skipped)
 def test_timed_fixed_angle_uses_quint16_without_interpolation(self):
  import copy,math,convert
  from brush_contract import finalize_identity
  for active in ('true','yes'):
   for fixed in ('true','yes'):
    for source,expected in (('-1',15),('361',1),('65537',1),('-2147483648',0)):
     for typed in (False,True):
      with self.subTest(active=active,fixed=fixed,source=source,typed=typed),tempfile.TemporaryDirectory() as tmp:
       root=Path(tmp);params={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':active,'ShapeDynamics/fixedRotation':fixed,'ShapeDynamics/fixedAngle':source,'SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'}
       raw=native194('spraybrush',params=params)
       if typed:
        node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset']);p=next(p for p in node.findall('param') if p.get('name')=='ShapeDynamics/fixedAngle');p.set('type','bytearray');p.text=base64.b64encode(source.encode()).decode();raw=png_preset(node)
       path=root/'x.kpp';path.write_bytes(raw);catalog=Catalog(root/'out');convert_krita(path,catalog)
       self.assertEqual(catalog.skipped,[]);d=catalog.brushes[0]['descriptor'];self.assertAlmostEqual(d['spray']['dynamics']['fixedAngle'],math.radians(expected));self.assertEqual(d['version'],195)
       from stationary195 import validate_portable195
       validate_portable195(d,{k:v['size'] for k,v in catalog.assets.items()},convert.validate_portable_profile,convert.validate_portable_dynamics,raw_assets={k:(catalog.output/v['file']).read_bytes() for k,v in catalog.assets.items()})
       if expected:
        old=copy.deepcopy(d);old['spray']['dynamics']['fixedAngle']=0;self.assertNotEqual(finalize_identity(old,raw)['id'],d['id'])
       if source=='-1':
        old=copy.deepcopy(d);old['spray']['dynamics']['fixedAngle']=math.radians(-1);self.assertNotEqual(finalize_identity(old,raw)['id'],d['id'])
  base={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':'yes','ShapeDynamics/fixedRotation':'yes','ShapeDynamics/fixedAngle':'-1','SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'}
  for flag,weight in (('randomRotation','randomRotationWeight'),('followCursor','followCursorWeigth'),('followDrawingAngle','followDrawingAngleWeigth')):
   with self.subTest(flag=flag),tempfile.TemporaryDirectory() as tmp:
    # f24de3dfd: Krita interpolates raw radians, so complete quint16 turns stay unreduced.
    root=Path(tmp);p=root/'turns.kpp';p.write_bytes(native194('spraybrush',params={**base,'ShapeDynamics/'+flag:'true','ShapeDynamics/'+weight:'.25'}));c=Catalog(root/'out');convert_krita(p,c);self.assertEqual(c.skipped,[])
    d=c.brushes[0]['descriptor'];self.assertEqual(d['version'],195);self.assertAlmostEqual(d['spray']['dynamics']['fixedAngle'],math.radians(65535))
 def test_timed_drawing_angle_qt_flags_capture_source_direction(self):
  import copy,json,convert
  from brush_contract import finalize_identity
  for active in ('true','yes'):
   for drawing in ('true','yes','no',' false '):
    for typed in (False,True):
     with self.subTest(active=active,drawing=drawing,typed=typed),tempfile.TemporaryDirectory() as tmp:
      root=Path(tmp);params={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':active,'ShapeDynamics/randomSize':'true','ShapeDynamics/followDrawingAngle':drawing,'ShapeDynamics/followDrawingAngleWeigth':'.25','SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'}
      raw=native194('spraybrush',params=params)
      if typed:
       node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset'])
       for p in node.findall('param'):
        if p.get('name') in ('ShapeDynamics/enabled','ShapeDynamics/followDrawingAngle','ShapeDynamics/followDrawingAngleWeigth'):
         p.set('type','bytearray');p.text=base64.b64encode((p.text or '').encode()).decode()
       raw=png_preset(node)
      path=root/'timed.kpp';path.write_bytes(raw);catalog=Catalog(root/'out');convert_krita(path,catalog)
      self.assertEqual(catalog.skipped,[]);d=catalog.brushes[0]['descriptor'];self.assertEqual(d['version'],195)
      self.assertEqual(d['spray']['dynamics']['pathAngle'],.25);self.assertEqual(d['behavior']['strokeInput'],{'version':1,'initialDirection':'cursorHistory'})
      old=copy.deepcopy(d);old['spray']['dynamics']['pathAngle']=0;self.assertNotEqual(finalize_identity(old,raw)['id'],d['id'])
      env={'library':catalog.write(),'assets':{k:base64.b64encode((catalog.output/v['file']).read_bytes()).decode() for k,v in catalog.assets.items()}}
      portable=root/'own.grafetto-brushes.json';portable.write_text(json.dumps(env));restored=Catalog(root/'restored');convert.portable_bundle(portable,restored);self.assertEqual(restored.brushes,catalog.brushes)
 def test_timed_drawing_angle_rejects_ambiguous_scope(self):
  base={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':'yes','ShapeDynamics/randomSize':'true','ShapeDynamics/followDrawingAngle':'yes','ShapeDynamics/followDrawingAngleWeigth':'.25','SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'}
  for extra in ({'ShapeDynamics/followDrawingAngleWeigth':''},{'ShapeDynamics/followDrawingAngleWeigth':'1_0'},{'ShapeDynamics/followDrawingAngleWeigth':'1e309'},{'ShapeDynamics/followDrawingAngleWeigth':'1.1'}):
   with self.subTest(extra=extra),tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);path=root/'bad.kpp';path.write_bytes(native194('spraybrush',params={**base,**extra}));catalog=Catalog(root/'out');convert_krita(path,catalog);self.assertFalse(catalog.brushes);self.assertTrue(catalog.skipped)
  # e280301ff: a non-unit aspect is read independently of the drawing-angle follower.
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);path=root/'aspect.kpp';path.write_bytes(native194('spraybrush',params={**base,'Spray/aspect':'.5'}));catalog=Catalog(root/'out');convert_krita(path,catalog)
   self.assertEqual(catalog.skipped,[]);s=catalog.brushes[0]['descriptor']['spray'];self.assertEqual((s['aspect'],s['dynamics']['pathAngle']),(.5,.25))
 def test_timed_follow_cursor_qt_flags_are_retained(self):
  import copy,json,convert
  from brush_contract import finalize_identity
  for active in ('true','yes'):
   for cursor in ('true','yes','no',' false '):
    for typed in (False,True):
     with self.subTest(active=active,cursor=cursor,typed=typed),tempfile.TemporaryDirectory() as tmp:
      root=Path(tmp);params={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':active,'ShapeDynamics/randomSize':'true','ShapeDynamics/followCursor':cursor,'ShapeDynamics/followCursorWeigth':'.25','SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'}
      raw=native194('spraybrush',params=params)
      if typed:
       node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset'])
       for p in node.findall('param'):
        if p.get('name') in ('ShapeDynamics/enabled','ShapeDynamics/followCursor','ShapeDynamics/followCursorWeigth'):
         p.set('type','bytearray');p.text=base64.b64encode((p.text or '').encode()).decode()
       raw=png_preset(node)
      path=root/'timed.kpp';path.write_bytes(raw);catalog=Catalog(root/'out');convert_krita(path,catalog)
      self.assertEqual(catalog.skipped,[]);d=catalog.brushes[0]['descriptor'];self.assertEqual(d['version'],195)
      self.assertEqual(d['spray']['dynamics']['radialAngle'],.25);self.assertTrue(d['spray']['dynamics']['randomSize'])
      old=copy.deepcopy(d);old['spray']['dynamics']['radialAngle']=0;self.assertNotEqual(finalize_identity(old,raw)['id'],d['id'])
      env={'library':catalog.write(),'assets':{k:base64.b64encode((catalog.output/v['file']).read_bytes()).decode() for k,v in catalog.assets.items()}}
      portable=root/'own.grafetto-brushes.json';portable.write_text(json.dumps(env));restored=Catalog(root/'restored');convert.portable_bundle(portable,restored);self.assertEqual(restored.brushes,catalog.brushes)
 def test_timed_follow_cursor_rejects_unconfirmed_weights(self):
  base={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':'yes','ShapeDynamics/randomSize':'true','ShapeDynamics/followCursor':'yes','SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'}
  for weight in ('','bogus','1_0','1e309','1.1'):
   with self.subTest(weight=weight),tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);path=root/'bad.kpp';path.write_bytes(native194('spraybrush',params={**base,'ShapeDynamics/followCursorWeigth':weight}));catalog=Catalog(root/'out');convert_krita(path,catalog);self.assertFalse(catalog.brushes);self.assertTrue(catalog.skipped)
 def test_timed_follow_cursor_and_random_rotation_both_survive(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);path=root/'both.kpp';path.write_bytes(native194('spraybrush',params={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':'yes','ShapeDynamics/randomSize':'true','ShapeDynamics/randomRotation':'no','ShapeDynamics/randomRotationWeight':'.5','ShapeDynamics/followCursor':'yes','ShapeDynamics/followCursorWeigth':'.25','SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'}));catalog=Catalog(root/'out');convert_krita(path,catalog)
   self.assertEqual(catalog.skipped,[]);d=catalog.brushes[0]['descriptor']['spray']['dynamics'];self.assertEqual((d['randomAngle'],d['radialAngle']),(.5,.25))
 def test_timed_random_rotation_qt_flags_are_retained(self):
  import copy,json,convert
  from brush_contract import finalize_identity
  for active in ('true','yes'):
   for rotation in ('true','yes','no',' false '):
    for typed in (False,True):
     with self.subTest(active=active,rotation=rotation,typed=typed),tempfile.TemporaryDirectory() as tmp:
      root=Path(tmp);params={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':active,'ShapeDynamics/randomSize':'true','ShapeDynamics/randomRotation':rotation,'ShapeDynamics/randomRotationWeight':'.25','SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'}
      raw=native194('spraybrush',params=params)
      if typed:
       node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset'])
       for p in node.findall('param'):
        if p.get('name') in ('ShapeDynamics/enabled','ShapeDynamics/randomRotation','ShapeDynamics/randomRotationWeight'):
         p.set('type','bytearray');p.text=base64.b64encode((p.text or '').encode()).decode()
       raw=png_preset(node)
      path=root/'timed.kpp';path.write_bytes(raw);catalog=Catalog(root/'out');convert_krita(path,catalog)
      self.assertEqual(catalog.skipped,[]);d=catalog.brushes[0]['descriptor'];self.assertEqual(d['version'],195)
      self.assertEqual(d['spray']['dynamics']['randomAngle'],.25);self.assertTrue(d['spray']['dynamics']['randomSize'])
      old=copy.deepcopy(d);old['spray']['dynamics']['randomAngle']=0;self.assertNotEqual(finalize_identity(old,raw)['id'],d['id'])
      env={'library':catalog.write(),'assets':{k:base64.b64encode((catalog.output/v['file']).read_bytes()).decode() for k,v in catalog.assets.items()}}
      portable=root/'own.grafetto-brushes.json';portable.write_text(json.dumps(env));restored=Catalog(root/'restored');convert.portable_bundle(portable,restored);self.assertEqual(restored.brushes,catalog.brushes)
 def test_timed_rotation_rejects_unconfirmed_weights(self):
  base={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':'yes','ShapeDynamics/randomSize':'true','ShapeDynamics/randomRotation':'yes','SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'}
  for weight in ('','bogus','1_0','1e309','1.1'):
   with self.subTest(weight=weight),tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);path=root/'bad.kpp';path.write_bytes(native194('spraybrush',params={**base,'ShapeDynamics/randomRotationWeight':weight}));catalog=Catalog(root/'out');convert_krita(path,catalog);self.assertFalse(catalog.brushes);self.assertTrue(catalog.skipped)
 def test_timed_modern_qt_enabled_random_size_is_retained(self):
  from stationary195 import validate_portable195
  import convert,json,copy
  from brush_contract import finalize_identity
  for value in ('yes','no',' false '):
   for typed in (False,True):
    with self.subTest(value=value,typed=typed),tempfile.TemporaryDirectory() as tmp:
     root=Path(tmp)
     raw=native194('spraybrush',params={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':value,'ShapeDynamics/randomSize':'true','SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'})
     if typed:
      node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset']);p=next(p for p in node.findall('param') if p.get('name')=='ShapeDynamics/enabled');p.set('type','bytearray');p.text=base64.b64encode(value.encode()).decode();raw=png_preset(node)
     path=root/'timed.kpp';path.write_bytes(raw);catalog=Catalog(root/'out');convert_krita(path,catalog)
     self.assertEqual(catalog.skipped,[]);d=catalog.brushes[0]['descriptor']
     self.assertEqual(d['version'],195);self.assertTrue(d['spray']['dynamics']['randomSize'])
     previous=copy.deepcopy(d);previous['spray']['dynamics']['randomSize']=False;self.assertNotEqual(finalize_identity(previous,raw)['id'],d['id'])
     self.assertEqual((d['behavior']['timing']['rate'],d['behavior']['timing']['hostRate']),(20,1))
     validate_portable195(d,{k:v['size'] for k,v in catalog.assets.items()},convert.validate_portable_profile,convert.validate_portable_dynamics,raw_assets={k:(catalog.output/v['file']).read_bytes() for k,v in catalog.assets.items()})
     portable={'library':catalog.write(),'assets':{k:base64.b64encode((catalog.output/v['file']).read_bytes()).decode() for k,v in catalog.assets.items()}}
     file=root/'timed.grafetto-brushes.json';file.write_text(json.dumps(portable));restored=Catalog(root/'restored');convert.portable_bundle(file,restored);self.assertEqual(restored.brushes,catalog.brushes)
 def test_timed_random_size_qt_scope_rejects_unreviewed_inputs(self):
  base={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':'yes','ShapeDynamics/randomSize':'true','SprayShape/enabled':'true','SprayShape/width':'6','SprayShape/height':'4','PaintOpSettings/isAirbrushing':'true'}
  for extra in ({'PaintOpSettings/rate':'1_0'},{'SprayShape/shape':'4'}):
   with self.subTest(extra=extra),tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);path=root/'bad.kpp';path.write_bytes(native194('spraybrush',params={**base,**extra}));catalog=Catalog(root/'out');convert_krita(path,catalog)
    self.assertFalse(catalog.brushes);self.assertTrue(catalog.skipped)
  def spray(extra):
   with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);path=root/'x.kpp';path.write_bytes(native194('spraybrush',params={**base,**extra}));catalog=Catalog(root/'out');convert_krita(path,catalog)
    self.assertEqual(catalog.skipped,[]);d=catalog.brushes[0]['descriptor'];self.assertEqual(d['version'],195);self.assertTrue(d['spray']['dynamics']['randomSize']);return d
  # e280301ff: native getInt/getDouble/getBool reads with Qt zero defaults.
  self.assertEqual(spray({'Spray/diameter':'1.5'})['spray']['diameter'],0)
  self.assertEqual(spray({'SprayShape/width':'1_0'})['spray']['particle']['width'],0)
  self.assertEqual(spray({'Spray/useDensity':'yes'})['spray']['density'],0)
  self.assertEqual(spray({'ShapeDynamics/randomRotation':'true'})['spray']['dynamics']['randomAngle'],0)
  yes=spray({'PressureSize':'yes'});true=spray({'PressureSize':'true'});yes.pop('id');true.pop('id');self.assertEqual(yes,true)
 def test_typed_shape_dynamics_version_reaches_correct_namespace(self):
  for version,expected in (('2.2',False),('2.3',True),('3',True),('',True)):
   for timed in (False,True):
    with self.subTest(version=version,timed=timed),tempfile.TemporaryDirectory() as tmp:
     raw=native194('spraybrush',params={'ShapeDynamicsVersion':version,'ShapeDynamics/enabled':'true','ShapeDynamics/randomSize':'true','SprayShape/randomSize':'false','PaintOpSettings/isAirbrushing':'true' if timed else 'false'})
     node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset'])
     p=next(p for p in node.findall('param') if p.get('name')=='ShapeDynamicsVersion')
     p.set('type','bytearray');p.text=base64.b64encode(version.encode()).decode()
     path=Path(tmp)/'version.kpp';path.write_bytes(png_preset(node));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
     self.assertEqual(c.skipped,[])
     self.assertEqual(c.brushes[0]['descriptor']['spray']['dynamics']['randomSize'],expected)
 def test_modern_other_version_qt_enabled_and_timed_guard(self):
  import convert
  for value,expected in [('yes',True),('no',True),(' false ',True),('false',False)]:
   for typed in (False,True):
    for timed in (False,True):
     with self.subTest(value=value,typed=typed,timed=timed),tempfile.TemporaryDirectory() as tmp:
      raw=native194('spraybrush',params={'ShapeDynamicsVersion':'3','ShapeDynamics/enabled':value,'ShapeDynamics/randomSize':'true','PaintOpSettings/isAirbrushing':'true' if timed else 'false'})
      if typed:
       node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset'])
       p=next(p for p in node.findall('param') if p.get('name')=='ShapeDynamics/enabled')
       p.set('type','bytearray');p.text=base64.b64encode(value.encode()).decode();raw=png_preset(node)
      path=Path(tmp)/'x.kpp';path.write_bytes(raw);c=Catalog(Path(tmp)/'out');convert_krita(path,c)
      # e280301ff: timed records read the same Qt enabled flag.
      self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor']
      self.assertEqual(d['spray']['dynamics']['randomSize'],expected)
      if timed:self.assertEqual(d['version'],195)
      else:convert.validate_portable_profile(d)
 def test_qt_flags_preserve_random_size_only(self):
  for value,expected in [('true',True),('yes',True),('no',True),('YES',True),(' false ',True),('false',False),('0',False),('',False)]:
   for typed in (False,True):
    with self.subTest(value=value,typed=typed),tempfile.TemporaryDirectory() as tmp:
     raw=native194('spraybrush',params={'ShapeDynamicsVersion':'2.3','ShapeDynamics/enabled':value,'ShapeDynamics/randomSize':'true'})
     if typed:
      node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset']);p=next(p for p in node.findall('param') if p.get('name')=='ShapeDynamics/enabled')
      p.set('type','bytearray');p.text=base64.b64encode(value.encode()).decode();raw=png_preset(node)
     path=Path(tmp)/'x.kpp';path.write_bytes(raw);c=Catalog(Path(tmp)/'out');convert_krita(path,c)
     self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['spray']['dynamics']['randomSize'],expected)
 def test_new_enabled_allows_fixed_rotation(self):
  import math
  for enabled in ('yes','no','YES',' false '):
   for typed in (False,True):
    with self.subTest(enabled=enabled,typed=typed),tempfile.TemporaryDirectory() as tmp:
     raw=native194('spraybrush',params={'ShapeDynamicsVersion':'2.3','ShapeDynamics/enabled':enabled,'ShapeDynamics/randomSize':'true','ShapeDynamics/fixedRotation':'yes','ShapeDynamics/fixedAngle':'45'})
     if typed:
      node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset'])
      for p in node.findall('param'):
       if p.get('name') in ('ShapeDynamics/enabled','ShapeDynamics/fixedRotation','ShapeDynamics/fixedAngle'):
        p.set('type','bytearray');p.text=base64.b64encode((p.text or '').encode()).decode()
      raw=png_preset(node)
     path=Path(tmp)/'x.kpp';path.write_bytes(raw);c=Catalog(Path(tmp)/'out');convert_krita(path,c)
     self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor']['spray']['dynamics']
     self.assertTrue(d['randomSize']);self.assertAlmostEqual(d['fixedAngle'],math.pi/4)
 def test_new_enabled_requires_valid_random_rotation_weight(self):
  for enabled in ('yes','no'):
   for rotation in ('true','yes'):
    for weight in (None,'bad','.25'):
     with self.subTest(enabled=enabled,rotation=rotation,weight=weight),tempfile.TemporaryDirectory() as tmp:
      params={'ShapeDynamicsVersion':'2.3','ShapeDynamics/enabled':enabled,'ShapeDynamics/randomRotation':rotation}
      if weight is not None:params['ShapeDynamics/randomRotationWeight']=weight
      path=Path(tmp)/'x.kpp';path.write_bytes(native194('spraybrush',params=params));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
      if weight in (None,'.25'):self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['spray']['dynamics']['randomAngle'],0 if weight is None else .25)
      else:self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
 def test_new_enabled_requires_valid_follow_cursor_weight(self):
  for enabled in ('yes','no'):
   for follow in ('true','yes'):
    for weight in (None,'bad','.25'):
     with self.subTest(enabled=enabled,follow=follow,weight=weight),tempfile.TemporaryDirectory() as tmp:
      params={'ShapeDynamicsVersion':'2.3','ShapeDynamics/enabled':enabled,'ShapeDynamics/followCursor':follow}
      if weight is not None:params['ShapeDynamics/followCursorWeigth']=weight
      path=Path(tmp)/'x.kpp';path.write_bytes(native194('spraybrush',params=params));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
      if weight in (None,'.25'):self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['spray']['dynamics']['radialAngle'],0 if weight is None else .25)
      else:self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
 def test_new_enabled_requires_valid_follow_angle_weight(self):
  for enabled in ('yes','no'):
   for follow in ('true','yes'):
    for weight in (None,'bad','.25'):
     with self.subTest(enabled=enabled,follow=follow,weight=weight),tempfile.TemporaryDirectory() as tmp:
      params={'ShapeDynamicsVersion':'2.3','ShapeDynamics/enabled':enabled,'ShapeDynamics/followDrawingAngle':follow}
      if weight is not None:params['ShapeDynamics/followDrawingAngleWeigth']=weight
      path=Path(tmp)/'x.kpp';path.write_bytes(native194('spraybrush',params=params));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
      if weight in (None,'.25'):self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['spray']['dynamics']['pathAngle'],0 if weight is None else .25)
      else:self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
 def test_new_enabled_follow_angle_without_weight_is_zero(self):
  for flag in ('followDrawingAngle',):
   with self.subTest(flag=flag),tempfile.TemporaryDirectory() as tmp:
    raw=native194('spraybrush',params={'ShapeDynamicsVersion':'2.3','ShapeDynamics/enabled':'yes','ShapeDynamics/'+flag:'true'})
    path=Path(tmp)/'x.kpp';path.write_bytes(raw);c=Catalog(Path(tmp)/'out');convert_krita(path,c)
    self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['spray']['dynamics']['pathAngle'],0)
