import unittest,tempfile,json,base64,copy,subprocess
from pathlib import Path
from test_krita import kpp
from test_sketch_gih174 import pipe174
from brush_contract import Catalog,finalize_identity
from krita_import import preset
from convert import portable_bundle
BUILDUP_MASK_872='#872 line 138: Krita never paints the masking brush in Build-up, so this historical Build-up dual scope is unreachable'
def assert_historical_portable_and_new_scope(test,old,old_catalog,new,new_catalog,mode,selector,tmp,source):
 """Keep exact pinned records portable while validating deliberately new imports."""
 old_before=copy.deepcopy(old);old_catalog.brushes.append(old)
 lib=old_catalog.write();env={'library':lib,'assets':{a['id']:base64.b64encode((old_catalog.output/a['file']).read_bytes()).decode() for a in lib['assets']}}
 path=Path(tmp)/'historical.json';path.write_text(json.dumps(env));historical=Catalog(Path(tmp)/'historical');portable_bundle(path,historical)
 test.assertEqual(historical.brushes,[old_before]);test.assertEqual(historical.write()['assets'],lib['assets']);test.assertEqual(old,old_before)
 d=new['descriptor'];child=d['behavior']['dual']['brush'];old_child=old['descriptor']['behavior']['dual']['brush']
 test.assertEqual(d['version'],184 if mode.startswith('hard_mix') else 190)
 test.assertEqual(d['behavior']['dual']['blendMode'],{'hard_mix_softer_photoshop':'hardMixSofterPhotoshop','hard_mix_photoshop':'hardMixPhotoshopAlpha'}.get(mode,mode))
 test.assertEqual(child['tip']['animation']['mode'],selector)
 test.assertEqual(child['tip']['animation']['frames'],old_child['tip']['animation']['frames'])
 test.assertEqual(d['opacityByPressure'],[[0,0],[1,1]]);test.assertEqual(d['flowByPressure'],[[0,0],[1,1]])
 # Compare the entire descriptor after explicitly enumerating known changes.
 # The alphaDarken -> directOver difference is not proven equivalent to Krita.
 expected=copy.deepcopy(old['descriptor']);expected_child=expected['behavior']['dual']['brush']
 test.assertEqual(expected['version'],184 if mode.startswith('hard_mix') else 27)
 test.assertEqual(expected_child['version'],91 if selector in ('constant','pressure') else 27)
 test.assertEqual(expected_child['behavior']['rendering']['accumulation'],'alphaDarken')
 test.assertEqual(child['behavior']['rendering']['accumulation'],'alphaDarken' if mode.startswith('hard_mix') else 'directOver')
 if not mode.startswith('hard_mix'):
  expected['version']=190;expected_child['version']=190;expected_child['behavior']['rendering']['accumulation']='directOver'
 for key in ('opacityByPressure','flowByPressure'):
  test.assertEqual(expected[key],[[0,1],[1,1]]);test.assertEqual(expected_child[key],[[0,1],[1,1]])
  test.assertEqual(child[key],[[0,0],[1,1]]);expected[key]=[[0,0],[1,1]];expected_child[key]=[[0,0],[1,1]]
 test.assertNotEqual(expected_child['id'],child['id']);expected_child['id']=child['id']
 expected['id']=d['id'];test.assertEqual(expected,d)
 test.assertEqual(finalize_identity(copy.deepcopy(d),source)['id'],d['id'])
 for key in ('name','source','preview','sourceDefaults'):test.assertEqual(old.get(key),new.get(key))
 old_notes=[x for x in old['compatibility'] if not(mode in ('multiply','subtract','darken') and x['feature']=='maskingBrush')]
 added={'OpacityCurve','FlowCurve','masking.OpacityCurve','masking.FlowCurve'}|({'masking190'} if not mode.startswith('hard_mix') else set())
 test.assertEqual([x for x in new['compatibility'] if x['feature'] not in added],old_notes)
 test.assertEqual({x['feature'] for x in new['compatibility'] if x['feature'] in added},added)
 # Current generic190 flattens and deduplicates child warnings; compatibility
 # retains their masking.* labels. This known diagnostic discrepancy is
 # asserted as-is, not treated as native equivalence or as a desired outcome.
 if not mode.startswith('hard_mix'):
  root_added=[x['feature']+': '+x['detail'] for x in new['compatibility'] if x['feature'] in ('OpacityCurve','FlowCurve') and x['status']!='supported']
  legacy=[w.removeprefix('masking.') for w in old['warnings'] if not w.startswith('maskingBrush:')]
  expected_warnings=list(dict.fromkeys(legacy[:2]+root_added+legacy[2:]))
 else:
  expected_warnings=old['warnings'][:2]+[x['feature']+': '+x['detail'] for x in new['compatibility'] if x['feature'] in ('OpacityCurve','FlowCurve') and x['status']!='supported']+old['warnings'][2:4]+[x['feature']+': '+x['detail'] for x in new['compatibility'] if x['feature'] in ('masking.OpacityCurve','masking.FlowCurve') and x['status']!='supported']+old['warnings'][4:]
 test.assertEqual(new['warnings'],expected_warnings)
 for aid in child['tip']['animation']['frames']:
  test.assertEqual((new_catalog.output/new_catalog.assets[aid]['file']).read_bytes(),(old_catalog.output/old_catalog.assets[aid]['file']).read_bytes())
 new_catalog.brushes.append(new);lib=new_catalog.write();env={'library':lib,'assets':{a['id']:base64.b64encode((new_catalog.output/a['file']).read_bytes()).decode()for a in lib['assets']}}
 path=Path(tmp)/'new.json';path.write_text(json.dumps(env));roundtrip=Catalog(Path(tmp)/'new-roundtrip');portable_bundle(path,roundtrip);test.assertEqual(roundtrip.brushes,[new])

