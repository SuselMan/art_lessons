import unittest,tempfile,copy,json,subprocess,io,base64
from pathlib import Path
from PIL import Image
from test_krita import kpp
import test_dual_mask168
from krita_import import preset
from brush_contract import Catalog,finalize_identity
from convert import portable_bundle
BUILDUP_MASK_872='#872 line 138: Krita never paints the masking brush in Build-up, so this historical Build-up dual scope is unreachable'
PIN='801fef21bdf5f93ca936330482ee52a4bc65d49c'
def compare_pressure_transition(test,old,new,raw,old_catalog,new_catalog,old_size=None):
 # This old importer file uses current dependencies, not a full old checkout.
 # Check the entire descriptor after enumerating source-supported changes.
 expected=copy.deepcopy(old);actual=copy.deepcopy(new)
 for a,b in ((expected['descriptor'],actual['descriptor']),(expected['descriptor']['behavior']['dual']['brush'],actual['descriptor']['behavior']['dual']['brush'])):
  for key in ('opacityByPressure','flowByPressure'):
   test.assertEqual(a[key],[[0,1],[1,1]]);test.assertEqual(b[key],[[0,0],[1,1]]);a[key]=b[key]
  test.assertNotEqual(a['id'],b['id']);a['id']=b['id']
 test.assertEqual(finalize_identity(copy.deepcopy(actual['descriptor']),raw)['id'],actual['descriptor']['id'])
 if old_size is not None:
  test.assertEqual(expected['sourceDefaults']['sizePx'],old_size);test.assertEqual(actual['sourceDefaults']['sizePx'],old_size*2);expected['sourceDefaults']['sizePx']=old_size*2
 features={'OpacityCurve','FlowCurve','masking.OpacityCurve','masking.FlowCurve'}
 notes=[n for n in actual['compatibility'] if n['feature'] in features];test.assertEqual({n['feature'] for n in notes},features);test.assertTrue(all(n['status']=='approximate' for n in notes))
 actual['compatibility']=[n for n in actual['compatibility'] if n['feature'] not in features]
 notes=[n for n in actual['warnings'] if n.split(':',1)[0] in features];test.assertEqual({n.split(':',1)[0] for n in notes},features)
 actual['warnings']=[n for n in actual['warnings'] if n.split(':',1)[0] not in features]
 test.assertEqual(actual,expected);test.assertEqual(old_catalog.assets,new_catalog.assets)
 for asset in old_catalog.assets:
  test.assertEqual((old_catalog.output/old_catalog.assets[asset]['file']).read_bytes(),(new_catalog.output/new_catalog.assets[asset]['file']).read_bytes())
 for record,catalog in ((old,old_catalog),(new,new_catalog)):
  catalog.brushes.append(record);lib=catalog.write();env={'library':lib,'assets':{aid:base64.b64encode((catalog.output/a['file']).read_bytes()).decode() for aid,a in catalog.assets.items()}}
  path=catalog.output.parent/(catalog.output.name+'.json');path.write_text(json.dumps(env));out=Catalog(catalog.output.parent/(catalog.output.name+'-portable'));portable_bundle(path,out);test.assertEqual(out.brushes,[record]);test.assertEqual(out.assets,catalog.assets)
