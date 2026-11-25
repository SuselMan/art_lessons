import unittest,tempfile,struct,json,base64,copy,io,hashlib,os
from pathlib import Path
from PIL import Image,PngImagePlugin
from brush_contract import Catalog
from krita_import import preset
from convert import portable_bundle
from sketch_gih182 import sketch_angular_gih182_scope

def pipe182(mode='angular',count=4,unequal=False,channels=1):
 frames=[]
 for i in range(count):
  w=3 if unequal and i==1 else 4;h=4;label=b'Own182 alpha\0';alpha=bytes(255 if x==i%4 else 0 for y in range(h)for x in range(w));pixels=alpha if channels==1 else bytes(c for a in alpha for c in(12,90,220,a));frames.append(struct.pack('>7I',28+len(label),2,w,h,channels,0x47494d50,25)+label+pixels)
 return('Own angular Sketch182\n'+str(count)+' dim:1 ncells:'+str(count)+' rank0:'+str(count)+' sel0:'+mode+'\n').encode()+b''.join(frames)

def make182(root,raw=None,extra=''):
 sensor='<params id="pressure"><curve>0,0;1,1;</curve></params>'
 params={'brush_definition':('<Brush type="gbr_brush" filename="Own182.gih" scale="1" ColorAsMask="1"/>','string'),'CompositeOp':('normal','string'),'SizeUseCurve':('true','bool'),'SizeSensor':(sensor,'string'),'PressureSize':('true','bool'),'Sketch/simpleMode':('false','bool')}
 xml='<Preset name="Own182 Angular Sketch" paintopid="sketchbrush">'+('' if 'name="PaintOpAction"' in extra else '<param name="PaintOpAction">1</param>')+''.join('<param name="'+k+'" type="'+t+'"><![CDATA['+v+']]></param>'for k,(v,t)in params.items())+extra+'</Preset>'
 im=Image.new('RGBA',(16,16),(255,255,255,255));meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',xml);out=io.BytesIO();im.save(out,format='PNG',pnginfo=meta);data=out.getvalue();c=Catalog(root);result=preset(data,'Own182.kpp',c,{'Own182.gih':pipe182()if raw is None else raw});c.brushes.append(result);return result,c,data
