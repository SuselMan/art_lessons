import unittest,tempfile,json,copy,subprocess
from pathlib import Path
from test_krita import kpp
from brush_contract import Catalog,finalize_identity
from krita_import import preset
from convert import portable_bundle
PIN='c2a38084b68cdc8f9956fac440af7948db3e9253'
def load_legacy_sketch(revision,name):
 # Historical adapters synthesize a private PNG without version metadata, but
 # delegate to the current public reader which now requires it. Patch only
 # this bridge's metadata while retaining the pinned adapter calculations.
 source=subprocess.check_output(['git','show',revision+':scripts/brush-import/krita_sketch.py']).decode()
 old="meta.add_text('preset',ET.tostring(transformed,encoding='unicode'))"
 assert source.count(old)==1
 source=source.replace(old,"meta.add_text('version','5.0');"+old)
 namespace={'__name__':name};exec(compile(source,name+'.py','exec'),namespace)
 return namespace
def compare_sketch194_to_mixed_adapter(test,old,new,raw,old_version,image_application=None,distance=False,catalog=None,old_signal=None,identity_revision=None):
 # The older adapter runs against current dependencies; it is a mixed baseline.
 # Compare the complete descriptor while explicitly recording 194's changed
 # execution profile, flow policy and source resources. This does not prove
 # pixel equivalence between the two Sketch implementations.
 expected=copy.deepcopy(old['descriptor']);actual=new['descriptor']
 test.assertEqual(expected['version'],old_version);test.assertEqual(actual['version'],194);expected['version']=194
 test.assertEqual(expected['flowByPressure'],[[0,0],[1,1]]);test.assertEqual(actual['flowByPressure'],[[0,1],[1,1]]);expected['flowByPressure']=[[0,1],[1,1]]
 test.assertNotIn('strokeInput',expected['behavior']);test.assertEqual(actual['behavior']['strokeInput'],{'version':1,'initialDirection':'cursorHistory'});expected['behavior']['strokeInput']=actual['behavior']['strokeInput']
 test.assertNotIn('composite',expected['sketch']);test.assertEqual(actual['sketch']['composite'],'normal');expected['sketch']['composite']='normal'
 # 993a225bb: new 194 imports carry native Sketch precision and simple-mode source geometry.
 test.assertNotIn('precision',expected['sketch']);test.assertEqual(actual['sketch']['precision'],'krita-v1');expected['sketch']['precision']='krita-v1'
 test.assertNotIn('simpleGeometry',expected['sketch'])
 if expected['sketch']['mode']=='simple':test.assertIn('simpleGeometry',actual['sketch']);expected['sketch']['simpleGeometry']=actual['sketch']['simpleGeometry']
 else:test.assertNotIn('simpleGeometry',actual['sketch'])
 if image_application is not None:
  test.assertEqual(actual['tip']['sourceGeometry'],{'version':1,'width':4,'height':4});test.assertNotIn('sourceGeometry',expected['tip']);expected['tip']['sourceGeometry']=actual['tip']['sourceGeometry']
  test.assertEqual(expected['sketch'].get('maskSignal'),'image-alpha-v1' if image_application==1 else None);test.assertEqual(actual['sketch']['maskSignal'],'native-dab-v1');expected['sketch']['maskSignal']='native-dab-v1'
  if image_application==1:
   test.assertNotIn('color',expected['tip']);planes=actual['tip']['color']['planes'];test.assertEqual(len(planes),3)
   for aid in planes:test.assertEqual((catalog.output/catalog.assets[aid]['file']).read_bytes(),bytes([255]*16))
   expected['tip']['color']=actual['tip']['color']
 elif old_signal is not None:
  test.assertEqual(expected['sketch']['maskSignal'],old_signal);test.assertEqual(actual['sketch']['maskSignal'],'native-dab-v1');expected['sketch']['maskSignal']='native-dab-v1'
 test.assertNotEqual(expected['id'],actual['id']);expected['id']=actual['id'];test.assertEqual(expected,actual)
 test.assertEqual(finalize_identity(copy.deepcopy(actual),raw,identity_revision=identity_revision)['id'],actual['id'])
 for key in ('name','source','preview','sourceDefaults'):test.assertEqual(old.get(key),new.get(key))
 expected_features=(['pixelOriginalRgba'] if image_application==1 else [])+['OpacityCurve']+(['sketchDistanceOpacity'] if distance else [])+['sketchSpray194']
 test.assertEqual([x['feature'] for x in new['compatibility']],expected_features)
 test.assertEqual([x.split(':',1)[0] for x in new['warnings']],expected_features)
 for feature in ('OpacityCurve','sketchDistanceOpacity'):
  if feature in expected_features:
   test.assertEqual([x for x in new['compatibility'] if x['feature']==feature],[x for x in old['compatibility'] if x['feature']==feature])
 import base64
 if new not in catalog.brushes:catalog.brushes.append(new)
 lib=catalog.write();env={'library':lib,'assets':{a['id']:base64.b64encode((catalog.output/a['file']).read_bytes()).decode() for a in lib['assets']}}
 path=catalog.output.parent/(catalog.output.name+'-portable.json');path.write_text(json.dumps(env));out=Catalog(catalog.output.parent/(catalog.output.name+'-portable'));portable_bundle(path,out);test.assertEqual(out.brushes,[new]);test.assertEqual(out.write()['assets'],lib['assets'])
