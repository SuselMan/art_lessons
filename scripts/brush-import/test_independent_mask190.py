"""One coherent native Mask190 group: seven UI responses/resources/whole roles."""
import base64,copy,io,json,os,tempfile,unittest
from pathlib import Path
from xml.etree import ElementTree as ET
from PIL import Image,PngImagePlugin
import convert
from krita_import import convert_krita
from independent_mask190 import independent_mask190_scope,validate_independent_mask190
from test_krita_size_strength import authored
from test_child_drawing_angle120 import P

AUTO='<Brush type="auto_brush" spacing=".1"><MaskGenerator type="rect" ratio=".5" diameter="16" id="default" hfade=".5" vfade=".8" antialiasEdges="1"/></Brush>'
COMBO='<params id="sensorslist"><ChildSensor id="pressurein"/><ChildSensor id="perspective"/><ChildSensor id="rotation"/><ChildSensor id="tangentialpressure"/></params>'
PARAMS={**P,'PaintOpAction':'2','MaskingBrush/UseMasterSize':'false','MaskingBrush/Preset/brush_definition':AUTO,'MaskingBrush/Preset/PressureRotation':'true','MaskingBrush/Preset/RotationSensor':'<params id="drawingangle" lockedAngleMode="0" fanCornersEnabled="1" fanCornersStep="30"/>','MaskingBrush/Preset/PressureSize':'true','MaskingBrush/Preset/SizeSensor':COMBO,'MaskingBrush/Preset/SizeValue':'.5','MaskingBrush/Preset/PressureOpacity':'true','MaskingBrush/Preset/OpacitySensor':COMBO,'MaskingBrush/Preset/PressureFlow':'true','MaskingBrush/Preset/FlowSensor':COMBO,'MaskingBrush/Preset/PressureRatio':'true','MaskingBrush/Preset/RatioSensor':COMBO,'MaskingBrush/Preset/PressureMirror':'true','MaskingBrush/Preset/HorizontalMirrorEnabled':'true','MaskingBrush/Preset/MirrorSensor':COMBO,'MaskingBrush/Preset/PressureScatter':'true','MaskingBrush/Preset/ScatterSensor':COMBO,'MaskingBrush/Preset/ScatterValue':'.2'}
def native(tmp,patch=None,external=None):
    params={**PARAMS,**(patch or{})};raw=authored(params);path=Path(tmp)/'Own190.kpp';path.write_bytes(raw);c=convert.Catalog(Path(tmp)/'native');convert_krita(path,c,external);return raw,c