class Angular182(unittest.TestCase):
 def test_genuine_typed_kpp_gih_literal_alpha_order_and_portable_whole(self):
  with tempfile.TemporaryDirectory()as tmp:
   import subprocess,xml.etree.ElementTree as ET
   p=Path(tmp);current,current_catalog,raw=make182(p/'current');current_d=current['descriptor'];self.assertEqual(current_d['version'],194);self.assertEqual(current_d['tip']['animation']['mode'],'angular');self.assertEqual(current_d['tip']['animation']['rank'],4);self.assertEqual(current_d['tip']['animation']['cursorPolicy'],'first-request-v1')
   current_manifest=current_catalog.write();current_env={'library':current_manifest,'assets':{aid:base64.b64encode((current_catalog.output/v['file']).read_bytes()).decode() for aid,v in current_catalog.assets.items()}};current_path=p/'current.json';current_path.write_text(json.dumps(current_env));current_out=Catalog(p/'current-out');portable_bundle(current_path,current_out);self.assertEqual(current_out.brushes,[current]);self.assertEqual(current_out.assets,current_catalog.assets)
   # Preserve v182 portable/negative checks using its historical adapter with
   # current dependencies; this mixed baseline is not a full old checkout.
   im=Image.open(io.BytesIO(raw));root=ET.fromstring(im.info['preset']);params={n.get('name'):n.text for n in root.findall('param')};res={'Own182.gih':pipe182()};old={'__name__':'sketch182'};exec(compile(subprocess.check_output(['git','show','386b4f23c:scripts/brush-import/krita_sketch.py']),'sketch182.py','exec'),old);c=Catalog(p/'native');record=old['sketch_preset'](raw,root,params,'Own182.kpp',c,res,lambda name:res[name]);c.brushes.append(record)
   d=record['descriptor'];self.assertEqual(d['version'],182);self.assertTrue(sketch_angular_gih182_scope(d));self.assertEqual(d['tip']['animation']['mode'],'angular');self.assertEqual(d['tip']['animation']['cursorPolicy'],'first-request-v1');self.assertEqual(d['tip']['animation']['rank'],4);self.assertEqual(d['behavior']['strokeInput'],{'version':1,'initialDirection':'cursorHistory'});self.assertEqual(d['sketch']['maskSize'],[4,4]);integral=copy.deepcopy(d);integral['version']=182.0;integral['tip']['animation']['rank']=4.0;integral['behavior']['strokeInput']['version']=1.0;self.assertTrue(sketch_angular_gih182_scope(integral))
   for i,aid in enumerate(d['tip']['animation']['frames']):self.assertEqual((c.output/c.assets[aid]['file']).read_bytes(),bytes(255 if x==i else 0 for y in range(4)for x in range(4)))
   m=c.write();env={'library':m,'assets':{a:base64.b64encode((c.output/v['file']).read_bytes()).decode()for a,v in c.assets.items()}};f=p/'input.json';f.write_text(json.dumps(env));dest=Catalog(p/'portable');portable_bundle(f,dest);self.assertEqual(dest.brushes,c.brushes);self.assertEqual(dest.assets,c.assets)
   for key in['old','rank','rankBool','modeArray','cursor','input','fan','child','dual','timer','RGBA','unequal','missing','sizeRandom']:
    bad=copy.deepcopy(env);b=bad['library']['brushes'][0]['descriptor'];a=b['tip']['animation']
    if key=='old':b['version']=181
    elif key=='rank':a['rank']=3
    elif key=='rankBool':a['rank']=True
    elif key=='modeArray':a['mode']=['angular']
    elif key=='cursor':a.pop('cursorPolicy')
    elif key=='input':b['behavior'].pop('strokeInput')
    elif key=='fan':b['behavior']['strokeInput']['fanCorners']={'stepDegrees':30}
    elif key in('child','dual'):
     child=copy.deepcopy(b)
     if key=='child':b.pop('sketch');b['tip'].pop('animation');b['behavior'].pop('strokeInput')
     b['behavior']['dual']={'brush':child,'blendMode':'multiply','sampling':'independent'}
    elif key=='timer':b['behavior']['timing']={'version':1,'rate':20,'ignoreDistanceSpacing':False}
    elif key=='RGBA':b['tip']['color']={}
    elif key=='unequal':bad['library']['assets'][2]['size']=8
    elif key=='missing':bad['library']['assets'].pop()
    else:b['behavior']['modulations']={'size':[{'control':'random','minimum':0,'jitter':0}]}
    f.write_text(json.dumps(bad));out=Catalog(p/key)
    with self.subTest(key=key),self.assertRaises(ValueError):portable_bundle(f,out)
    self.assertEqual(out.brushes,[]);self.assertEqual(out.assets,{})
   save=os.environ.get('ANGULAR182_ARTIFACTS')
   if save:
    target=Path(save);target.mkdir();(target/'Own182.kpp').write_bytes(raw);(target/'Own182.gih').write_bytes(pipe182());(target/'manifest.json').write_text(json.dumps(m,indent=2));(target/'literal-proof.json').write_text(json.dumps({'authored':True,'stockGain':0,'KPP':hashlib.sha256(raw).hexdigest(),'GIH':hashlib.sha256(pipe182()).hexdigest(),'CASCount':len(c.assets),'CASBytes':sum((c.output/v['file']).stat().st_size for v in c.assets.values()),'id':d['id'],'portableWholeEqual':True},indent=2))
 def test_native194_supported_selectors_unequal_rgba_and_wash(self):
  cases=[('random',pipe182('random'),''),('velocity',pipe182('velocity'),''),('xtilt',pipe182('xtilt'),''),('unequal',pipe182(unequal=True),''),('rgba',pipe182(channels=4),''),('wash',pipe182(),'<param name="PaintOpAction">2</param>')]
  for case,raw,extra in cases:
   with self.subTest(case=case),tempfile.TemporaryDirectory() as tmp:
    p=Path(tmp);record,c,_=make182(p/'native',raw,extra);d=record['descriptor'];a=d['tip']['animation'];self.assertEqual(d['version'],194);self.assertEqual(a['mode'],case if case in ('random','velocity','xtilt') else 'angular');self.assertEqual(len(a['frames']),4)
    if case=='unequal':self.assertEqual([(x['sourceWidth'],x['sourceHeight']) for x in a['geometry']['frames']],[(4,4),(3,4),(4,4),(4,4)])
    if case=='rgba':self.assertNotIn('color',d['tip'])
    if case=='wash':self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken')
    lib=c.write();env={'library':lib,'assets':{aid:base64.b64encode((c.output/v['file']).read_bytes()).decode() for aid,v in c.assets.items()}};f=p/'brush.json';f.write_text(json.dumps(env));out=Catalog(p/'portable');portable_bundle(f,out);self.assertEqual(out.brushes,[record]);self.assertEqual(out.assets,c.assets)
 def test_native_timer_and_wash_incomplete_dual_reject(self):
  for extra in ('<param name="PaintOpSettings/isAirbrushing">true</param>','<param name="AirbrushOption/isAirbrushing">true</param>','<param name="MaskingBrush/Enabled">true</param><param name="PaintOpAction">2</param>'):
   with self.subTest(extra=extra),tempfile.TemporaryDirectory()as t,self.assertRaises(ValueError):make182(Path(t),pipe182(),extra)
 def test_buildup_mask_without_child_uses_unmasked_renderer(self):
  # Pinned Sketch paintIncremental() returns true for BUILDUP; the freehand
  # painter strategy creates a masking renderer only with indirect painting.
  # Source: plugins/paintops/sketch/kis_sketch_paintop_settings.cpp:18 and
  # libs/ui/tool/strokes/kis_painter_based_stroke_strategy.cpp:251,290-308.
  # This is source-path evidence, not a rendered Krita comparison.
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp);base,_,_=make182(p/'base');masked,c,_=make182(p/'masked',extra='<param name="MaskingBrush/Enabled">true</param>');a=copy.deepcopy(base['descriptor']);b=copy.deepcopy(masked['descriptor']);self.assertEqual(b['behavior']['rendering']['accumulation'],'directOver');self.assertNotIn('dual',b['behavior']);self.assertNotEqual(a['id'],b['id']);a['id']=b['id'];self.assertEqual(a,b)
   notes=[n for n in masked['compatibility'] if n['feature']=='ignoredNative194'];self.assertEqual(len(notes),1);self.assertIn('MaskingBrush/Enabled',notes[0]['detail'])
   lib=c.write();env={'library':lib,'assets':{aid:base64.b64encode((c.output/v['file']).read_bytes()).decode() for aid,v in c.assets.items()}};path=p/'masked.json';path.write_text(json.dumps(env));out=Catalog(p/'portable');portable_bundle(path,out);self.assertEqual(out.brushes,[masked]);self.assertEqual(out.assets,c.assets)
 @unittest.skipUnless(os.environ.get('ANGULAR182_OLD_RECORDS'), 'Historical baseline requires ANGULAR182_OLD_RECORDS')
 def test_old174181_whole_records_assets_unchanged(self):
  from test_sketch_pressure181 import make181
  from test_sketch_gih174 import SketchGih174Tests
  expected=json.loads(Path(os.environ['ANGULAR182_OLD_RECORDS']).read_text())
  with tempfile.TemporaryDirectory()as t:
   _,a,c=SketchGih174Tests().make(Path(t)/'174');b,d=make181(Path(t)/'181')
   self.assertEqual(a,expected['174']['record']);self.assertEqual(b,expected['181']['record'])
   for version,catalog in[('174',c),('181',d)]:self.assertEqual({k:hashlib.sha256((catalog.output/v['file']).read_bytes()).hexdigest()for k,v in catalog.assets.items()},expected[version]['assets'])
