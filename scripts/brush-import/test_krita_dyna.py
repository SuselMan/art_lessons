import base64,copy,json,tempfile,unittest
from pathlib import Path
from PIL import Image,PngImagePlugin
from brush_contract import Catalog
from krita_import import convert_krita
from convert import portable_bundle

class DynaImport(unittest.TestCase):
 def test_fractional_circle_action_is_truncated(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   for action,accepted in (('0',True),('.5',True),('.999',True),('1',True),('2',True),('3.9',True),('4',False),('NaN',False),('-1',False)):
    with self.subTest(action=action):
     info=PngImagePlugin.PngInfo();info.add_text('version','5.0');info.add_text('preset','<Preset name="Dyna" paintopid="dynabrush"><param name="PaintOpAction">1</param><param name="Dyna/diameter">3</param><param name="Dyna/action">'+action+'</param></Preset>')
     path=root/(action+'.kpp');Image.new('RGB',(2,2)).save(path,format='PNG',pnginfo=info)
     catalog=Catalog(root/('out-'+action));convert_krita(path,catalog)
     if accepted:self.assertFalse(catalog.skipped);self.assertTrue(catalog.brushes)
     else:self.assertFalse(catalog.brushes);self.assertTrue(catalog.skipped)

 def test_diameter_uses_qt_integer_then_quint16(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   for index,(text,typed,expected) in enumerate((('3',False,3),('3.0',False,0),('65539',False,3),('3',True,3),('3.0',True,0),('3\0ignored',True,3))):
    with self.subTest(text=text,typed=typed):
     value=base64.b64encode(text.encode()).decode() if typed else text
     attr=' type="bytearray"' if typed else ''
     info=PngImagePlugin.PngInfo();info.add_text('version','5.0');info.add_text('preset','<Preset name="Dyna" paintopid="dynabrush"><param name="PaintOpAction">1</param><param name="Dyna/diameter"'+attr+'>'+value+'</param></Preset>')
     path=root/(str(index)+'.kpp');Image.new('RGB',(2,2)).save(path,format='PNG',pnginfo=info)
     catalog=Catalog(root/('out-'+str(index)));convert_krita(path,catalog)
     if expected is None:self.assertFalse(catalog.brushes);self.assertTrue(catalog.skipped)
     else:self.assertFalse(catalog.skipped);self.assertEqual(catalog.brushes[0]['descriptor']['dyna']['diameter'],expected)

 def test_unsupported_qt_boolean_flags_are_not_silently_discarded(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   for key in ('EraserMode','Dyna/enableLine'):
    for value in ('false','0','no','yes'):
     with self.subTest(key=key,value=value):
      info=PngImagePlugin.PngInfo();info.add_text('version','5.0');info.add_text('preset','<Preset name="Dyna" paintopid="dynabrush"><param name="PaintOpAction">1</param><param name="Dyna/diameter">3</param><param name="'+key+'">'+value+'</param></Preset>')
      path=root/(key.replace('/','-')+'-'+value+'.kpp');Image.new('RGB',(2,2)).save(path,format='PNG',pnginfo=info)
      catalog=Catalog(root/('out-'+key.replace('/','-')+'-'+value));convert_krita(path,catalog)
      self.assertTrue(catalog.brushes);self.assertFalse(catalog.skipped)
      descriptor=catalog.brushes[0]['descriptor']
      if key=='Dyna/enableLine' and value not in ('false','0'):self.assertTrue(descriptor['dyna']['enableLine'])
      if key=='EraserMode':
       # 76e1ef73f imports DynaDraw erasing; Qt reads yes/no as true.
       if value in ('false','0'):self.assertNotIn('erase',descriptor['behavior'])
       else:self.assertIs(descriptor['behavior']['erase'],True)

 def test_missing_diameter_does_not_become_visible_circle(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   for diameter in (None,'0','1','2','3'):
    with self.subTest(diameter=diameter):
     node='' if diameter is None else '<param name="Dyna/diameter">'+diameter+'</param>'
     info=PngImagePlugin.PngInfo();info.add_text('version','5.0');info.add_text('preset','<Preset name="Dyna" paintopid="dynabrush"><param name="PaintOpAction">1</param>'+node+'</Preset>')
     path=root/('diameter-'+str(diameter)+'.kpp');Image.new('RGB',(2,2)).save(path,format='PNG',pnginfo=info)
     catalog=Catalog(root/('out-'+str(diameter)));convert_krita(path,catalog)
     self.assertFalse(catalog.skipped);row=catalog.brushes[0]
     self.assertEqual(row['descriptor']['dyna']['diameter'],int(diameter) if diameter is not None else 0)
     self.assertEqual(row['sourceDefaults']['sizePx'],max(.01,int(diameter)) if diameter is not None else .01)
     envelope={'library':catalog.write(),'assets':{}};portable=root/('portable-'+str(diameter)+'.json');portable.write_text(json.dumps(envelope));reopened=Catalog(root/('reopen-'+str(diameter)));portable_bundle(portable,reopened);self.assertEqual(reopened.brushes,[row])

 def test_native_two_circles_uses_only_historical_spelling(self):
  cases=[('',False),('<param name="Dyna/useTwoCirles">false</param>',False),('<param name="Dyna/useTwoCirles">true</param>',True),('<param name="Dyna/useTwoCirles">no</param>',True),('<param name="Dyna/useTwoCircles">false</param>',False),('<param name="Dyna/useTwoCircles">true</param>',False),('<param name="Dyna/useTwoCirles">true</param><param name="Dyna/useTwoCircles">false</param>',True),('<param name="Dyna/useTwoCirles">false</param><param name="Dyna/useTwoCircles">true</param>',False)]
  cases.extend([('<param name="Dyna/useTwoCirles" type="bytearray">/w==</param>',True),
                ('<param name="Dyna/useTwoCirles" type="bytearray">/w==</param><param name="Dyna/useTwoCirles" type="string">false</param>',False)])
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   for i,(fields,two) in enumerate(cases):
    with self.subTest(fields=fields):
     path=root/f'{i}.kpp';p=PngImagePlugin.PngInfo();p.add_text('version','5.0');p.add_text('preset','<Preset name="Dyna" paintopid="dynabrush"><param name="PaintOpAction">1</param><param name="Dyna/action">0</param><param name="Dyna/diameter">3</param>'+fields+'</Preset>');Image.new('RGB',(2,2)).save(path,format='PNG',pnginfo=p)
     c=Catalog(root/f'out{i}');convert_krita(path,c)
     self.assertFalse(c.skipped);self.assertTrue(c.brushes)
     dyna=c.brushes[0]['descriptor']['dyna']
     self.assertEqual(dyna['version'],3)
     self.assertEqual(dyna.get('twoCircles',False),two)

 def test_circle_roundtrip_and_rejected_action(self):
  with tempfile.TemporaryDirectory()as tmp:
   root=Path(tmp);path=root/'own.kpp'
   def write(action):
    p=PngImagePlugin.PngInfo();p.add_text('version','5.0');p.add_text('preset','<Preset name="Dyna" paintopid="dynabrush"><param name="PaintOpAction">1</param><param name="Dyna/action">'+action+'</param><param name="Dyna/diameter">3</param><param name="Dyna/drag">0.65</param><param name="Dyna/mass">0</param></Preset>');Image.new('RGB',(2,2)).save(path,format='PNG',pnginfo=p)
   write('0');c=Catalog(root/'native');convert_krita(path,c);self.assertFalse(c.skipped);self.assertEqual(c.brushes[0]['descriptor']['version'],278)
   env={'library':c.write(),'assets':{}};f=root/'portable.json';f.write_text(json.dumps(env));out=Catalog(root/'out');portable_bundle(f,out);self.assertEqual(out.brushes,c.brushes)
   bad=copy.deepcopy(env);bad['library']['brushes'][0]['descriptor']['dyna']['diameter']=1001;f.write_text(json.dumps(bad))
   with self.assertRaises(ValueError):portable_bundle(f,Catalog(root/'bad'))
   write('4');rejected=Catalog(root/'rejected');convert_krita(path,rejected);self.assertTrue(rejected.skipped);self.assertFalse(rejected.brushes)

 def test_native_painting_mode_defaults_to_wash(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   for action in (None,'1',' +01 ','2','0','3','garbage'):
    with self.subTest(action=action):
     node='' if action is None else '<param name="PaintOpAction">'+action+'</param>'
     info=PngImagePlugin.PngInfo();info.add_text('version','5.0');info.add_text('preset','<Preset name="Dyna" paintopid="dynabrush"><param name="Dyna/action">0</param><param name="Dyna/diameter">3</param>'+node+'</Preset>')
     path=root/('mode-'+str(action)+'.kpp');Image.new('RGB',(2,2)).save(path,format='PNG',pnginfo=info)
     catalog=Catalog(root/('out-'+str(action)));convert_krita(path,catalog)
     if action in ('1',' +01 '):
      self.assertEqual(catalog.skipped,[]);self.assertEqual(catalog.brushes[0]['descriptor']['behavior']['rendering']['accumulation'],'directOver')
     else:
      self.assertEqual(catalog.skipped,[])
      d=catalog.brushes[0]['descriptor'];self.assertEqual((d['version'],d['dyna']['version'],d['behavior']['rendering']['accumulation']),(278,3,'alphaDarken'))
      if action is None:
       portable=root/'wash.json';portable.write_text(json.dumps({'library':catalog.write(),'assets':{}}))
       reopened=Catalog(root/'wash-reopened');portable_bundle(portable,reopened)
       self.assertEqual(reopened.brushes,catalog.brushes)