class IndependentMask190Tests(unittest.TestCase):
 def test_child_alpha_texture_retains_pressure_strength_and_erase_variant(self):
  from test_krita_hatching_texture import embedded_texture_params
  texture=ET.fromstring('<params>'+embedded_texture_params(strength=.65, mode=1, auto_invert=True)+'</params>')
  params={f"MaskingBrush/Preset/{p.get('name')}":p.text for p in texture}
  params.update({
      'MaskingBrush/Preset/Texture/Strength/UseCurve':'true',
      'MaskingBrush/Preset/Texture/Strength/Sensor':'<params id="pressure"><curve>0,0;1,1;</curve></params>',
  })
  with tempfile.TemporaryDirectory() as tmp:
   _,catalog=native(tmp,params)
   self.assertEqual(catalog.skipped,[])
   root=catalog.brushes[0]['descriptor']
   self.assertNotIn('texture',root)
   child=root['behavior']['dual']['brush']
   self.assertEqual(child['texture']['application']['mode'],'subtract')
   self.assertEqual(child['texture']['strength'],.65)
   self.assertNotEqual(child['texture']['id'],child['texture']['eraseId'])
   self.assertEqual(child['behavior']['modulations']['grainDepth'][0]['control'],'pressure')
 def test_child_height_texture_survives_without_parent_texture(self):
  from test_krita_hatching_texture import embedded_texture_params
  texture=ET.fromstring('<params>'+embedded_texture_params(strength=.65, mode=12)+'</params>')
  params={f"MaskingBrush/Preset/{p.get('name')}":p.text for p in texture}
  with tempfile.TemporaryDirectory() as tmp:
   _,catalog=native(tmp,params)
   self.assertEqual(catalog.skipped,[])
   root=catalog.brushes[0]['descriptor']
   self.assertNotIn('texture',root)
   child=root['behavior']['dual']['brush']
   self.assertEqual(child['texture']['application']['mode'],'height')
 def test_child_texture_material_keeps_its_gray_and_alpha_planes(self):
  from test_krita_hatching_texture import embedded_texture_params
  for mode,kind in ((2,'lightness'),(3,'gradient')):
   with self.subTest(mode=mode), tempfile.TemporaryDirectory() as tmp:
    texture=ET.fromstring('<params>'+embedded_texture_params(strength=.65, mode=mode, auto_invert=True)+'</params>')
    params={f"MaskingBrush/Preset/{p.get('name')}":p.text for p in texture}
    _,catalog=native(tmp,params)
    self.assertEqual(catalog.skipped,[])
    root=catalog.brushes[0]['descriptor']
    self.assertNotIn('texture',root)
    material=root['behavior']['dual']['brush']['texture']['material']
    self.assertEqual(material['kind'],kind)
    self.assertIn('alpha',material)
    self.assertIn('eraseAlpha',material)
 def test_child_keeps_its_own_tip_and_spacing_dynamics(self):
  with tempfile.TemporaryDirectory() as tmp:
   _,catalog=native(tmp,{
      'MaskingBrush/Preset/PressureSharpness':'true',
      'MaskingBrush/Preset/SharpnessUseCurve':'true',
      'MaskingBrush/Preset/SharpnessValue':'.6',
      'MaskingBrush/Preset/SharpnessSensor':'<params id="pressure"/>',
      'MaskingBrush/Preset/PressureSoftness':'true',
      'MaskingBrush/Preset/SoftnessUseCurve':'true',
      'MaskingBrush/Preset/SoftnessValue':'.8',
      'MaskingBrush/Preset/SoftnessSensor':'<params id="pressure"/>',
      'MaskingBrush/Preset/PressureSpacing':'true',
      'MaskingBrush/Preset/SpacingUseCurve':'true',
      'MaskingBrush/Preset/SpacingValue':'.75',
      'MaskingBrush/Preset/SpacingSensor':'<params id="pressure"/>',
   })
   self.assertEqual(catalog.skipped,[])
   root=catalog.brushes[0]['descriptor']
   child=root['behavior']['dual']['brush']
   self.assertNotIn('alphaThreshold',root['tip'])
   self.assertEqual(child['tip']['alphaThreshold'],{'value':.6,'softness':0})
   self.assertEqual(child['behavior']['modulations']['sharpness'][0]['control'],'pressure')
   self.assertNotIn('softness',root['behavior'])
   self.assertEqual(child['behavior']['softness'],.8)
   self.assertEqual(child['behavior']['modulations']['softness'][0]['control'],'pressure')
   self.assertNotIn('dynamics',root['behavior']['spacing'])
   self.assertEqual(child['behavior']['spacing']['dynamics'][0]['control'],'pressure')
   self.assertAlmostEqual(child['behavior']['spacing']['coefficient'],.075)
 def test_predefined_child_uses_native_spacing_when_omitted(self):
  from test_krita_variable_gih import frame
  brush='<Brush type="gbr_brush" filename="own.gbr" scale="1"{}/>'
  for attribute,expected in (('',.25),(' spacing=".1"',.1)):
   with self.subTest(attribute=attribute),tempfile.TemporaryDirectory() as tmp:
    _,catalog=native(tmp,{'MaskingBrush/Preset/brush_definition':brush.format(attribute)},
                     {'own.gbr':frame(3,3,bytes([128])*9)})
    self.assertFalse(catalog.skipped)
    child=catalog.brushes[0]['descriptor']['behavior']['dual']['brush']
    self.assertEqual(child['spacing'],expected)
    self.assertEqual(child['behavior']['spacing']['coefficient'],expected)
 def test_masking_painter_color_sources_use_their_own_resources(self):
  for source in ('pattern','lockedpattern','uniform_random','total_random','gradient'):
   with self.subTest(source=source),tempfile.TemporaryDirectory() as tmp:
    _,catalog=native(tmp,{'MaskingBrush/Preset/ColorSource/Type':source})
    if source in ('pattern','lockedpattern'):
     self.assertEqual(catalog.skipped,[])
     note=next(n for n in catalog.brushes[0]['compatibility'] if n['feature']=='masking.colorSource')
     self.assertEqual(note['status'],'supported')
     self.assertIn('plain white foreground',note['detail'])
    elif source in ('uniform_random','total_random'):
     self.assertEqual(catalog.skipped,[])
     root=catalog.brushes[0]['descriptor']
     child=root['behavior']['dual']['brush']
     self.assertEqual(child['behavior']['colorSource'],{
         'version':1,'kind':'uniformRandom' if source=='uniform_random' else 'totalRandom',
     })
     lib=catalog.write()
     env={'library':lib,'assets':{a['id']:base64.b64encode((catalog.output/a['file']).read_bytes()).decode() for a in lib['assets']}}
     path=Path(tmp)/'mask-random.grafetto-brushes.json';path.write_text(json.dumps(env))
     portable=convert.Catalog(Path(tmp)/'portable')
     convert.portable_bundle(path,portable)
     self.assertEqual(portable.brushes,catalog.brushes)
    else:
     self.assertEqual(catalog.brushes,[])
     reason=catalog.skipped[0]['reasons'][0]
     self.assertIn('masking.colorSource:',reason)
     self.assertIn(source,reason)
  with tempfile.TemporaryDirectory() as tmp:
   _,catalog=native(tmp,{'ColorSource/Type':'pattern','MaskingBrush/Preset/ColorSource/Type':'plain'})
   self.assertEqual(catalog.skipped,[])
   root=catalog.brushes[0]['descriptor']
   self.assertEqual(root['behavior']['colorSource'],{'version':1,'kind':'pattern'})
   self.assertNotIn('colorSource',root['behavior']['dual']['brush']['behavior'])
   self.assertTrue(independent_mask190_scope(root))
 def test_masking_pattern_fallback_mixes_white_with_black(self):
  with tempfile.TemporaryDirectory() as tmp:
   _,catalog=native(tmp,{
      'MaskingBrush/Preset/ColorSource/Type':'pattern',
      'MaskingBrush/Preset/PressureMix':'true',
      'MaskingBrush/Preset/MixValue':'.25',
      'MaskingBrush/Preset/MixUseCurve':'false',
   })
   self.assertEqual(catalog.skipped,[])
   root=catalog.brushes[0]['descriptor']
   child=root['behavior']['dual']['brush']
   self.assertNotIn('colorMix',root['behavior'])
   self.assertEqual(child['behavior']['colorMix'],{
      'version':2,'value':.25,'dynamic':{'control':'off','minimum':0,'jitter':0},
   })
   lib=catalog.write()
   env={'library':lib,'assets':{a['id']:base64.b64encode((catalog.output/a['file']).read_bytes()).decode() for a in lib['assets']}}
   path=Path(tmp)/'mask-mix.grafetto-brushes.json';path.write_text(json.dumps(env))
   portable=convert.Catalog(Path(tmp)/'portable')
   convert.portable_bundle(path,portable)
   self.assertEqual(portable.brushes,catalog.brushes)
 def test_primary_pixel_mix_is_kept_with_independent_mask(self):
  with tempfile.TemporaryDirectory() as tmp:
   _,catalog=native(tmp,{
      'PressureMix':'true','MixValue':'.75','MixUseCurve':'false',
   })
   self.assertEqual(catalog.skipped,[])
   root=catalog.brushes[0]['descriptor']
   self.assertEqual(root['version'],190)
   self.assertEqual(root['behavior']['colorMix']['value'],.75)
   self.assertNotIn('colorMix',root['behavior']['dual']['brush']['behavior'])
   convert.validate_portable_profile(root)
 def test_unused_master_coefficient_does_not_reject_absolute_child_size(self):
  for master in ('false','true'):
   for ratio in ('1','9','0.001'):
    with self.subTest(master=master,ratio=ratio),tempfile.TemporaryDirectory() as tmp:
     _,c=native(tmp,{'MaskingBrush/UseMasterSize':master,'MaskingBrush/MasterSizeCoeff':ratio})
     if master=='true' and ratio!='1':
      self.assertEqual(len(c.skipped),1);self.assertIn('master size',c.skipped[0]['reasons'][0]);self.assertEqual(c.brushes,[])
     else:
      self.assertEqual(c.skipped,[]);self.assertEqual(len(c.brushes),1)
      dual=c.brushes[0]['descriptor']['behavior']['dual']
      if master=='false':self.assertEqual(dual['sizePolicy'],{'kind':'resource','diameter':16.0})
      else:self.assertEqual(dual['sizePolicy'],{'kind':'master260','coefficient':1.0,'maxDiameter':3000})
 def test_absolute_size_still_validates_mask_composite_and_child_clock(self):
  for patch in ({'MaskingBrush/MaskingCompositeOp':'unknown'},{'MaskingBrush/Preset/PaintOpSettings/isAirbrushing':'true'}):
   with self.subTest(patch=patch),tempfile.TemporaryDirectory() as tmp:
    _,c=native(tmp,{'MaskingBrush/UseMasterSize':'false','MaskingBrush/MasterSizeCoeff':'9',**patch})
    self.assertEqual(len(c.skipped),1);self.assertEqual(c.brushes,[])
 def test_perspective_without_assistant_is_not_private_mask_authority(self):
  from independent_mask190 import uses_native_mask190_controls,validate_independent_mask190
  root={'version':58,'behavior':{'modulations':{'size':[{'control':'perspective','minimum':0,'jitter':0,'curve':[[0,0],[1,1]]}]}}}
  self.assertFalse(uses_native_mask190_controls(root['behavior']));self.assertFalse(validate_independent_mask190(root))
  root['behavior']['modulations']['size'][0]['control']='pressureIn'
  with self.assertRaises(ValueError):validate_independent_mask190(root)
 def test_spiked_noisy_soft_rectangle_is_supported_in_child(self):
  shape='<Brush type="auto_brush" density="1" randomness=".76"><MaskGenerator type="rect" ratio=".63" diameter="50" id="soft" spikes="3" hfade="1" vfade="1" antialiasEdges="1" softness_curve="0,1;.5,.3;1,0"/></Brush>'
  with tempfile.TemporaryDirectory() as tmp:
   _,c=native(tmp,{'MaskingBrush/Preset/brush_definition':shape})
   self.assertEqual(c.skipped,[]);child=c.brushes[0]['descriptor']['behavior']['dual']['brush']
   self.assertEqual(child['tip']['profile']['kind'],'curveRectangle');self.assertEqual(child['tip']['autoShape']['spikes'],3);self.assertEqual(child['tip']['autoNoise']['randomness'],.76)
   self.assertFalse(any(n['status']=='unsupported' for n in c.brushes[0]['compatibility']))
   convert.validate_portable_profile(c.brushes[0]['descriptor'])
 def test_root_darken_retains_sensor_and_strength_with_qualified_order(self):
  with tempfile.TemporaryDirectory() as tmp:
   _,c=native(tmp,{'PressureDarken':'true','DarkenValue':'.4','DarkenUseCurve':'true','DarkenSensor':'<params id="pressurein"/>'})
   self.assertEqual(c.skipped,[])
   b=c.brushes[0];control=b['descriptor']['behavior']['dynamics']['brightness']
   self.assertEqual(control['control'],'pressureIn');self.assertEqual(control['strength'],-.4)
   self.assertTrue(any(n['feature']=='darken' and n['status']=='approximate' for n in b['compatibility']))
   self.assertFalse(any(n['status']=='unsupported' for n in b['compatibility']))
   convert.validate_portable_profile(b['descriptor'])
 def test_antialiased_radial_curve_for_each_native_component(self):
  curve='<Brush type="auto_brush" spacing=".1"><MaskGenerator type="circle" ratio=".5" diameter="16" id="soft" hfade=".4" vfade=".4" spikes="2" antialiasEdges="1" softness_curve="0,1;1,0;"/></Brush>'
  for key in ('brush_definition','MaskingBrush/Preset/brush_definition'):
   with self.subTest(key=key),tempfile.TemporaryDirectory() as tmp:
    raw,c=native(tmp,{key:curve});self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertTrue(independent_mask190_scope(d))
    tip=(d if key=='brush_definition' else d['behavior']['dual']['brush'])['tip'];self.assertEqual(tip['profile']['kind'],'radialCurve');self.assertTrue(tip['profile']['antialias'])
    env={'library':c.write(),'assets':{aid:base64.b64encode((c.output/a['file']).read_bytes()).decode()for aid,a in c.assets.items()}}
    path=Path(tmp)/'portable.grafetto-brushes.json';path.write_text(json.dumps(env));out=convert.Catalog(Path(tmp)/'portable');convert.portable_bundle(path,out);self.assertEqual(out.brushes,c.brushes)
 def test_component_bridge_keeps_bytearray_types(self):
  from unittest.mock import patch
  from native_mask190 import lower_pair,png_preset
  from krita_import import _preset_impl
  raw=authored({**PARAMS,'MaskingBrush/Preset/Texture/Pattern/Pattern':base64.b64encode(b'YQ==').decode()})
  image=Image.open(io.BytesIO(raw));root=ET.fromstring(image.info['preset'])
  for param in root.findall('param'):
   if param.get('name')=='MaskingBrush/Preset/Texture/Pattern/Pattern':param.set('type','bytearray')
  encoded=png_preset(root);seen=[]
  def inspect(node):
   for param in node.findall('param'):
    if param.get('name')=='Texture/Pattern/Pattern':seen.append(param.get('type'))
   return png_preset(node)
  with tempfile.TemporaryDirectory() as tmp,patch('native_mask190.png_preset',side_effect=inspect):
   c=convert.Catalog(Path(tmp)/'native')
   lower_pair(encoded,'test.kpp',c,{},_preset_impl,dict(sequential_xy=False,stroke_input=False,timed_input=False,_allow_texture_material=True,_default_input_policy=None,_native_sampling_candidate=None,_primary_clock_read=False,_bristle_source_capture=None))
  self.assertEqual(seen,['bytearray'])
 def test_seven_options_native_size_source_fan_and_portable_whole(self):
  with tempfile.TemporaryDirectory()as tmp:
   raw,c=native(tmp);self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertTrue(independent_mask190_scope(d));child=d['behavior']['dual']['brush'];self.assertEqual(d['version'],190);self.assertEqual(child['version'],190);self.assertEqual(d['behavior']['dual']['sizePolicy'],{'kind':'resource','diameter':16});self.assertEqual(child['behavior']['strokeInput']['fanCorners'],{'stepDegrees':30});self.assertIn('scatter',child)
   for target in('size','opacity','flow','roundness','scatter'):self.assertIn(target,child['behavior']['modulations'])
   self.assertIn('dynamics',child['behavior']['mirror']);expr=child['behavior']['modulations']['size'][0]['combine'];self.assertEqual(expr['constant'],.5);self.assertEqual([x['control']for x in expr['scaling']],['pressureIn','perspective','tangentialPressure']);self.assertEqual(expr['additive'][0]['control'],'barrelRotation')
   lib=c.write();env={'library':lib,'assets':{a['id']:base64.b64encode((c.output/a['file']).read_bytes()).decode()for a in lib['assets']}};p=Path(tmp)/'own.grafetto-brushes.json';p.write_text(json.dumps(env));o=convert.Catalog(Path(tmp)/'portable');convert.portable_bundle(p,o);self.assertEqual(o.brushes,c.brushes)
   if os.environ.get('DURABLE190'):
    target=Path(os.environ['DURABLE190']);target.mkdir(exist_ok=True);(target/'Own190.kpp').write_bytes(raw);(target/'library.json').write_text(json.dumps(lib,indent=2));(target/'portable.json').write_text(json.dumps(env,indent=2))
 def test_ten_modes_same_assembled_scope_and_strict_orphans(self):
  from independent_mask190 import MODES
  for native_mode,canonical in MODES.items():
   with self.subTest(mode=native_mode),tempfile.TemporaryDirectory()as tmp:
    _,c=native(tmp,{'MaskingBrush/MaskingCompositeOp':native_mode});self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertEqual(d['behavior']['dual']['blendMode'],canonical);self.assertTrue(independent_mask190_scope(d))
    with self.assertRaises(ValueError):validate_independent_mask190(d['behavior']['dual']['brush'])
    for mutate in[lambda x:x.update(model='mixer'),lambda x:x['behavior']['dual']['brush'].update(filter={'kind':'invert'}),lambda x:x['behavior']['dual'].update(sizePolicy={'kind':'resource','diameter':float('nan')})]:
     bad=copy.deepcopy(d);mutate(bad);self.assertFalse(independent_mask190_scope(bad))
 def test_text_pipe_retains_repeated_UTF16_positions_and_font_warning(self):
  text='<Brush type="kis_text_brush" spacing=".2" text="ABA" font="Arial,12,-1,5,50,0,0,0,0,0" pipe="true"/>'
  with tempfile.TemporaryDirectory()as tmp:
   _,c=native(tmp,{'MaskingBrush/Preset/brush_definition':text});self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];child=d['behavior']['dual']['brush'];a=child['tip']['animation'];self.assertEqual(a['mode'],'incremental');self.assertEqual(len(a['frames']),3);self.assertEqual(a['frames'][0],a['frames'][2]);self.assertNotEqual(a['frames'][0],a['frames'][1]);self.assertTrue(any('substituted' in w for w in c.brushes[0]['warnings']))
 def test_child_text_ignores_foreign_scale(self):
  font='DejaVu Sans,12,-1,5,50,0,0,0,0,0'
  with tempfile.TemporaryDirectory() as tmp:
   sizes=[]
   for i,scale in enumerate(('1','9')):
    folder=Path(tmp)/str(i);folder.mkdir()
    tip=f'<Brush type="kis_text_brush" text="AB" font="{font}" scale="{scale}"/>'
    _,c=native(str(folder),{'MaskingBrush/Preset/brush_definition':tip,'MaskingBrush/UseMasterSize':'false'})
    self.assertFalse(c.skipped);sizes.append(c.brushes[0]['descriptor']['behavior']['dual']['sizePolicy']['diameter'])
   self.assertEqual(sizes[0],sizes[1])
 def test_child_text_native_default_and_literal_pipe(self):
  font='DejaVu Sans,12,-1,5,50,0,0,0,0,0'
  with tempfile.TemporaryDirectory() as tmp:
   results=[]
   for i,tip in enumerate((f'<Brush type="kis_text_brush" font="{font}"/>',f'<Brush type="kis_text_brush" font="{font}" text="The quick brown fox ate your text"/>')):
    (Path(tmp)/str(i)).mkdir();_,c=native(str(Path(tmp)/str(i)),{'MaskingBrush/Preset/brush_definition':tip});self.assertFalse(c.skipped);results.append(c.brushes[0]['descriptor']['behavior']['dual']['brush']['tip'])
   self.assertEqual(results[0],results[1])
   self.assertTrue(any(note['feature']=='masking.pixelTextTip' for note in c.brushes[0]['compatibility']))
   for mode in ('1','TRUE','true'):
    (Path(tmp)/("pipe-"+mode)).mkdir();_,c=native(str(Path(tmp)/("pipe-"+mode)),{'MaskingBrush/Preset/brush_definition':f'<Brush type="kis_text_brush" font="{font}" text="AB" pipe="{mode}"/>'});self.assertFalse(c.skipped)
    child=c.brushes[0]['descriptor']['behavior']['dual']['brush'];self.assertEqual(child['tip'].get('animation',{}).get('mode')=='incremental',mode=='true')
 def test_active_non_UI_flags_declined_instead_of_stripped(self):
  for patch in[{'MaskingBrush/Preset/PressureHue':'true'},{'MaskingBrush/Preset/PaintOpSettings/isAirbrushing':'true'},{'MaskingBrush/Preset/MaskingBrush/Enabled':'true'},{'MaskingBrush/MaskingCompositeOp':'invented'}]:
   with self.subTest(patch=patch),tempfile.TemporaryDirectory()as tmp:
    _,c=native(tmp,patch);self.assertTrue(c.skipped);self.assertEqual(c.brushes,[])
 def test_all_flat_selectors_and_original_colored_frame_geometry(self):
  from test_krita_variable_gih import frame,pipe
  rawframes=[frame(2,2,bytes([20,70,180,128])*4,4),frame(3,2,bytes([230,40,10,255])*6,4)]
  for mode in('constant','pressure','velocity','angular','xtilt','ytilt','random','incremental'):
   with self.subTest(mode=mode),tempfile.TemporaryDirectory()as tmp:
    patch={'MaskingBrush/Preset/brush_definition':'<Brush type="gbr_brush" filename="own.gih" brushApplication="1" scale="1" spacing=".2"/>'}
    _,c=native(tmp,patch,{'own.gih':pipe(rawframes,mode)});self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];child=d['behavior']['dual']['brush'];self.assertEqual(child['tip']['animation']['mode'],mode);self.assertIn('color',child['tip']);self.assertEqual(child['tip']['animation']['geometry']['frames'][1]['sourceWidth'],3)
    lib=c.write()
    if os.environ.get('DURABLE190'):
     target=Path(os.environ['DURABLE190'])/'pipes';target.mkdir(exist_ok=True);(target/(mode+'.json')).write_text(json.dumps(lib,indent=2))
     for a in lib['assets']:(target/a['file']).write_bytes((c.output/a['file']).read_bytes())
    env={'library':lib,'assets':{a['id']:base64.b64encode((c.output/a['file']).read_bytes()).decode()for a in lib['assets']}};path=Path(tmp)/'check.grafetto-brushes.json';path.write_text(json.dumps(env));out=convert.Catalog(Path(tmp)/'portable');convert.portable_bundle(path,out);self.assertEqual(out.brushes,c.brushes)
 def test_text_overlay_does_not_eagerly_read_unrelated_resource(self):
  from native_mask190 import lower_pair
  from krita_import import _preset_impl
  # a6ceb5274 scans map values for archive provenance; laziness lives in callable payloads.
  def unrelated():raise AssertionError('Unrelated lazy payload read')
  Lazy=lambda:{'unrelated.png':unrelated}
  with tempfile.TemporaryDirectory()as tmp:
   raw=authored(PARAMS);c=convert.Catalog(Path(tmp)/'lazy');result=lower_pair(raw,'Own190.kpp',c,Lazy(),_preset_impl,dict(sequential_xy=False,stroke_input=False,timed_input=False,_allow_texture_material=True,_default_input_policy=None,_native_sampling_candidate=None,_primary_clock_read=False,_bristle_source_capture=None));self.assertTrue(independent_mask190_scope(result['descriptor']))
 def test_forged_primitive_values_reject_before_asset_outputs(self):
  with tempfile.TemporaryDirectory()as tmp:
   _,c=native(tmp);lib=c.write();base={'library':lib,'assets':{a['id']:base64.b64encode((c.output/a['file']).read_bytes()).decode()for a in lib['assets']}}
   edits=[lambda d:d['behavior']['rendering'].update(mode='bogus'),lambda d:d['behavior']['rendering'].update(blendMode='bogus'),lambda d:d['behavior']['rendering'].update(accumulation='bogus'),lambda d:d['behavior']['dual']['brush']['behavior']['mirror'].update(horizontal=1),lambda d:d['behavior']['spacing'].update(coefficient=-1),lambda d:d.update(flowSpan=0),lambda d:d['behavior']['dual']['brush']['scatter'].update(radius=float('nan')),lambda d:d['behavior']['rotation'].update(follow='1'),lambda d:d['behavior'].update(speedInput={'version':1,'space':'canvas','maximum':30,'estimator':'grafettoEMA30ms'})]
   for i,edit in enumerate(edits):
    value=copy.deepcopy(base);edit(value['library']['brushes'][0]['descriptor']);path=Path(tmp)/'bad.grafetto-brushes.json';path.write_text(json.dumps(value));out=convert.Catalog(Path(tmp)/('rejected'+str(i)))
    with self.assertRaises(ValueError):convert.portable_bundle(path,out)
    self.assertEqual(list(out.output.iterdir()),[])
 def test_missing_font_resolver_keeps_style_and_reports_substitution(self):
  from unittest.mock import patch
  from native_mask190 import text_resource
  from PIL import ImageFont
  definition=ET.fromstring('<Brush type="kis_text_brush" text="A" font="Unavailable Own Font,12,-1,5,75,1,1,1,0,0" pipe="false"/>')
  actual=ImageFont.truetype
  with patch('native_mask190.subprocess.run',side_effect=FileNotFoundError),patch('native_mask190.ImageFont.truetype',wraps=actual)as font:
   _,warning=text_resource(definition,{});self.assertIn('BoldOblique.ttf',font.call_args.args[0]);self.assertIn('substituted',warning)
 @unittest.skipUnless(os.environ.get("OLD187188"), "External immutable187188 fixture requires OLD187188")
 def test_old187188_whole_records_remain_exact(self):
  original=Path(os.environ['OLD187188']);expected=json.loads((original/'Authored187188.grafetto-brushes.json').read_text())['library']
  with tempfile.TemporaryDirectory()as tmp:
   c=convert.Catalog(Path(tmp)/'old');convert_krita(original/'Authored187188.bundle',c);self.assertEqual(c.skipped,[]);self.assertEqual(c.write(),expected)
