from test_sketch_procedural173 import load_legacy_sketch
import unittest,tempfile,struct,json,base64,copy
from pathlib import Path
from test_krita import kpp
from brush_contract import Catalog
from krita_import import preset
from convert import portable_bundle,validate_portable_profile
from sketch_gih181 import sketch_pressure_gih181_scope

def pipe181(mode='pressure',count=3,unequal=False,channels=1):
 frames=[]
 for i in range(count):
  w=3 if unequal and i==1 else 4;h=4;label=b'Own181\0';alpha=bytes(255 if(x==(i%4))else 0 for y in range(h)for x in range(w));raw=alpha if channels==1 else bytes(c for a in alpha for c in(12,90,220,a));frames.append(struct.pack('>7I',28+len(label),2,w,h,channels,0x47494d50,25)+label+raw)
 return('Own pressure alpha\n'+str(count)+' dim:1 ncells:'+str(count)+' rank0:'+str(count)+' sel0:'+mode+'\n').encode()+b''.join(frames)

def make181(root,raw=None,extra=''):
 data=kpp('<Brush type="gbr_brush" filename="own181.gih" scale="1" ColorAsMask="1"/>',engine='sketchbrush',resources=extra);c=Catalog(root);b=preset(data,'own181.kpp',c,{'own181.gih':pipe181()if raw is None else raw});c.brushes.append(b);return b,c