class AnimatedAlphaChild184Tests(unittest.TestCase):
 def raw(self,mode='hard_mix_softer_photoshop'):
  options='<param name="PaintOpAction">1</param><param name="MaskingBrush/Enabled">true</param><param name="MaskingBrush/MaskingCompositeOp">'+mode+'</param><param name="MaskingBrush/Preset/brush_definition"><![CDATA[<Brush type="gbr_brush" filename="own184.gih" scale="1" ColorAsMask="1"/>]]></param>'
  return kpp(resources=options)
 @unittest.skip(BUILDUP_MASK_872)
 def test_native_frames_child_rank_modes_and_whole_portable(self):
  for mode in('hard_mix_softer_photoshop','hard_mix_photoshop'):
   for selector in('constant','incremental','pressure'):
    with self.subTest(mode=mode,selector=selector),tempfile.TemporaryDirectory()as tmp:
     c=Catalog(Path(tmp)/'native');record=preset(self.raw(mode),'Own184.kpp',c,{'own184.gih':pipe174(selector)});c.brushes.append(record);d=record['descriptor'];self.assertEqual(d['version'],184);a=d['behavior']['dual']['brush']['tip']['animation'];self.assertEqual(a['mode'],selector);self.assertEqual(len(a['frames']),2)
     if selector=='pressure':self.assertEqual(a['rank'],2)
     for right,aid in enumerate(a['frames']):self.assertEqual((c.output/c.assets[aid]['file']).read_bytes(),bytes(255 if(x>=2)==bool(right)else 0 for y in range(4)for x in range(4)))
     lib=c.write();env={'library':lib,'assets':{a['id']:base64.b64encode((c.output/a['file']).read_bytes()).decode()for a in lib['assets']}};p=Path(tmp)/'portable.json';p.write_text(json.dumps(env));out=Catalog(Path(tmp)/'roundtrip');portable_bundle(p,out);self.assertEqual(out.brushes,[record]);self.assertEqual(out.write()['assets'],lib['assets'])
 @unittest.skip(BUILDUP_MASK_872)
 def test_new_scopes_keep_random_angular_and_unequal_frames(self):
  from animated_alpha_child184 import validate_animated_alpha_child184
  for selector,dims,version in [('random',(4,4),185),('angular',(4,4),190),('incremental',(8,4),190)]:
   with self.subTest(selector=selector,dims=dims),tempfile.TemporaryDirectory()as tmp:
    c=Catalog(Path(tmp)/'native');r=preset(self.raw(),'Own184.kpp',c,{'own184.gih':pipe174(selector,dims=dims)});d=r['descriptor'];self.assertEqual(d['version'],version);self.assertEqual(d['behavior']['dual']['brush']['tip']['animation']['mode'],selector)
    forged=copy.deepcopy(d);forged['version']=184
    with self.assertRaises(ValueError):validate_animated_alpha_child184(forged,asset_sizes={aid:a['size']for aid,a in c.assets.items()})
    c.brushes.append(r);lib=c.write();env={'library':lib,'assets':{a['id']:base64.b64encode((c.output/a['file']).read_bytes()).decode()for a in lib['assets']}};p=Path(tmp)/'roundtrip.json';p.write_text(json.dumps(env));out=Catalog(Path(tmp)/'portable');portable_bundle(p,out);self.assertEqual(out.brushes,[r])
 @unittest.skip(BUILDUP_MASK_872)
 def test_existing_generic_selectors_old_portable_and_new_190(self):
  pin='552830b280f00842b535e9dc5580f11da0c9f9a4';ns={'__name__':'baseline_import'};code=subprocess.check_output(['git','show',pin+':scripts/brush-import/krita_import.py']);exec(compile(code,'krita_import.py','exec'),ns)
  for mode in('multiply','subtract','darken'):
   for selector in('constant','incremental','pressure','random'):
    with self.subTest(mode=mode,selector=selector),tempfile.TemporaryDirectory()as tmp:
     raw=self.raw(mode);resources={'own184.gih':pipe174(selector)};old_catalog=Catalog(Path(tmp)/'old');new_catalog=Catalog(Path(tmp)/'new');old=ns['preset'](raw,'Old.kpp',old_catalog,resources);new=preset(raw,'Old.kpp',new_catalog,resources);assert_historical_portable_and_new_scope(self,old,old_catalog,new,new_catalog,mode,selector,tmp,raw)
 @unittest.skip(BUILDUP_MASK_872)
 def test_static168_and_original151_old_portable_and_new_curves(self):
  from test_dual_mask168 import DualMask168Tests
  from PIL import Image
  import io
  ns={'__name__':'baseline_import'};code=subprocess.check_output(['git','show','552830b280f00842b535e9dc5580f11da0c9f9a4:scripts/brush-import/krita_import.py']);exec(compile(code,'krita_import.py','exec'),ns)
  png=io.BytesIO();Image.new('RGBA',(2,2),(200,100,50,128)).save(png,format='PNG')
  mask='<Brush type="auto_brush" spacing="0.3" angle="0"><MaskGenerator type="circle" ratio="1" hfade="1" vfade="1"/></Brush>'
  options='<param name="MaskingBrush/Enabled">true</param><param name="MaskingBrush/MaskingCompositeOp">multiply</param><param name="MaskingBrush/Preset/brush_definition"><![CDATA['+mask+']]></param>'
  examples=[(DualMask168Tests().raw(),{}),(kpp('<Brush type="png_brush" filename="own151.png" brushApplication="1"/>',resources=options),{'own151.png':png.getvalue()})]
  for raw,resources in examples:
   with tempfile.TemporaryDirectory()as tmp:
    old_catalog=Catalog(Path(tmp)/'old');new_catalog=Catalog(Path(tmp)/'new');old=ns['preset'](raw,'Old.kpp',old_catalog,resources);new=preset(raw,'Old.kpp',new_catalog,resources);old_before=copy.deepcopy(old)
    old_catalog.brushes.append(old);lib=old_catalog.write();env={'library':lib,'assets':{a['id']:base64.b64encode((old_catalog.output/a['file']).read_bytes()).decode()for a in lib['assets']}};path=Path(tmp)/'historical.json';path.write_text(json.dumps(env));saved=Catalog(Path(tmp)/'saved');portable_bundle(path,saved);self.assertEqual(saved.brushes,[old_before]);self.assertEqual(old,old_before)
    original=copy.deepcopy(old['descriptor']);current=copy.deepcopy(new['descriptor']);self.assertIn(current['version'],(151,168));self.assertEqual(original['version'],current['version'])
    for x in (original,current):
     x.pop('id');x['behavior']['dual']['brush'].pop('id')
    for key in ('opacityByPressure','flowByPressure'):
     self.assertEqual(original[key],[[0,1],[1,1]]);self.assertEqual(current[key],[[0,0],[1,1]]);original[key]=current[key]
     self.assertEqual(original['behavior']['dual']['brush'][key],[[0,1],[1,1]]);self.assertEqual(current['behavior']['dual']['brush'][key],[[0,0],[1,1]]);original['behavior']['dual']['brush'][key]=current['behavior']['dual']['brush'][key]
    self.assertEqual(original,current);new_catalog.brushes.append(new);lib=new_catalog.write();env={'library':lib,'assets':{a['id']:base64.b64encode((new_catalog.output/a['file']).read_bytes()).decode()for a in lib['assets']}};path=Path(tmp)/'new.json';path.write_text(json.dumps(env));roundtrip=Catalog(Path(tmp)/'roundtrip');portable_bundle(path,roundtrip);self.assertEqual(roundtrip.brushes,[new])
 @unittest.skip(BUILDUP_MASK_872)
 def test_malformed_behavior_and_dual_are_false_and_portable_valueerror(self):
  from dual_mask168 import pixel_alpha_dual168_scope
  for value in(None,False,1,'bad',[],{'behavior':None},{'behavior':[]},{'behavior':'bad'},{'behavior':{'dual':None}},{'behavior':{'dual':[]}},{'behavior':{'dual':'bad'}}):self.assertFalse(pixel_alpha_dual168_scope(value))
  with tempfile.TemporaryDirectory()as tmp:
   c=Catalog(Path(tmp)/'native');record=preset(self.raw(),'Own184.kpp',c,{'own184.gih':pipe174()});c.brushes.append(record);self.assertTrue(pixel_alpha_dual168_scope(record['descriptor']));lib=c.write();env={'library':lib,'assets':{a['id']:base64.b64encode((c.output/a['file']).read_bytes()).decode()for a in lib['assets']}}
   for key in('behavior','dual'):
    for i,value in enumerate((None,False,1,'bad',[])):
     bad=copy.deepcopy(env);d=bad['library']['brushes'][0]['descriptor']
     if key=='behavior':d['behavior']=value
     else:d['behavior']['dual']=value
     self.assertFalse(pixel_alpha_dual168_scope(d));p=Path(tmp)/(key+str(i)+'.json');p.write_text(json.dumps(bad));out=Catalog(Path(tmp)/(key+str(i)))
     with self.subTest(key=key,value=value),self.assertRaises(ValueError):portable_bundle(p,out)
     self.assertFalse(out.brushes);self.assertFalse(out.assets)
 @unittest.skip(BUILDUP_MASK_872)
 def test_portable_wrong_scope_is_atomic(self):
  with tempfile.TemporaryDirectory()as tmp:
   c=Catalog(Path(tmp)/'native');record=preset(self.raw(),'Own184.kpp',c,{'own184.gih':pipe174()});c.brushes.append(record);lib=c.write();env={'library':lib,'assets':{a['id']:base64.b64encode((c.output/a['file']).read_bytes()).decode()for a in lib['assets']}}
   for case in('random','version','inline','color','geometry','rank'):
    bad=copy.deepcopy(env);d=bad['library']['brushes'][0]['descriptor'];child=d['behavior']['dual']['brush'];a=child['tip']['animation']
    if case=='random':a['mode']='random'
    elif case=='version':d['version']=168
    elif case=='inline':d['behavior']['dual']['sampling']='inline'
    elif case=='color':child['tip']['color']={'planes':a['frames']+[a['frames'][0]]}
    elif case=='geometry':a['geometry']={'version':1,'frames':[]}
    else:a['mode']='pressure';a['rank']=2.5
    p=Path(tmp)/(case+'.json');p.write_text(json.dumps(bad));out=Catalog(Path(tmp)/case)
    with self.subTest(case=case),self.assertRaises(ValueError):portable_bundle(p,out)
    self.assertFalse(out.brushes);self.assertFalse(out.assets)
if __name__=='__main__':unittest.main()