if __name__=='__main__':unittest.main()

class IndependentCompoundScatterTests(unittest.TestCase):
 def test_root_and_child_strength_five_roundtrip(self):
  sensors='<params id="sensorslist"><ChildSensor id="pressure"/><ChildSensor id="speed"/></params>'
  patch={'PressureScatter':'true','ScatterValue':'5','ScattercurveMode':'1','ScatterSensor':sensors,'MaskingBrush/Preset/PressureScatter':'true','MaskingBrush/Preset/ScatterValue':'5','MaskingBrush/Preset/ScattercurveMode':'1','MaskingBrush/Preset/ScatterSensor':sensors}
  with tempfile.TemporaryDirectory() as tmp:
   _,c=native(tmp,patch);self.assertEqual(c.skipped,[]);root=c.brushes[0]['descriptor'];child=root['behavior']['dual']['brush']
   for d in (root,child):
    self.assertEqual(d['scatter']['radius'],5);self.assertEqual(d['behavior']['modulations']['scatter'][0]['combine']['constant'],5)
   lib=c.write();env={'library':lib,'assets':{a['id']:base64.b64encode((c.output/a['file']).read_bytes()).decode() for a in lib['assets']}}
   p=Path(tmp)/'scatter.grafetto-brushes.json';p.write_text(json.dumps(env));o=convert.Catalog(Path(tmp)/'portable');convert.portable_bundle(p,o);self.assertEqual(o.brushes,c.brushes)