class DualMask170Tests(unittest.TestCase):
 def raw(self,mode='hard_mix_photoshop',extra='',bitmap=False):
  definition='<Brush type="png_brush" filename="tip.png" brushApplication="0"/>'if bitmap else None
  return kpp(definition,resources='<param name="PressureSize">true</param><param name="PaintOpAction">2</param><param name="MaskingBrush/Enabled">true</param><param name="MaskingBrush/MaskingCompositeOp">'+mode+'</param><param name="MaskingBrush/Preset/brush_definition"><![CDATA[<Brush type="auto_brush" spacing="0.2" angle="0"><MaskGenerator type="circle" ratio="1" hfade="1" vfade="1"/></Brush>]]></param>'+extra)
 @unittest.skip(BUILDUP_MASK_872)
 def test_native_auto_bitmap_and_portable_closed_before_outputs(self):
  for bitmap in(False,True):
   with self.subTest(bitmap=bitmap),tempfile.TemporaryDirectory()as tmp:
    root=Path(tmp);buf=io.BytesIO();Image.new('RGBA',(2,2),(255,255,255,128)).save(buf,format='PNG');c=Catalog(root/'src');b=preset(self.raw(bitmap=bitmap),'own170.kpp',c,{'tip.png':buf.getvalue()});d=b['descriptor'];self.assertEqual(d['version'],170);self.assertEqual(d['behavior']['dual']['blendMode'],'hardMixPhotoshopAlpha');self.assertEqual(d['behavior']['dual']['sampling'],'independent');self.assertNotEqual(d['sizeByPressure'],[[0,1],[1,1]]);self.assertTrue(any(n['feature']=='masking.alphaHardMixPhotoshop170'and n['status']=='supported'for n in b['compatibility']));c.brushes.append(b)
    env={'library':c.write(),'assets':{aid:base64.b64encode((c.output/a['file']).read_bytes()).decode()for aid,a in c.assets.items()}};path=root/'portable.json';path.write_text(json.dumps(env));out=Catalog(root/'good');portable_bundle(path,out);self.assertEqual(out.brushes,[b]);self.assertEqual(out.assets,c.assets)
    for mode in('version','erase','timer','inline','array','nested','childRGB','rootWash'):
     bad=copy.deepcopy(env);v=bad['library']['brushes'][0]['descriptor']
     if mode=='version':v['version']=168
     elif mode=='erase':v['behavior']['erase']=True
     elif mode=='timer':v['behavior']['timing']={'version':1,'rate':20,'ignoreDistanceSpacing':False}
     elif mode=='inline':v['behavior']['dual']['sampling']='inline'
     elif mode=='array':v['behavior']['modulations']={'size':[{'control':['pressure'],'minimum':0,'jitter':0,'curve':[[0,0],[1,1]]}]}
     elif mode=='nested':v['behavior']['dual']['brush']['behavior']['dual']=copy.deepcopy(v['behavior']['dual'])
     elif mode=='rootWash':v['behavior']['rendering']['accumulation']='alphaDarken'
     else:v['behavior']['dual']['brush']['tip']['color']={'planes':['asset:'+'a'*64]*3}
     path.write_text(json.dumps(bad));dest=Catalog(root/mode)
     with self.assertRaises(ValueError,msg=mode):portable_bundle(path,dest)
     self.assertFalse(dest.brushes);self.assertFalse(dest.assets);self.assertEqual(list(dest.output.iterdir()),[])
 def test_native_outside_closed_pair_rejected(self):
  with tempfile.TemporaryDirectory()as tmp,self.assertRaises(ValueError):preset(self.raw(extra='<param name="MaskingBrush/Preset/PaintOpSettings/isAirbrushing">true</param>'),'outside.kpp',Catalog(Path(tmp)/'out'),{})
 def test_native190_expanded_pair_options(self):
  cases=[('erase','<param name="Krita/erase">true</param>'),('timer','<param name="PaintOpSettings/isAirbrushing">true</param>'),('alias','<param name="AirbrushOption/isAirbrushing">true</param>'),('hue','<param name="Pressureh">true</param><param name="hSensor"><![CDATA[<params id="pressure"/>]]></param>')]
  for case,extra in cases:
   with self.subTest(case=case),tempfile.TemporaryDirectory()as tmp:
    root=Path(tmp);c=Catalog(root/'native');b=preset(self.raw(extra=extra),'outside.kpp',c,{});c.brushes.append(b);d=b['descriptor'];self.assertEqual(d['version'],190);self.assertEqual(d['behavior']['dual']['blendMode'],'hardMixPhotoshopAlpha')
    if case=='erase':self.assertIs(d['behavior']['erase'],True)
    elif case=='timer':self.assertEqual(d['behavior']['timing'],{'version':1,'rate':20.0,'ignoreDistanceSpacing':False})
    elif case=='alias':
     self.assertNotIn('timing',d['behavior']);self.assertTrue(any(x['feature']=='airbrush' and 'Legacy alias does not enable timed painting' in x['detail'] for x in b['compatibility']))
    else:self.assertEqual(d['behavior']['colorAdjustment']['hue']['control'],'pressure')
    lib=c.write();env={'library':lib,'assets':{aid:base64.b64encode((c.output/a['file']).read_bytes()).decode() for aid,a in c.assets.items()}};p=root/'portable.json';p.write_text(json.dumps(env));out=Catalog(root/'out');portable_bundle(p,out);self.assertEqual(out.brushes,[b]);self.assertEqual(out.assets,c.assets)
 @unittest.skip(BUILDUP_MASK_872)
 def test_oldfive_and168_whole_records_equal_pinned_producer(self):
  ns={'__name__':'pinned_baseline'};src=subprocess.check_output(['git','show',PIN+':scripts/brush-import/krita_import.py']);exec(compile(src,'pinned-krita.py','exec'),ns)
  for mode in('multiply','subtract','darken','overlay','linear_dodge','hard_mix_softer_photoshop'):
   raw=test_dual_mask168.DualMask168Tests().raw(mode)
   with tempfile.TemporaryDirectory()as tmp:
    old_catalog=Catalog(Path(tmp)/'old');new_catalog=Catalog(Path(tmp)/'new');new=preset(raw,'own.kpp',new_catalog,{});old=ns['preset'](raw,'own.kpp',old_catalog,{});compare_pressure_transition(self,old,new,raw,old_catalog,new_catalog)
 @unittest.skip(BUILDUP_MASK_872)
 def test_old151_whole_record_equal_pinned_producer(self):
  ns={'__name__':'pinned_baseline'};src=subprocess.check_output(['git','show',PIN+':scripts/brush-import/krita_import.py']);exec(compile(src,'pinned-krita.py','exec'),ns)
  buf=io.BytesIO();im=Image.new('RGBA',(2,2));im.putdata([(200,100,50,128),(10,20,30,255),(255,0,0,0),(100,150,200,64)]);im.save(buf,format='PNG');raw=kpp('<Brush type="png_brush" filename="tip.png" brushApplication="1"/>',resources='<param name="MaskingBrush/Enabled">true</param><param name="MaskingBrush/MaskingCompositeOp">multiply</param><param name="MaskingBrush/Preset/brush_definition"><![CDATA[<Brush type="auto_brush"><MaskGenerator type="circle" ratio="1" hfade="1" vfade="1"/></Brush>]]></param>')
  with tempfile.TemporaryDirectory()as tmp:
   new_catalog=Catalog(Path(tmp)/'new');old_catalog=Catalog(Path(tmp)/'old');a=preset(raw,'own151.kpp',new_catalog,{'tip.png':buf.getvalue()});b=ns['preset'](raw,'own151.kpp',old_catalog,{'tip.png':buf.getvalue()});compare_pressure_transition(self,b,a,raw,old_catalog,new_catalog,old_size=2);self.assertEqual(a['descriptor']['version'],151)
if __name__=='__main__':unittest.main()
