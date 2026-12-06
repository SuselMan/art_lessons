from pathlib import Path
import unittest,tempfile,json,copy,subprocess
from test_texture_lightness108 import fixture,portable
from brush_contract import Catalog,finalize_identity
from convert import portable_bundle
from krita_import import preset
PIN='c40ee26cafc9097c2865b42fab974a9311a0ee9d'
class TextureWash171Tests(unittest.TestCase):
 def test_native_rgba_planes_and_portable_whole_record(self):
  with tempfile.TemporaryDirectory()as tmp:
   c,m,_=fixture(Path(tmp),{'PaintOpAction':'2','Texture/Strength/Value':'.75','Texture/Strength/UseCurve':'true','Texture/Strength/Sensor':'<params id="pressure"><curve>0,0;1,1;</curve></params>'});d=m['brushes'][0]['descriptor'];self.assertEqual(d['version'],171);self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken');self.assertEqual(d['texture']['material']['kind'],'lightness');self.assertEqual((c.output/c.assets[d['texture']['material']['alpha']]['file']).read_bytes(),bytes([0,128,255,255]));env,out=portable(Path(tmp),c,m);self.assertEqual(out.brushes,m['brushes'])
   for kind in('version','gradient','timer','erase','dual','rgb','array','mismatch','missing'):
    bad=copy.deepcopy(env);b=bad['library']['brushes'][0]['descriptor']
    if kind=='version':b['version']=108
    elif kind=='gradient':b['texture']['material']['kind']='gradient'
    elif kind=='timer':b['behavior']['timing']={'version':1,'rate':20,'ignoreDistanceSpacing':False}
    elif kind=='erase':b['behavior']['erase']=True
    elif kind=='dual':b['behavior']['dual']={'brush':copy.deepcopy(b),'blendMode':'multiply','sampling':'independent'}
    elif kind=='rgb':b['tip']['color']={'planes':[b['tip']['mask']]*3}
    elif kind=='array':b['behavior']['modulations']['grainDepth'][0]['control']=['pressure']
    elif kind=='mismatch':b['texture']['patternSize']['width']=9999
    else:b['texture']['material']['alpha']='asset:'+'f'*64
    path=Path(tmp)/(kind+'.json');path.write_text(json.dumps(bad));out=Catalog(Path(tmp)/kind)
    with self.subTest(kind=kind),self.assertRaises(ValueError):portable_bundle(path,out)
    self.assertFalse(out.brushes);self.assertFalse(out.assets);self.assertEqual(list(out.output.iterdir()),[])
 def test_native191_timer_erase_and_random(self):
  cases=[('timer',{'PaintOpSettings/isAirbrushing':'true'}),('alias',{'AirbrushOption/isAirbrushing':'true'}),('erase',{'Krita/erase':'true'}),('random',{'Texture/Strength/UseCurve':'true','Texture/Strength/Sensor':'<params id="fuzzy"/>'})]
  for case,values in cases:
   with self.subTest(case=case),tempfile.TemporaryDirectory()as tmp:
    root=Path(tmp);c,m,_=fixture(root,{'PaintOpAction':'2',**values});b=m['brushes'][0];d=b['descriptor'];self.assertEqual(d['version'],191);self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken');self.assertEqual(d['texture']['material']['kind'],'lightness')
    if case=='timer':self.assertEqual(d['behavior']['timing'],{'version':1,'rate':20.0,'ignoreDistanceSpacing':False})
    elif case=='alias':self.assertNotIn('timing',d['behavior']);self.assertTrue(any(n['feature']=='airbrush' and 'Legacy alias does not enable timed painting' in n['detail'] for n in b['compatibility']))
    elif case=='erase':self.assertIs(d['behavior']['erase'],True)
    else:self.assertEqual(d['behavior']['modulations']['grainDepth'][0]['control'],'random')
    env,out=portable(root,c,m);self.assertEqual(out.brushes,m['brushes'])
 def test_old108_111_whole_records_equal_pinned_producer(self):
  ns={'__name__':'oldproducer'};src=subprocess.check_output(['git','show',PIN+':scripts/brush-import/krita_import.py']);exec(compile(src,'pinned-krita.py','exec'),ns)
  # fixture resolver bytes are deterministic; capture the exact resolver using
  # the existing producer callback rather than inventing resource identities.
  import test_texture_lightness108 as f
  for mode in('2','3'):
   with tempfile.TemporaryDirectory()as tmp:
    root=Path(tmp);capture={};real=f.preset
    def producer(raw,name,catalog,resources):capture.update(raw=raw,name=name,resources=resources);return real(raw,name,catalog,resources)
    f.preset=producer
    try:c,m,_=f.fixture(root,{'Texture/Pattern/TexturingMode':mode})
    finally:f.preset=real
    old_catalog=Catalog(root/'old');old=ns['preset'](capture['raw'],capture['name'],old_catalog,capture['resources']);new=copy.deepcopy(m['brushes'][0]);expected=copy.deepcopy(old)
    # Mixed baseline: old importer source with current dependencies. Keep the
    # whole record check except the source-supported opacity/flow defaults,
    # content identity, and the legacy BrushVersion=1 scale correction.
    d=expected['descriptor'];actual=new['descriptor']
    for key in ('opacityByPressure','flowByPressure'):
     self.assertEqual(d[key],[[0,1],[1,1]]);self.assertEqual(actual[key],[[0,0],[1,1]]);d[key]=actual[key]
    self.assertNotEqual(d['id'],actual['id']);d['id']=actual['id'];self.assertEqual(finalize_identity(copy.deepcopy(actual),capture['raw'],identity_revision='predefined-effective-scale-v2')['id'],actual['id'])
    # 6e859805b: predefined gbr brushes use Krita's 0.25 default spacing; the
    # pinned producer predates that change and keeps its own 0.1 value.
    self.assertEqual(d['spacing'],0.1);self.assertEqual(actual['spacing'],0.25);d['spacing']=0.25
    self.assertEqual(d['behavior']['spacing']['coefficient'],0.1);self.assertEqual(actual['behavior']['spacing']['coefficient'],0.25);d['behavior']['spacing']['coefficient']=0.25
    self.assertEqual(expected['sourceDefaults']['sizePx'],4);self.assertEqual(new['sourceDefaults']['sizePx'],16);expected['sourceDefaults']['sizePx']=16
    features={'OpacityCurve','FlowCurve'};notes=[n for n in new['compatibility'] if n['feature'] in features];self.assertEqual({n['feature'] for n in notes},features);self.assertTrue(all(n['status']=='approximate' for n in notes));new['compatibility']=[n for n in new['compatibility'] if n['feature'] not in features]
    warnings=[w for w in new['warnings'] if w.split(':',1)[0] in features];self.assertEqual({w.split(':',1)[0] for w in warnings},features);new['warnings']=[w for w in new['warnings'] if w.split(':',1)[0] not in features]
    self.assertEqual(new,expected);self.assertEqual(old_catalog.assets,c.assets)
    for aid in c.assets:self.assertEqual((c.output/c.assets[aid]['file']).read_bytes(),(old_catalog.output/old_catalog.assets[aid]['file']).read_bytes())
    old_catalog.brushes.append(old);old_env,old_out=portable(root/'old',old_catalog,old_catalog.write());self.assertEqual(old_out.brushes,[old])
    env,out=portable(root,c,m);self.assertEqual(out.brushes,m['brushes'])
if __name__=='__main__':unittest.main()
