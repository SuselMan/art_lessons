import unittest,tempfile,copy,json,base64
from pathlib import Path
from test_krita import kpp
from krita_import import convert_krita
from smudge_record_test_helpers import assert_old_portable_and_new_import
import convert
class LegacyArithmetic175Tests(unittest.TestCase):
 def test_native_both_modes_preserve_legacy_rates_and_portable_closed_scope(self):
  for composite in('add','subtract'):
   mode=0
   with self.subTest(mode=composite),tempfile.TemporaryDirectory()as tmp:
    root=Path(tmp);p=root/'Own.kpp';p.write_bytes(kpp(engine='colorsmudge',mode=composite,resources='<param name="SmudgeRateUseNewEngine">false</param><param name="PressureSmudgeRate">true</param><param name="SmudgeRateValue">0.5</param><param name="SmudgeRateMode">'+str(mode)+'</param><param name="PressureColorRate">true</param><param name="ColorRateValue">1</param><param name="PressureSize">true</param>'));out=convert.Catalog(root/'native');convert_krita(p,out,{});self.assertEqual(out.skipped,[]);d=out.brushes[0]['descriptor'];m=d['mixer'];self.assertEqual(d['version'],175);self.assertEqual(m['source'],'previousCanvas');self.assertNotIn('algorithm',m);self.assertEqual(m['foreground']['rate'],.5);self.assertEqual(m['colorRateComposite'],composite);self.assertEqual(d['behavior']['rendering']['blendMode'],'normal');self.assertNotEqual(d['sizeByPressure'],[[0,1],[1,1]])
    env={'library':out.write(),'assets':{aid:base64.b64encode((out.output/a['file']).read_bytes()).decode()for aid,a in out.assets.items()}};path=root/'own.grafetto-brushes.json';path.write_text(json.dumps(env));good=convert.Catalog(root/'portable');convert.portable_bundle(path,good);self.assertEqual(good.brushes,out.brushes)
    for key in('old','modern','projection','dulling','erase','dual','texture','timer','malformedControl','finalBlend'):
     bad=copy.deepcopy(env);b=bad['library']['brushes'][0]['descriptor']
     if key=='old':b['version']=174
     elif key=='modern':b['mixer']['algorithm']='krita-mask'
     elif key=='projection':b['mixer']['source']='projectionCanvas'
     elif key=='dulling':b['mixer']['sampling']={'mode':'adaptiveMean','radius':0}
     elif key=='erase':b['behavior']['erase']=True
     elif key=='dual':b['behavior']['dual']={}
     elif key=='texture':b['texture']={}
     elif key=='timer':b['behavior']['timing']={}
     elif key=='malformedControl':b['behavior']['modulations']={'size':[{'control':['pressure'],'minimum':0,'jitter':0}]}
     else:b['behavior']['rendering']['blendMode']='overlay'
     path.write_text(json.dumps(bad));dest=convert.Catalog(root/key)
     with self.subTest(key=key),self.assertRaises(ValueError):convert.portable_bundle(path,dest)
     self.assertEqual(dest.brushes,[]);self.assertEqual(dest.assets,{});self.assertEqual(list(dest.output.iterdir()),[])

 def test_native_combinations_promote_and_preserve_timer_contract(self):
  for extra in('<param name="SmudgeRateMode">1</param>','<param name="MergedPaint">true</param>','<param name="PressureGradient">true</param>','<param name="PaintOpSettings/isAirbrushing">true</param>','<param name="AirbrushOption/isAirbrushing">true</param>'):
   with self.subTest(extra=extra),tempfile.TemporaryDirectory()as tmp:
    r=Path(tmp);p=r/'bad.kpp';p.write_bytes(kpp(engine='colorsmudge',mode='add',resources='<param name="SmudgeRateUseNewEngine">false</param><param name="PressureSmudgeRate">true</param><param name="SmudgeRateValue">.5</param><param name="PressureColorRate">true</param><param name="ColorRateValue">1</param>'+extra));out=convert.Catalog(r/'out')
    convert_krita(p,out,{})
    if 'PaintOpSettings/isAirbrushing' in extra:
     self.assertEqual(out.skipped,[]);self.assertEqual(len(out.brushes),1);d=out.brushes[0]['descriptor'];self.assertEqual(d['version'],195);self.assertEqual(d['behavior']['timing']['version'],2);self.assertEqual(d['behavior']['timing']['rate'],20);self.assertEqual(d['behavior']['timing']['hostRate'],1);self.assertEqual(d['mixer']['colorRateComposite'],'add')
     lib=out.write();env={'library':lib,'assets':{aid:base64.b64encode((out.output/a['file']).read_bytes()).decode() for aid,a in out.assets.items()}};path=r/'timer.json';path.write_text(json.dumps(env));portable=convert.Catalog(r/'portable');convert.portable_bundle(path,portable);self.assertEqual(portable.brushes,out.brushes);self.assertEqual(portable.assets,out.assets)
    elif 'isAirbrushing'in extra:
     self.assertEqual(out.brushes,[]);self.assertEqual(out.assets,{});self.assertEqual(len(out.skipped),1);self.assertIn('Arithmetic175',str(out.skipped[0]))
    else:
     self.assertEqual(out.skipped,[]);self.assertEqual(len(out.brushes),1);d=out.brushes[0]['descriptor'];self.assertIn(d['version'],(178,193))
     if d['version']==193:
      from color_smudge193 import scope193
      self.assertTrue(scope193(d))

 def test_historical_records_portable_and_public_import_expected_changes(self):
  import hashlib
  expected=json.loads((Path(__file__).parent/'fixtures/legacy_foreground_pre175.json').read_text())
  for mode in('normal','multiply','screen','overlay','darken','lighten'):
   for alpha in('true','false'):
    with self.subTest(mode=mode,smearAlpha=alpha),tempfile.TemporaryDirectory()as tmp:
     r=Path(tmp);p=r/'Own.kpp';p.write_bytes(kpp(engine='colorsmudge',mode=mode,resources='<param name="SmudgeRateUseNewEngine">false</param><param name="PressureSmudgeRate">true</param><param name="SmudgeRateValue">0.5</param><param name="SmudgeRateSmearAlpha">'+alpha+'</param><param name="PressureColorRate">true</param><param name="ColorRateValue">1</param><param name="PressureSize">true</param>'));out=convert.Catalog(r/'out');convert_krita(p,out,{})
     actual={'brushes':out.brushes,'assets':out.assets,'rawCAS':{aid:hashlib.sha256((out.output/a['file']).read_bytes()).hexdigest()for aid,a in out.assets.items()}}
     assert_old_portable_and_new_import(self,expected[mode+'/'+alpha],actual,p.read_bytes(),r,'175',mode+'/'+alpha)

 def test_genuine_bitmap_alpha_mask_cas_and_portable_resources(self):
  import io
  from PIL import Image
  for mode in('add','subtract'):
   with self.subTest(mode=mode),tempfile.TemporaryDirectory()as tmp:
    r=Path(tmp);image=Image.new('RGBA',(2,2));image.putdata([(0,0,0,a)for a in(255,0,64,128)]);raw=io.BytesIO();image.save(raw,format='PNG');p=r/'Bitmap.kpp'
    p.write_bytes(kpp('<Brush type="png_brush" filename="tip.png" brushApplication="0"/>',engine='colorsmudge',mode=mode,resources='<param name="SmudgeRateUseNewEngine">false</param><param name="PressureSmudgeRate">true</param><param name="SmudgeRateValue">.5</param><param name="PressureColorRate">true</param><param name="ColorRateValue">1</param>'));out=convert.Catalog(r/'native');convert_krita(p,out,{'tip.png':raw.getvalue()});self.assertEqual(out.skipped,[]);d=out.brushes[0]['descriptor'];self.assertEqual(d['version'],193);self.assertEqual(d['tip']['sourceGeometry'],{'version':1,'width':2,'height':2});self.assertEqual(d['tip']['kind'],'bitmap');aid=d['tip']['mask'];self.assertEqual((out.output/out.assets[aid]['file']).read_bytes(),bytes([255,0,64,128]))
    env={'library':out.write(),'assets':{a:base64.b64encode((out.output/v['file']).read_bytes()).decode()for a,v in out.assets.items()}};path=r/'bitmap.grafetto-brushes.json';path.write_text(json.dumps(env));dest=convert.Catalog(r/'portable');convert.portable_bundle(path,dest);self.assertEqual(dest.brushes,out.brushes);self.assertEqual(dest.assets,out.assets)

 def test_linear_dodge_is_same_add_algorithm_without_source_identity_rewrite(self):
  descriptor=[];inputs=[]
  for mode in('add','linear_dodge'):
   with tempfile.TemporaryDirectory()as tmp:
    r=Path(tmp);p=r/'Own.kpp';data=kpp(engine='colorsmudge',mode=mode,resources='<param name="SmudgeRateUseNewEngine">false</param><param name="PressureSmudgeRate">true</param><param name="SmudgeRateValue">.5</param><param name="PressureColorRate">true</param><param name="ColorRateValue">1</param>');p.write_bytes(data);before=p.read_bytes();out=convert.Catalog(r/'out');convert_krita(p,out,{});self.assertEqual(out.skipped,[]);self.assertEqual(p.read_bytes(),before);d=out.brushes[0]['descriptor'];self.assertEqual(d['version'],175);self.assertEqual(d['mixer']['colorRateComposite'],'add');self.assertEqual(d['behavior']['rendering']['blendMode'],'normal');self.assertEqual(any(n['feature']=='legacyLinearDodgeAlias'for n in out.brushes[0]['compatibility']),mode=='linear_dodge');descriptor.append(d['mixer']);inputs.append(data)
  self.assertEqual(descriptor[0],descriptor[1]);self.assertNotEqual(inputs[0],inputs[1])
