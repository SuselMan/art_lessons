"""Bounded default native-input entry; no redistributed Krita bitmap artwork.

The8 controls use exact option strings from pinned original PNGs; fixtures are
self-authored tiny static masks, not a claim of originalPNG/CAS integration.
Actual originals/resource hashes are covered by separate stock CAPS PREP.
"""
from pathlib import Path
import copy,hashlib,json,tempfile,unittest,sys,zipfile
from unittest.mock import patch
import convert,krita_stock
from krita_import import convert_krita,preset,DEFAULT_NATIVE_INPUT_POLICY
from test_krita_size_strength import authored
from test_krita import kpp
from test_native_preset_transaction import A, definition

FIXTURE=Path(__file__).with_name('fixtures')/'native_input127_stock_controls.json'
class NativeDefault127Tests(unittest.TestCase):
 def imported(self,root,params,**flags):
  path=root/'Own127.kpp';raw=authored(params);path.write_bytes(raw);out=convert.Catalog(root/'out');convert_krita(path,out,**flags);self.assertEqual(out.skipped,[]);return out,raw
 def identity(self,d,raw):
  rendering={k:v for k,v in d.items()if k!='id'};payload={'schemaVersion':1,'importerRenderingVersion':3,'sourceSettingsSha256':hashlib.sha256(raw).hexdigest(),'rendering':rendering};self.assertEqual(d['id'],'imported-'+hashlib.sha256(json.dumps(payload,sort_keys=True,separators=(',',':'),allow_nan=False).encode()).hexdigest()[:24])
 def test_default8_genuine_option_sets_activate_native195_rate_and_source_time_roles(self):
  fixture=json.loads(FIXTURE.read_text());self.assertEqual(fixture['nativeCommit'],'bd6e8d061d2f0388c5b10278786cf0fe62e3135f');self.assertEqual(len(fixture['presets']),8)
  for row in fixture['presets']:
   with self.subTest(name=row['name']),tempfile.TemporaryDirectory()as tmp:
    params=row['controls'];self.assertEqual(hashlib.sha256(json.dumps(params,sort_keys=True,separators=(',',':')).encode()).hexdigest(),row['controlsSha256']);out,raw=self.imported(Path(tmp),params);d=out.brushes[0]['descriptor'];self.identity(d,raw);self.assertGreaterEqual(d['version'],81);self.assertEqual(d['behavior']['timing']['rate'],row['expectedRate']);self.assertEqual(d['version'],195);self.assertEqual(d['behavior']['timing']['version'],2);self.assertTrue(any(n['feature']=='nativeHost195'and n['status']=='supported'for n in out.brushes[0]['compatibility']));self.assertNotIn('strokeInput',d['behavior'])
    def visit(v):
     if isinstance(v,dict):
      if v.get('control')=='random':self.assertEqual(v['randomSource']['kind'],'grafettoSourceTime-v1');self.assertTrue(v['randomSource']['key'].startswith('behavior/'))
      for key,value in v.items():
       if key!='brush':visit(value)
     elif isinstance(v,list):
      for value in v:visit(value)
    visit(d['behavior'])
 def test_default_uses_native195_explicit_flags_retain_their_existing_paths(self):
  params={'PaintOpSettings/isAirbrushing':'true','PaintOpSettings/rate':'25','PressureSize':'true','SizeSensor':'<params id="fuzzy"/>'}
  with tempfile.TemporaryDirectory()as tmp:
   root=Path(tmp)
   for label in ['default','on','off']:(root/label).mkdir()
   default,raw=self.imported(root/'default',params);on,_=self.imported(root/'on',params,timed_input=True);off,_=self.imported(root/'off',params,timed_input=False);native=default.brushes[0]['descriptor'];explicit=on.brushes[0]['descriptor'];self.assertEqual((native['version'],native['behavior']['timing']['version']),(195,2));self.assertEqual((explicit['version'],explicit['behavior']['timing']['version']),(81,1));self.assertEqual(native['behavior']['timing']['rate'],explicit['behavior']['timing']['rate']);self.assertEqual(native['behavior']['modulations']['size'][0]['randomSource']['kind'],'grafettoSourceTime-v1');self.assertNotIn('sequentialRandom',native['behavior']);self.assertNotIn('timing',off.brushes[0]['descriptor']['behavior']);legacy=preset(raw,'Own127.kpp',convert.Catalog(root/'legacy'),{});self.assertEqual(off.brushes,[legacy]);self.identity(native,raw);self.identity(off.brushes[0]['descriptor'],raw);self.assertNotEqual(native['id'],legacy['descriptor']['id'])
 def test_disabled_timer_preserves_source_clock_without_enabling_airbrush(self):
  for override in [{},{'PaintOpSettings/isAirbrushing':'false'},{'AirbrushOption/isAirbrushing':'true','AirbrushOption/rate':'1000'}]:
   params={'PressureSize':'true','SizeSensor':'<params id="time" duration="720" periodic="1"/>',**override}
   with self.subTest(override=override),tempfile.TemporaryDirectory()as tmp:
    root=Path(tmp);out,raw=self.imported(root,params);legacy=preset(raw,'Own127.kpp',convert.Catalog(root/'legacy'),{});brush=out.brushes[0];behavior=brush['descriptor']['behavior'];self.assertNotIn('timing',behavior)
    if override.get('AirbrushOption/isAirbrushing')=='true':self.assertEqual(out.brushes,[legacy])
    else:
     self.assertEqual(behavior['modulations']['size'][0]['control'],'time')
     self.assertTrue(any(note['feature']=='sourceClock' and note['status']=='supported' for note in brush['compatibility']))
     self.assertNotIn('modulations',legacy['descriptor']['behavior'])
 def test_invalid_rate_is_rejected_and_disabled_bad_rate_does_not_activate(self):
  for rate in ['nan','-1','1001']:
   with self.subTest(rate=rate),tempfile.TemporaryDirectory()as tmp:
    root=Path(tmp);bad=authored({'PaintOpSettings/isAirbrushing':'true','PaintOpSettings/rate':rate});path=root/'bad.kpp';path.write_bytes(bad);out=convert.Catalog(root/'out');convert_krita(path,out)
    self.assertEqual(out.brushes,[]);self.assertEqual(len(out.skipped),1);self.assertIn('Native195 PaintOpSettings/rate outside finite0..1000',out.skipped[0]['reasons'][0]);self.assertEqual(out.assets,{});self.assertEqual(list(out.output.glob('*.bin')),[])
    disabled=authored({'PaintOpSettings/isAirbrushing':'false','PaintOpSettings/rate':rate});path=root/'disabled.kpp';path.write_bytes(disabled);off=convert.Catalog(root/'off');convert_krita(path,off);self.assertEqual(off.skipped,[]);self.assertEqual(len(off.brushes),1);self.assertNotIn('timing',off.brushes[0]['descriptor']['behavior'])
    valid=kpp(definition('shared.gbr'),resources='<param name="PaintOpSettings/isAirbrushing">true</param><param name="PaintOpSettings/rate">25</param>');bundle=root/'mixed.bundle'
    with zipfile.ZipFile(bundle,'w')as z:z.writestr('bad.kpp',bad);z.writestr('valid.kpp',valid);z.writestr('brushes/shared.gbr',A)
    mixed=convert.Catalog(root/'mixed');convert_krita(bundle,mixed);self.assertEqual([b['source']for b in mixed.brushes],['valid.kpp']);self.assertEqual([s['name']for s in mixed.skipped],['bad']);self.assertIn('Native195 PaintOpSettings/rate outside finite0..1000',mixed.skipped[0]['reasons'][0]);self.assertEqual(mixed.brushes[0]['descriptor']['version'],195);self.assertEqual(mixed.brushes[0]['descriptor']['behavior']['timing']['rate'],25)
    path=root/'valid.kpp';path.write_bytes(valid);control=convert.Catalog(root/'control');convert_krita(path,control,{'shared.gbr':A});self.assertTrue(control.assets);self.assertEqual(mixed.brushes,control.brushes);self.assertEqual(mixed.assets,control.assets);self.assertEqual({p.name for p in mixed.output.glob('*.bin')},{v['file']for v in control.assets.values()})
    for item in control.assets.values():self.assertEqual((mixed.output/item['file']).read_bytes(),(control.output/item['file']).read_bytes())
 def test_private_foreign_bridge_never_inherits_default_root_authority(self):
  params={'PaintOpSettings/isAirbrushing':'true','PressureRotation':'true','RotationSensor':'<params id="fuzzy"/>'};raw=authored(params)
  with tempfile.TemporaryDirectory()as tmp:
   root=Path(tmp);a=preset(raw,'Own127.kpp',convert.Catalog(root/'a'),{},_allow_texture_material=False);b=preset(raw,'Own127.kpp',convert.Catalog(root/'b'),{},_allow_texture_material=False,_default_input_policy=DEFAULT_NATIVE_INPUT_POLICY);self.assertEqual(a,b);self.assertNotIn('timing',b['descriptor']['behavior'])
 def test_default_root_supplies_recorded_time_to_independent_child(self):
  params={'PaintOpSettings/isAirbrushing':'true','PaintOpSettings/rate':'20','PressureSize':'true','SizeSensor':'<params id="fuzzy"/>','PaintOpAction':'2','MaskingBrush/Enabled':'true','MaskingBrush/UseMasterSize':'true','MaskingBrush/MasterSizeCoeff':'1','MaskingBrush/MaskingCompositeOp':'multiply','MaskingBrush/Preset/brush_definition':'<Brush type="auto_brush"><MaskGenerator type="circle" diameter="20"/></Brush>','MaskingBrush/Preset/PressureSize':'true','MaskingBrush/Preset/SizeSensor':'<params id="time" duration="720" periodic="1"/>'}
  with tempfile.TemporaryDirectory()as tmp:
   out,_=self.imported(Path(tmp),params);d=out.brushes[0]['descriptor'];self.assertIn('timing',d['behavior']);child=d['behavior']['dual']['brush'];self.assertNotIn('timing',child['behavior']);self.assertNotIn('strokeInput',child['behavior']);self.assertEqual((d['version'],child['version']),(195,190));times=[v for values in child['behavior'].get('modulations',{}).values()for v in values if v.get('control')=='time'];self.assertEqual(len(times),1);self.assertEqual((times[0]['period'],times[0]['periodic']),(720,True))
 def test_actual_cli_default_entry_used_by_api_captures_timing_without_hidden_flags(self):
  with tempfile.TemporaryDirectory()as tmp:
   root=Path(tmp);path=root/'Own127.kpp';raw=authored({'PaintOpSettings/isAirbrushing':'true','PressureSize':'true','SizeSensor':'<params id="fuzzy"/>'});path.write_bytes(raw)
   with patch.object(sys,'argv',['convert.py',str(path),'--output',str(root/'cli')]):convert.main()
   d=json.loads((root/'cli/manifest.json').read_text())['brushes'][0]['descriptor'];self.assertIn('timing',d['behavior']);self.assertGreaterEqual(d['version'],81);self.identity(d,raw)
 def test_stock_path_uses_same_default_entry_and_explicit_false_stays_false(self):
  with tempfile.TemporaryDirectory()as tmp:
   root=Path(tmp);path=root/'Own127.kpp';path.write_bytes(authored({'PaintOpSettings/isAirbrushing':'true','PressureSize':'true','SizeSensor':'<params id="fuzzy"/>'}));lock={'schemaVersion':1,'sourceCommit':'authored','kritaVersion':'authored','files':[{'path':'Own127.kpp','group':'default'}]}
   for label,flags,expected in [('default',{},True),('legacy',{'timed_input':False},False)]:
    with patch('krita_stock.verified_source',return_value=path):krita_stock.build(lock,root,root/label,**flags)
    d=json.loads((root/label/'manifest.json').read_text())['brushes'][0]['descriptor'];self.assertEqual('timing'in d['behavior'],expected)
 def test_bad_policy_flags_reject_before_output(self):
  with tempfile.TemporaryDirectory()as tmp:
   root=Path(tmp);path=root/'Own127.kpp';path.write_bytes(authored({}));out=convert.Catalog(root/'out')
   for timed in [0,1,'true',{}]:
    with self.assertRaises(ValueError):convert_krita(path,out,timed_input=timed)
   self.assertEqual(out.brushes,[]);self.assertEqual(out.assets,{})

 def test_color_smudge_default195_fuzzy_timer_and_explicit_false_paths(self):
  from test_krita import kpp
  params='<param name="PaintOpSettings/isAirbrushing">true</param><param name="PaintOpSettings/rate">20</param><param name="PressureRotation">true</param><param name="RotationUseCurve">true</param><param name="RotationSensor"><![CDATA[<params id="fuzzy"/>]]></param>'
  raw=kpp(engine='colorsmudge',resources=params)
  with tempfile.TemporaryDirectory()as tmp:
   root=Path(tmp);path=root/'OwnSmudge127.kpp';path.write_bytes(raw);default=convert.Catalog(root/'default');legacy=convert.Catalog(root/'legacy');convert_krita(path,default);convert_krita(path,legacy,timed_input=False);self.assertEqual(default.skipped,[]);self.assertEqual(legacy.skipped,[]);self.assertEqual(len(default.brushes),1);d=default.brushes[0]['descriptor'];old=legacy.brushes[0]['descriptor'];self.assertEqual((d['version'],d['behavior']['timing']['version']),(195,2));self.assertEqual(d['behavior']['timing']['rate'],20);self.assertEqual(d['behavior']['dynamics']['angle']['randomSource']['kind'],'grafettoSourceTime-v1');self.assertNotIn('timing',old['behavior']);self.assertNotIn('grafettoSourceTime-v1',json.dumps(old));self.assertNotEqual(d['id'],old['id'])