class Pressure181(unittest.TestCase):
 def test_genuine_pressure_rank_alpha_and_portable_whole(self):
  with tempfile.TemporaryDirectory()as tmp:
   import io,subprocess,xml.etree.ElementTree as ET
   from PIL import Image
   p=Path(tmp);current,current_catalog=make181(p/'current');current_d=current['descriptor'];self.assertEqual(current_d['version'],194);self.assertEqual(current_d['tip']['animation']['mode'],'pressure');self.assertEqual(current_d['tip']['animation']['rank'],3)
   # Preserve v181's strict historical portable checks using its old adapter
   # with current dependencies. This is a mixed, not standalone, baseline.
   source=kpp('<Brush type="gbr_brush" filename="own181.gih" scale="1" ColorAsMask="1"/>',engine='sketchbrush');im=Image.open(io.BytesIO(source));root=ET.fromstring(im.info['preset']);params={n.get('name'):n.text for n in root.findall('param')};res={'own181.gih':pipe181()};old=load_legacy_sketch('d01464493','sketch181');c=Catalog(p/'native');b=old['sketch_preset'](source,root,params,'own181.kpp',c,res,lambda name:res[name]);c.brushes.append(b)
   d=b['descriptor'];self.assertTrue(sketch_pressure_gih181_scope(d));self.assertEqual(d['version'],181);self.assertEqual(d['tip']['animation']['mode'],'pressure');self.assertEqual(d['tip']['animation']['rank'],3)
   for i,aid in enumerate(d['tip']['animation']['frames']):self.assertEqual((c.output/c.assets[aid]['file']).read_bytes(),bytes(255 if x==i else 0 for y in range(4)for x in range(4)))
   env={'library':c.write(),'assets':{a:base64.b64encode((c.output/v['file']).read_bytes()).decode()for a,v in c.assets.items()}};f=p/'own.grafetto-brushes.json';f.write_text(json.dumps(env));out=Catalog(p/'portable');portable_bundle(f,out);self.assertEqual(out.brushes,c.brushes);self.assertEqual(out.assets,c.assets)
   for key in('rank','rankBool','old','modeArray','timer','color','missing','physical'):
    bad=copy.deepcopy(env);x=bad['library']['brushes'][0]['descriptor']
    if key=='rank':x['tip']['animation']['rank']=2
    elif key=='rankBool':x['tip']['animation']['rank']=True
    elif key=='old':x['version']=180
    elif key=='modeArray':x['tip']['animation']['mode']=['pressure']
    elif key=='timer':x['behavior']['timing']={}
    elif key=='color':x['tip']['color']={}
    elif key=='missing':bad['library']['assets'].pop()
    else:bad['library']['assets'][0]['size']=8
    f.write_text(json.dumps(bad));dest=Catalog(p/key)
    with self.subTest(key=key),self.assertRaises(ValueError):portable_bundle(f,dest)
    self.assertEqual(dest.brushes,[]);self.assertEqual(dest.assets,{})
 def test_native194_newly_supported_selectors_and_wash(self):
  cases=[('unequal',pipe181(unequal=True),''),('rgba',pipe181(channels=4),''),('random',pipe181('random'),''),('velocity',pipe181('velocity'),''),('wash',pipe181(),'<param name="PaintOpAction">2</param>')]
  for case,raw,extra in cases:
   with self.subTest(case=case),tempfile.TemporaryDirectory() as t:
    root=Path(t);b,c=make181(root/'in',raw,extra);d=b['descriptor'];a=d['tip']['animation'];self.assertEqual(d['version'],194);self.assertEqual(a['mode'],case if case in ('random','velocity') else 'pressure');self.assertEqual(len(a['frames']),3)
    if case=='unequal':self.assertEqual([(x['sourceWidth'],x['sourceHeight']) for x in a['geometry']['frames']],[(4,4),(3,4),(4,4)])
    if case=='rgba':self.assertNotIn('color',d['tip'])
    if case=='wash':self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken')
    env={'library':c.write(),'assets':{aid:base64.b64encode((c.output/v['file']).read_bytes()).decode() for aid,v in c.assets.items()}};p=root/'brush.json';p.write_text(json.dumps(env));out=Catalog(root/'out');portable_bundle(p,out);self.assertEqual(out.brushes,[b]);self.assertEqual(out.assets,c.assets)
  with tempfile.TemporaryDirectory() as t,self.assertRaises(ValueError):make181(Path(t),pipe181(),'<param name="PaintOpSettings/isAirbrushing">true</param>')
 def test_old174_and162_whole_records_unchanged(self):
  import test_sketch_gih174 as old174,test_sketch_image_alpha162 as old162
  expected=json.loads(Path(__file__).with_name('pre181-records.json').read_text())
  def compare(old,new,catalog,version,asset_root):
   # Fixed historical records are retained. Compare complete descriptors after
   # enumerating the current 194 execution, pressure and legacy scale changes;
   # this does not assert pixel equivalence between 174/162 and 194.
   old=copy.deepcopy(old);actual=copy.deepcopy(new);a=old['descriptor'];b=actual['descriptor'];self.assertEqual((a['version'],b['version']),(version,194));a['version']=194
   self.assertEqual(a['opacityByPressure'],[[0,1],[1,1]]);self.assertEqual(b['opacityByPressure'],[[0,0],[1,1]]);a['opacityByPressure']=b['opacityByPressure']
   # a2904f349: both legacy predefined-tip scale stages apply.
   self.assertEqual(old['sourceDefaults']['sizePx'],4);self.assertEqual(actual['sourceDefaults']['sizePx'],16);old['sourceDefaults']['sizePx']=16
   self.assertEqual(a['sketch']['maskSignal'],'gih-alpha-v1' if version==174 else 'image-alpha-v1');self.assertEqual(b['sketch']['maskSignal'],'native-dab-v1');a['sketch']['maskSignal']='native-dab-v1'
   self.assertNotIn('composite',a['sketch']);self.assertEqual(b['sketch']['composite'],'normal');a['sketch']['composite']='normal'
   # 993a225bb: native Sketch 194 records carry the Krita precision marker.
   self.assertNotIn('precision',a['sketch']);self.assertEqual(b['sketch']['precision'],'krita-v1');self.assertNotIn('simpleGeometry',b['sketch']);a['sketch']['precision']='krita-v1'
   self.assertNotIn('strokeInput',a['behavior']);self.assertEqual(b['behavior']['strokeInput'],{'version':1,'initialDirection':'cursorHistory'});a['behavior']['strokeInput']=b['behavior']['strokeInput']
   # 6e859805b: predefined gbr brushes use Krita's 0.25 default spacing instead
   # of the historical 0.1; the saved record keeps its own 0.1 value.
   self.assertEqual(a['spacing'],0.1);self.assertEqual(b['spacing'],0.25);a['spacing']=0.25
   if version==162:
    self.assertNotIn('sourceGeometry',a['tip']);self.assertEqual(b['tip']['sourceGeometry'],{'version':1,'width':4,'height':4});a['tip']['sourceGeometry']=b['tip']['sourceGeometry'];self.assertNotIn('color',a['tip']);planes=b['tip']['color']['planes'];self.assertEqual(len(planes),3)
    for aid in planes:self.assertEqual((catalog.output/catalog.assets[aid]['file']).read_bytes(),bytes([255]*16))
    a['tip']['color']=b['tip']['color']
   self.assertNotEqual(a['id'],b['id']);a['id']=b['id'];self.assertEqual(a,b)
   for key in ('name','source','preview','sourceDefaults'):self.assertEqual(old[key],actual[key])
   warnings=['OpacityCurve','sketchSpray194'] if version==174 else ['pixelOriginalRgba','OpacityCurve','sketchSpray194'];self.assertEqual([w.split(':',1)[0] for w in actual['warnings']],warnings);self.assertEqual([n['feature'] for n in actual['compatibility']],warnings)
   env={'library':catalog.write(),'assets':{aid:base64.b64encode((catalog.output/v['file']).read_bytes()).decode() for aid,v in catalog.assets.items()}};path=asset_root/'roundtrip.json';path.write_text(json.dumps(env));out=Catalog(asset_root/'portable');portable_bundle(path,out);self.assertEqual(out.brushes,[new]);self.assertEqual(out.assets,catalog.assets)
  with tempfile.TemporaryDirectory()as t:
   root=Path(t);_,b,c=old174.SketchGih174Tests().make(root);compare(expected['174'],b,c,174,root)
  fixture=old162.SketchImageAlpha162Tests();fixture.setUp()
  try:b,c,_=fixture.make();compare(expected['162'],b,c,162,fixture.root)
  finally:fixture.tearDown()
