"""Future Python gate: source KPP and portable validation for axis tilt."""
import copy,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset
from krita_tilt215 import scope,validate_tilt215
from test_krita import kpp as base_kpp

def kpp(*args, **kwargs):
 # The tilt fixture supplies SizeSensor itself; avoid duplicating the default.
 kwargs['default_size_sensor']='name="SizeSensor"' not in kwargs.get('resources','')
 return base_kpp(*args, **kwargs)

class KritaTilt215(unittest.TestCase):
 def test_versioned_clone_tilt_kpp(self):
  from krita_tilt215 import clone_versioned_scope,validate_tilt215
  axis='<param name="PressureSize">true</param><param name="SizeSensor"><![CDATA[<params id="xtilt"/>]]></param>'
  for setting,version in (('Duplicateop/CloneFromProjection',149),('Duplicateop/Healing',152),('Duplicateop/ResetSourcePoint',213)):
   options=axis+'<param name="'+setting+'">true</param>'
   with self.subTest(setting=setting),tempfile.TemporaryDirectory() as tmp:
    d=preset(kpp(engine='duplicate',resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
    self.assertEqual(d['version'],version);self.assertTrue(clone_versioned_scope(d));validate_tilt215(d,0)
    self.assertEqual(d['behavior']['modulations']['size'][0]['control'],'kritaXTiltDegrees')
 def test_ordinary_clone_tilt_kpp(self):
  options='<param name="PressureSize">true</param><param name="SizeSensor"><![CDATA[<params id="xtilt"/>]]></param>'
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(engine='duplicate',resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],215);self.assertTrue(scope(d));self.assertEqual(d['clone'],{'version':1,'moveSourcePoint':True})
   self.assertEqual(d['behavior']['modulations']['size'][0]['control'],'kritaXTiltDegrees')
 def test_native_filter_tilt192(self):
  from krita_tilt215 import filter192_scope,validate_tilt215
  options='<param name="Filter/id">invert</param><param name="PressureSize">true</param><param name="SizeSensor"><![CDATA[<params id="declination"/>]]></param>'
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(engine='filter',resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],192);self.assertTrue(filter192_scope(d));validate_tilt215(d,0)
   self.assertEqual(d['behavior']['modulations']['size'][0]['control'],'kritaDeclination')
 def test_native_smudge_tilt193(self):
  from test_color_smudge193 import native193
  from krita_tilt215 import smudge193_scope,validate_tilt215
  extra='<param name="SmudgeRateSensor"><![CDATA[<params id="xtilt"/>]]></param><param name="ColorRateSensor"><![CDATA[<params id="declination"/>]]></param>'
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(native193(extra=extra),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],193);self.assertTrue(smudge193_scope(d));validate_tilt215(d,0)
   self.assertEqual(d['mixer']['pickupDynamics'][0]['control'],'kritaXTiltDegrees')
   self.assertEqual(d['mixer']['foreground']['dynamics'][0]['control'],'kritaDeclination')
 def test_native_sketch_and_spray_tilt194_portable(self):
  from test_sketch_spray194 import native194,check_portable
  from krita_tilt215 import sketch194_scope
  for engine in ('sketchbrush','spraybrush'):
   data=native194(engine,params={'PressureSize':'true','SizeUseCurve':'true','SizeSensor':'<params id="xtilt"/>'})
   with self.subTest(engine=engine),tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);catalog=Catalog(root/'out');record=preset(data,'tilt.kpp',catalog,{})
    d=record['descriptor'];self.assertEqual(d['version'],194);self.assertTrue(sketch194_scope(d))
    self.assertEqual(d['behavior']['modulations']['size'][0]['control'],'kritaXTiltDegrees')
    check_portable(root,catalog,record)
 def test_pixel_combined_axis_and_pressure(self):
  options='<param name="PressureSize">true</param><param name="SizecurveMode">2</param><param name="SizeSensor"><![CDATA[<params id="sensorslist"><ChildSensor id="pressure"/><ChildSensor id="xtilt"/></params>]]></param>'
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],215);self.assertTrue(scope(d))
   group=d['behavior']['modulations']['size'][0]['combine'];self.assertEqual(group['mode'],'max');self.assertEqual([c['control'] for c in group['scaling']],['pressure','kritaXTiltDegrees'])
 def test_initialized_bristle_size_kpp(self):
  definition='<Brush type="auto_brush"><MaskGenerator id="default" type="circle" ratio="1" hfade=".5" vfade=".5" diameter="25" spikes="2" antialiasEdges="0"/></Brush>'
  options='<param name="PaintOpAction">1</param><param name="HairyBristle/density">100</param><param name="PressureSize">true</param><param name="SizeSensor"><![CDATA[<params id="xtilt"/>]]></param>'
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(engine='hairybrush',definition=definition,resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],215);self.assertTrue(scope(d));self.assertIn('initialization',d['bristle'])
   self.assertEqual(d['behavior']['modulations']['size'][0]['control'],'kritaXTiltDegrees')
 def test_empty_fixed_bristle_keeps_tilt_scope(self):
  definition='<Brush type="auto_brush"><MaskGenerator id="default" type="circle" ratio="1" hfade=".5" vfade=".5" diameter="25" spikes="2" antialiasEdges="0"/></Brush>'
  options='<param name="PaintOpAction">1</param><param name="HairyBristle/density">0</param><param name="PressureSize">true</param><param name="SizeSensor"><![CDATA[<params id="xtilt"/>]]></param>'
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(engine='hairybrush',definition=definition,resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['bristle']['hairs'],[]);self.assertEqual(d['version'],215);self.assertTrue(scope(d))
   self.assertEqual(d['behavior']['modulations']['size'][0]['control'],'kritaXTiltDegrees')
 def test_fixed_bristle_size_kpp(self):
  definition='<Brush type="auto_brush"><MaskGenerator id="default" type="circle" ratio="1" hfade=".5" vfade=".5" diameter="25" spikes="2" antialiasEdges="0"/></Brush>'
  options='<param name="HairyBristle/density">50</param><param name="PressureSize">true</param><param name="SizeSensor"><![CDATA[<params id="xtilt"/>]]></param>'
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(engine='hairybrush',definition=definition,resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],215);self.assertTrue(scope(d));self.assertNotIn('initialization',d['bristle'])
   self.assertEqual(d['behavior']['modulations']['size'][0]['control'],'kritaXTiltDegrees')
 def test_gaussian_and_radial_kpp(self):
  options='<param name="PressureSize">true</param><param name="SizeSensor"><![CDATA[<params id="xtilt"/>]]></param>'
  for generator,shape in (('gauss','circle'),('gauss','rect'),('soft','circle'),('soft','rect')):
   definition='<Brush type="auto_brush" spacing=".2"><MaskGenerator id="'+generator+'" type="'+shape+'" ratio="1" hfade=".5" vfade=".5" diameter="25" antialiasEdges="0"/></Brush>'
   with self.subTest(generator=generator,shape=shape),tempfile.TemporaryDirectory() as tmp:
    d=preset(kpp(definition=definition,resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
    self.assertEqual(d['version'],215);self.assertTrue(scope(d))
    self.assertEqual(d['behavior']['modulations']['size'][0]['control'],'kritaXTiltDegrees')
 def test_declination_kpp_for_pixel_deform_curve_and_hatching(self):
  cases=(('paintbrush','Size','behavior','modulations','size'),('deformbrush','Size','behavior','modulations','size'),('curvebrush','Line width','curveTrace','dynamics','width'),('hatchingbrush','Thickness','hatching','dynamics','thickness'))
  for engine,option,section,group,key in cases:
   options='<param name="Pressure'+option+'">true</param><param name="'+option+'Sensor"><![CDATA[<params id="declination"/>]]></param>'
   with self.subTest(engine=engine),tempfile.TemporaryDirectory() as tmp:
    d=preset(kpp(engine=engine,resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
    self.assertEqual(d['version'],215);self.assertTrue(scope(d))
    self.assertEqual(d[section][group][key][0]['control'],'kritaDeclination')
 def test_hatching_texture_strength_kpp(self):
  from test_krita_hatching_texture import embedded_texture_params
  options=embedded_texture_params()+'<param name="Texture/Strength/Sensor"><![CDATA[<params id="ytilt"/>]]></param>'
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(engine='hatchingbrush',resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],215);self.assertTrue(scope(d))
   self.assertEqual(d['behavior']['modulations']['grainDepth'][0]['control'],'kritaYTiltDegrees')
 def test_hatching_axes_kpp(self):
  options='<param name="Hatching/separationintervals">2</param>'+''.join('<param name="Pressure'+option+'">true</param><param name="'+option+'Sensor"><![CDATA[<params id="'+axis+'"/>]]></param>' for option,axis in (('Angle','xtilt'),('Crosshatching','ytilt'),('Separation','xtilt'),('Thickness','ytilt')))
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(engine='hatchingbrush',resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],215);self.assertTrue(scope(d))
   for key,control in (('angle','kritaXTiltDegrees'),('cross','kritaYTiltDegrees'),('separation','kritaXTiltDegrees'),('thickness','kritaYTiltDegrees')):self.assertEqual(d['hatching']['dynamics'][key][0]['control'],control)
 def test_curve_line_width_and_curve_opacity(self):
  options=''.join('<param name="Pressure'+option+'">true</param><param name="'+option+'Sensor"><![CDATA[<params id="'+axis+'"/>]]></param>' for option,axis in (('Line width','xtilt'),('Curves opacity','ytilt')))
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(engine='curvebrush',resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],215);self.assertTrue(scope(d))
   self.assertEqual(d['curveTrace']['dynamics']['width'][0]['control'],'kritaXTiltDegrees')
   self.assertEqual(d['curveTrace']['dynamics']['opacity'][0]['control'],'kritaYTiltDegrees')
 def test_alpha_texture_strength_kpp(self):
  import io
  from PIL import Image
  out=io.BytesIO();Image.new('L',(2,2),128).save(out,format='PNG')
  options='<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">grain.png</param><param name="PressureTexture/Strength/">true</param><param name="Texture/Strength/Sensor"><![CDATA[<params id="ytilt"/>]]></param>'
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(resources=options),'tilt.kpp',Catalog(Path(tmp)),{'grain.png':out.getvalue()})['descriptor']
   self.assertEqual(d['version'],215);self.assertTrue(scope(d))
   self.assertEqual(d['behavior']['modulations']['grainDepth'][0]['control'],'kritaYTiltDegrees')
 def test_clone_alpha_texture_strength_kpp(self):
  from krita_tilt215 import clone_versioned_scope,validate_tilt215
  import io
  from PIL import Image
  out=io.BytesIO();Image.new('L',(2,2),128).save(out,format='PNG')
  options='<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">grain.png</param><param name="PressureTexture/Strength/">true</param><param name="Texture/Strength/Sensor"><![CDATA[<params id="ytilt"/>]]></param>'
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(engine='duplicate',resources=options),'tilt.kpp',Catalog(Path(tmp)),{'grain.png':out.getvalue()})['descriptor']
   self.assertEqual(d['version'],218);self.assertTrue(clone_versioned_scope(d));validate_tilt215(d,0)
   self.assertEqual(d['behavior']['modulations']['grainDepth'][0]['control'],'kritaYTiltDegrees')
 def test_alpha_texture_other_modes_kpp(self):
  import io
  from PIL import Image
  out=io.BytesIO();Image.new('L',(2,2),128).save(out,format='PNG')
  for mode in (4,5,6,7,8,9,10,11):
   options='<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">grain.png</param><param name="Texture/Pattern/TexturingMode">'+str(mode)+'</param><param name="PressureTexture/Strength/">true</param><param name="Texture/Strength/Sensor"><![CDATA[<params id="ytilt"/>]]></param>'
   with self.subTest(mode=mode),tempfile.TemporaryDirectory() as tmp:
    d=preset(kpp(resources=options),'tilt.kpp',Catalog(Path(tmp)),{'grain.png':out.getvalue()})['descriptor']
    self.assertEqual(d['version'],215);self.assertTrue(scope(d))
    self.assertEqual(d['behavior']['modulations']['grainDepth'][0]['control'],'kritaYTiltDegrees')
 def test_deform_current_source_kpp(self):
  options='<param name="PressureSize">true</param><param name="SizeSensor"><![CDATA[<params id="xtilt"/>]]></param>'
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(engine='deformbrush',resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],215);self.assertTrue(scope(d))
   self.assertEqual(d['behavior']['modulations']['size'][0]['control'],'kritaXTiltDegrees')
 def test_hsv_axis_kpp(self):
  for option,target in (('h','hue'),('s','saturation'),('v','value')):
   options='<param name="Pressure'+option+'">true</param><param name="'+option+'Sensor"><![CDATA[<params id="xtilt"/>]]></param>'
   with self.subTest(option=option),tempfile.TemporaryDirectory() as tmp:
    d=preset(kpp(resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
    self.assertEqual(d['version'],215);self.assertTrue(scope(d))
    self.assertEqual(d['behavior']['colorAdjustment'][target]['control'],'kritaXTiltDegrees')
 def test_hue_declination_with_strength(self):
  options='<param name="Pressureh">true</param><param name="hValue">0.25</param><param name="hSensor"><![CDATA[<params id="declination"/>]]></param>'
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
   h=d['behavior']['colorAdjustment']['hue']
   self.assertEqual((h['control'],h['strength']),('kritaDeclination',.25))
 def test_hue_with_signed_axis_sum(self):
  from portable_dynamics import validate_portable_dynamics
  options='<param name="Pressureh">true</param><param name="hValue">0.25</param><param name="hcurveMode">1</param><param name="hSensor"><![CDATA[<params id="sensorslist"><ChildSensor id="xtilt"/><ChildSensor id="pressure"/></params>]]></param>'
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
   h=d['behavior']['colorAdjustment']['hue']
   validate_portable_dynamics([h])
   self.assertEqual((h['combine']['mode'],h['combine']['constant']),('sum',.25))
   self.assertEqual([c['control'] for c in h['combine']['scaling']],['kritaXTiltDegrees','pressure'])
 def test_rotation_kpp(self):
  options='<param name="PressureRotation">true</param><param name="RotationSensor"><![CDATA[<params id="xtilt"/>]]></param>'
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],215);self.assertTrue(scope(d))
   self.assertEqual(d['behavior']['rotation']['composition']['scaling'][0]['control'],'kritaXTiltDegrees')
 def test_sharpness_kpp(self):
  options='<param name="PressureSharpness">true</param><param name="SharpnessSensor"><![CDATA[<params id="xtilt"/>]]></param><param name="SharpnessValue">.8</param>'
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],215);self.assertTrue(scope(d))
   self.assertEqual(d['behavior']['modulations']['sharpness'][0]['control'],'kritaXTiltDegrees')
 def test_softness_kpp_and_default_speed_input(self):
  options='<param name="PressureSoftness">true</param><param name="SoftnessSensor"><![CDATA[<params id="ytilt"/>]]></param><param name="SoftnessValue">.8</param>'
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],215);self.assertTrue(scope(d))
   self.assertEqual(d['behavior']['speedInput']['maximum'],30)
   self.assertEqual(d['behavior']['modulations']['softness'][0]['control'],'kritaYTiltDegrees')
 def test_scatter_kpp(self):
  options='<param name="PressureScatter">true</param><param name="ScatterSensor"><![CDATA[<params id="ytilt"/>]]></param><param name="ScatterValue">.7</param>'
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],215);self.assertTrue(scope(d))
   self.assertEqual(d['behavior']['modulations']['scatter'][0]['control'],'kritaYTiltDegrees')
 def test_ratio_spacing_and_mirror_kpp(self):
  options=''.join('<param name="Pressure'+option+'">true</param><param name="'+option+'Sensor"><![CDATA[<params id="xtilt"/>]]></param>' for option in ('Ratio','Spacing','Mirror'))
  options+='<param name="HorizontalMirrorEnabled">true</param>'
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(resources=options),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],215);self.assertTrue(scope(d))
   self.assertEqual(d['behavior']['modulations']['roundness'][0]['control'],'kritaXTiltDegrees')
   self.assertEqual(d['behavior']['spacing']['dynamics'][0]['control'],'kritaXTiltDegrees')
   self.assertEqual(d['behavior']['mirror']['dynamics'][0]['control'],'kritaXTiltDegrees')
 def test_public_kpp_opacity_and_flow(self):
  extra=''.join('<param name="Pressure'+option+'">true</param><param name="'+option+'Sensor"><![CDATA[<params id="'+axis+'"/>]]></param>' for option,axis in (('Size','xtilt'),('Opacity','xtilt'),('Flow','ytilt')))
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(resources=extra),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],215);self.assertTrue(scope(d))
   self.assertEqual(d['behavior']['modulations']['opacity'][0]['control'],'kritaXTiltDegrees')
   self.assertEqual(d['behavior']['modulations']['size'][0]['control'],'kritaXTiltDegrees')
   self.assertEqual(d['behavior']['modulations']['flow'][0]['control'],'kritaYTiltDegrees')
   validate_tilt215(d,0)
   for change in ('version','grainDepth','nested'):
    bad=copy.deepcopy(d)
    if change=='version':
     bad['version']=27
     bad['behavior']['modulations']['opacity'][0]['control']='kritaTiltX'  # historical gated control
    if change=='grainDepth':bad['behavior']['modulations']['grainDepth']=bad['behavior']['modulations'].pop('opacity')
    with self.assertRaises(ValueError):validate_tilt215(bad,1 if change=='nested' else 0)