class SketchProcedural173Tests(unittest.TestCase):
 def make(self,root,shape='rect',extra='',attrs=''):
  definition='<Brush type="auto_brush" density="1" randomness="0"><MaskGenerator id="default" type="'+shape+'" diameter="16" ratio=".5" hfade="1" vfade="1" spikes="2" antialiasEdges="1" '+attrs+'/></Brush>'
  raw=kpp(definition,engine='sketchbrush',resources='<param name="PressureSize">true</param>'+extra);c=Catalog(root);b=preset(raw,'own173.kpp',c,{});c.brushes.append(b);return raw,b,c
 def test_native_shapes_pressure_and_portable_full_record(self):
  # The public path now selects v194. Exercise its preserved v173 validator
  # using the historical adapter and current dependency modules (mixed baseline).
  import io,xml.etree.ElementTree as ET
  from PIL import Image
  old_adapter=load_legacy_sketch('11994a02d','legacy173')
  for shape in['rect','circle']:
   with tempfile.TemporaryDirectory()as tmp:
    root_path=Path(tmp);raw,current,current_catalog=self.make(root_path/'current',shape);new=current['descriptor'];self.assertEqual(new['version'],194);self.assertEqual(new['sketch']['maskSignal'],'native-dab-v1')
    current_env={'library':current_catalog.write(),'assets':{}};current_path=root_path/'current.json';current_path.write_text(json.dumps(current_env));current_out=Catalog(root_path/'current-out');portable_bundle(current_path,current_out);self.assertEqual(current_out.brushes,[current])
    im=Image.open(io.BytesIO(raw));root=ET.fromstring(im.info['preset']);params={n.get('name'):n.text for n in root.findall('param')};c=Catalog(root_path/'in');b=old_adapter['sketch_preset'](raw,root,params,'own173.kpp',c,{},lambda x:None);c.brushes.append(b)
    d=b['descriptor'];self.assertEqual(d['version'],173);self.assertEqual(d['sketch']['maskSignal'],'procedural-standard-v1');self.assertEqual(d['tip']['aspect'],2);self.assertEqual(d['tip']['profile']['shape'],'rectangle'if shape=='rect'else'ellipse');self.assertEqual(c.assets,{});self.assertEqual(b['sourceDefaults']['sizePx'],16);self.assertEqual(d['sizeByPressure']['samples'][0],0);self.assertEqual(d['sizeByPressure']['samples'][-1],1);self.assertLess(d['sizeByPressure']['samples'][128],.25)
    env={'library':c.write(),'assets':{}};p=Path(tmp)/'portable.json';p.write_text(json.dumps(env));out=Catalog(Path(tmp)/'out');portable_bundle(p,out);self.assertEqual(out.brushes,[b]);self.assertFalse(out.assets)
    for kind in['version','marker','profile','timer','erase','random','size','shapeArray','controlArray','path','travel']:
     bad=copy.deepcopy(env);x=bad['library']['brushes'][0]['descriptor']
     if kind=='version':x['version']=172
     elif kind=='marker':x['sketch']['maskSignal']='unknown'
     elif kind=='profile':x['tip']['profile']['kind']='gaussian'
     elif kind=='timer':x['behavior']['timing']={'version':1,'rate':20,'ignoreDistanceSpacing':False}
     elif kind=='erase':x['behavior']['erase']=True
     elif kind=='random':x['behavior']['modulations']={'size':[{'control':'random','minimum':0,'jitter':0}]}
     elif kind=='shapeArray':x['tip']['profile']['shape']=['ellipse']
     elif kind=='controlArray':x['behavior']['modulations']={'size':[{'control':['pressure'],'minimum':0,'jitter':0}]}
     elif kind in('path','travel'):x['tip']['rotation']=kind
     else:x['sketch']['maskSize']=[16,8]
     p.write_text(json.dumps(bad));o=Catalog(Path(tmp)/('bad'+kind))
     with self.subTest(kind=kind),self.assertRaises(ValueError):portable_bundle(p,o)
     self.assertFalse(o.brushes);self.assertFalse(o.assets);self.assertEqual(list(o.output.iterdir()),[])
 def test_native_pressure_rotation_is_existing_composition(self):
  extra='<param name="PressureRotation">true</param><param name="RotationUseCurve">true</param><param name="RotationValue">.25</param><param name="RotationSensor"><![CDATA[<params id="pressure"><curve>0,0;1,1;</curve></params>]]></param>'
  with tempfile.TemporaryDirectory()as tmp:
   _,b,_=self.make(Path(tmp),extra=extra);q=b['descriptor']['behavior']['rotation'];self.assertEqual(q['follow'],0);self.assertEqual(q['random'],'none');self.assertEqual(q['composition']['strength'],.25);self.assertEqual(q['composition']['scaling'][0]['control'],'pressure')
 def test_native_nonclosed_options_reject(self):
  for extra in['<param name="PaintOpSettings/isAirbrushing">true</param>','<param name="AirbrushOption/isAirbrushing">true</param>']:
   with tempfile.TemporaryDirectory()as tmp,self.subTest(extra=extra),self.assertRaises(ValueError):self.make(Path(tmp),extra=extra)
 def test_native_194_wash_erase_and_unused_softness(self):
  cases=[('<param name="PaintOpAction">2</param>','wash'),('<param name="Krita/erase">true</param>','erase'),('<param name="PressureSoftness">true</param>','softness')]
  for extra,case in cases:
   with tempfile.TemporaryDirectory()as tmp,self.subTest(case=case):
    root=Path(tmp);_,b,c=self.make(root/'in',extra=extra);d=b['descriptor'];self.assertEqual(d['version'],194);self.assertEqual(d['sketch']['maskSignal'],'native-dab-v1')
    if case=='wash':self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken')
    elif case=='erase':self.assertIs(d['behavior']['erase'],True)
    else:self.assertNotIn('softness',d['behavior'].get('modulations',{}))
    env={'library':c.write(),'assets':{}};p=root/'portable.json';p.write_text(json.dumps(env));out=Catalog(root/'out');portable_bundle(p,out);self.assertEqual(out.brushes,[b])
 def test_old_simple_whole_record_unchanged(self):
  ns=load_legacy_sketch(PIN,'old')
  # Existing simple branch bypasses the new selector and original bytes stay authority.
  import io
  from PIL import Image
  import xml.etree.ElementTree as ET
  from krita_import import xml
  raw=kpp(engine='sketchbrush',resources='<param name="Sketch/simpleMode">true</param>');im=Image.open(io.BytesIO(raw));root=ET.fromstring(im.info['preset']);params={n.get('name'):n.text for n in root.findall('param')}
  with tempfile.TemporaryDirectory()as tmp:
   catalog=Catalog(Path(tmp)/'a');a=preset(raw,'old.kpp',catalog,{});old=ns['sketch_preset'](raw,root,params,'old.kpp',Catalog(Path(tmp)/'b'),{},lambda x:None);compare_sketch194_to_mixed_adapter(self,old,a,raw,44,catalog=catalog)
 def test_old101_114_162_whole_records_equal_pinned_adapter(self):
  import test_sketch_image_alpha162 as fixture,io,xml.etree.ElementTree as ET
  from PIL import Image
  ns=load_legacy_sketch(PIN,'old')
  f=fixture.SketchImageAlpha162Tests();f.setUp()
  try:
   for application,extra in[(0,''),(0,'<param name="Sketch/distanceOpacity">true</param>'),(1,'')]:
    captured={};real=fixture.preset
    def record(raw,name,catalog,external):captured.update(raw=raw,name=name,external=external);return real(raw,name,catalog,external)
    fixture.preset=record
    try:actual,new_catalog,_=f.make(application=application,extra=extra)
    finally:fixture.preset=real
    raw=captured['raw'];im=Image.open(io.BytesIO(raw));root=ET.fromstring(im.info['preset']);params={n.get('name'):n.text for n in root.findall('param')}
    c=Catalog(f.root/('old'+str(application)+str(len(extra))));old=ns['sketch_preset'](raw,root,params,captured['name'],c,captured['external'],lambda x:captured['external'][x]);compare_sketch194_to_mixed_adapter(self,old,actual,raw,162 if application else 114 if extra else 101,application,bool(extra),new_catalog,identity_revision='predefined-effective-scale-v2')  # BrushVersion-less predefined tip (a76558d6c/420a4c9a7)
  finally:f.tearDown()
if __name__=='__main__':unittest.main()
