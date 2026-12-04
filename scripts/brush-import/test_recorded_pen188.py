import unittest,tempfile,io,json,base64,copy
from pathlib import Path
from PIL import Image,PngImagePlugin
from xml.etree import ElementTree as ET
import convert
from krita_import import convert_krita
from recorded_pen188 import recorded_pen188_scope

def authored(option,sensor,extra=None):
 p={'PaintOpAction':'1','CompositeOp':'normal','PressureSize':'false','PressureRotation':'false','PressureOpacity':'false','brush_definition':'<Brush type="auto_brush" spacing=".1"><MaskGenerator type="circle" ratio="1" diameter="4"/></Brush>','Pressure'+option:'true',option+'UseCurve':'true',option+'UseSameCurve':'true',option+'commonCurve':'0,0;1,1;',option+'Value':'.5',option+'Sensor':sensor,**(extra or{})};root=ET.Element('Preset',name='Own188',paintopid='paintbrush',version='5.0')
 for k,v in p.items():ET.SubElement(root,'param',name=k,type='bool'if v in('true','false')else'string').text=v
 meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',ET.tostring(root,encoding='unicode'));out=io.BytesIO();Image.new('RGBA',(2,2),(255,255,255,255)).save(out,format='PNG',pnginfo=meta);return out.getvalue()
class RecordedPen188Tests(unittest.TestCase):
 def convert(self,tmp,option='Size',sensor='<params id="rotation"/>',extra=None):
  f=Path(tmp)/'Own188.kpp';f.write_bytes(authored(option,sensor,extra));c=convert.Catalog(Path(tmp)/'native');convert_krita(f,c);return c
 def test_native_three_targets_both_sensor_domains_and_curve_constant_preserved(self):
  for option in('Size','Opacity','Flow','Rotation'):
   for sensor in('rotation','tangentialpressure'):
    with self.subTest(option=option,sensor=sensor),tempfile.TemporaryDirectory()as tmp:
     c=self.convert(tmp,option,'<params id="'+sensor+'"/>');self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertEqual(d['version'],188);self.assertTrue(recorded_pen188_scope(d))
     if option=='Rotation':self.assertEqual(d['behavior']['rotation']['composition']['strength'],.5)
     elif sensor=='rotation':self.assertEqual(d['behavior']['modulations'][option.lower()][0]['combine']['constant'],.5)
 def test_drawing_angle_combines_with_recorded_pen_inputs(self):
  sensor = ('<params id="sensorslist"><ChildSensor id="tangentialpressure"/>'
            '<ChildSensor id="drawingangle" angleOffset="15" lockedAngleMode="1"/>'
            '<ChildSensor id="rotation"/></params>')
  with tempfile.TemporaryDirectory() as tmp:
   catalog = self.convert(tmp, 'Rotation', sensor)
   self.assertEqual(catalog.skipped, [])
   descriptor = catalog.brushes[0]['descriptor']
   self.assertTrue(recorded_pen188_scope(descriptor))
   behavior = descriptor['behavior']
   self.assertEqual(behavior['strokeInput'], {'version': 1, 'initialDirection': 'cursorHistory'})
   rotation = behavior['rotation']['composition']
   self.assertEqual(rotation['absolute'], {'locked': True, 'angleOffset': 15, 'curve': [[0, 0], [1, 1]]})
   self.assertEqual(rotation['additive'][0]['control'], 'barrelRotation')
   self.assertEqual(rotation['scaling'][0]['control'], 'tangentialPressure')
 def test_rotation_retains_max_pressure_with_recorded_pen(self):
  sensor = ('<params id="sensorslist"><ChildSensor id="tangentialpressure"/>'
            '<ChildSensor id="rotation"/><ChildSensor id="pressurein"/></params>')
  with tempfile.TemporaryDirectory() as tmp:
   catalog = self.convert(tmp, 'Rotation', sensor)
   self.assertEqual(catalog.skipped, [])
   descriptor = catalog.brushes[0]['descriptor']
   self.assertTrue(recorded_pen188_scope(descriptor))
   rotation = descriptor['behavior']['rotation']['composition']
   self.assertEqual([x['control'] for x in rotation['additive']], ['barrelRotation'])
   self.assertEqual([x['control'] for x in rotation['scaling']], ['pressureIn','tangentialPressure'])

 def test_size_preserves_max_pressure_with_native_recorded_pen_group(self):
  sensor = ('<params id="sensorslist"><ChildSensor id="tangentialpressure"/>'
            '<ChildSensor id="rotation"/><ChildSensor id="pressurein"/></params>')
  with tempfile.TemporaryDirectory() as tmp:
   catalog = self.convert(tmp, 'Size', sensor, {'SizecurveMode': '4'})
   self.assertEqual(catalog.skipped, [])
   descriptor = catalog.brushes[0]['descriptor']
   self.assertTrue(recorded_pen188_scope(descriptor))
   group = descriptor['behavior']['modulations']['size'][0]['combine']
   self.assertEqual(group['mode'], 'difference')
   self.assertEqual([x['control'] for x in group['additive']], ['barrelRotation'])
   self.assertEqual([x['control'] for x in group['scaling']], ['pressureIn','tangentialPressure'])

 def test_native_perspective_curve_survives_with_recorded_pen_and_pressure_history(self):
  sensor = ('<params id="sensorslist"><ChildSensor id="perspective"/>'
            '<ChildSensor id="rotation"/><ChildSensor id="tangentialpressure"/>'
            '<ChildSensor id="pressurein"/></params>')
  with tempfile.TemporaryDirectory() as tmp:
   catalog = self.convert(tmp, 'Flow', sensor, {'FlowcommonCurve': '0,1;1,0.25;'})
   self.assertEqual(catalog.skipped, [])
   descriptor = catalog.brushes[0]['descriptor']
   self.assertTrue(recorded_pen188_scope(descriptor))
   group = descriptor['behavior']['modulations']['flow'][0]['combine']
   self.assertEqual([x['control'] for x in group['scaling']], ['pressureIn','tangentialPressure','perspective'])
   self.assertAlmostEqual(group['scaling'][-1]['curve']['samples'][-1], 0.25)

 def test_size_uses_native_signed_tilt_with_tangential_pressure(self):
  sensor = ('<params id="sensorslist"><ChildSensor id="xtilt"/>'
            '<ChildSensor id="tangentialpressure"/></params>')
  with tempfile.TemporaryDirectory() as tmp:
   catalog = self.convert(tmp, 'Size', sensor)
   self.assertEqual(catalog.skipped, [])
   descriptor = catalog.brushes[0]['descriptor']
   self.assertTrue(recorded_pen188_scope(descriptor))
   group = descriptor['behavior']['modulations']['size'][0]['combine']
   self.assertEqual(group['mode'], 'product')
   self.assertEqual([x['control'] for x in group['scaling']], ['tangentialPressure','kritaXTiltDegrees'])

 def test_size_preserves_signed_ascension_and_keyed_fuzzy_stroke(self):
  sensor = ('<params id="sensorslist"><ChildSensor id="fuzzystroke"/>'
            '<ChildSensor id="rotation"/><ChildSensor id="ascension"/></params>')
  with tempfile.TemporaryDirectory() as tmp:
   catalog = self.convert(tmp, 'Size', sensor)
   self.assertEqual(catalog.skipped, [])
   descriptor = catalog.brushes[0]['descriptor']
   self.assertTrue(recorded_pen188_scope(descriptor))
   group = descriptor['behavior']['modulations']['size'][0]['combine']
   self.assertEqual([x['control'] for x in group['additive']], ['tiltDirection','barrelRotation','strokeRandom'])
   self.assertEqual(group['additive'][-1]['randomSource'], {'kind':'qt6Taus88','key':'SizeFuzzyStroke'})

 def test_size_preserves_ordered_fuzzy_with_recorded_pen(self):
  sensor = ('<params id="sensorslist"><ChildSensor id="fuzzy"/>'
            '<ChildSensor id="rotation"/><ChildSensor id="pressurein"/></params>')
  with tempfile.TemporaryDirectory() as tmp:
   catalog = self.convert(tmp, 'Size', sensor, {'PaintOpSettings/updateSpacingBetweenDabs': 'true'})
   self.assertEqual(catalog.skipped, [])
   descriptor = catalog.brushes[0]['descriptor']
   self.assertTrue(recorded_pen188_scope(descriptor))
   behavior = descriptor['behavior']
   self.assertEqual(behavior['sequentialRandom'], {
       'version': 1, 'kind': 'qt5Taus88', 'policy': 'opacityFlow', 'updateSpacingBetweenDabs': True})
   size = behavior['modulations']['size'][0]['combine']
   self.assertEqual([x['control'] for x in size['scaling']], ['pressureIn'])
   self.assertEqual([x['control'] for x in size['additive']], ['barrelRotation', 'random'])
   del behavior['sequentialRandom']
   self.assertFalse(recorded_pen188_scope(descriptor))

 def test_rotation_preserves_ordered_fuzzy_with_twist_and_pressure_history(self):
  sensor = ('<params id="sensorslist"><ChildSensor id="fuzzy"/>'
            '<ChildSensor id="rotation"/><ChildSensor id="pressurein"/></params>')
  with tempfile.TemporaryDirectory() as tmp:
   catalog = self.convert(tmp, 'Rotation', sensor)
   self.assertEqual(catalog.skipped, [])
   descriptor = catalog.brushes[0]['descriptor']
   self.assertTrue(recorded_pen188_scope(descriptor))
   behavior = descriptor['behavior']
   self.assertEqual(behavior['sequentialRandom']['policy'], 'opacityFlow')
   rotation = behavior['rotation']['composition']
   self.assertEqual([x['control'] for x in rotation['additive']], ['barrelRotation', 'random'])
   self.assertEqual([x['control'] for x in rotation['scaling']], ['pressureIn'])

 def test_size_preserves_drawing_angle_with_recorded_pen(self):
  sensor = ('<params id="sensorslist"><ChildSensor id="drawingangle" angleOffset="15" lockedAngleMode="1"/>'
            '<ChildSensor id="rotation"/><ChildSensor id="pressurein"/></params>')
  with tempfile.TemporaryDirectory() as tmp:
   catalog = self.convert(tmp, 'Size', sensor)
   self.assertEqual(catalog.skipped, [])
   descriptor = catalog.brushes[0]['descriptor']
   self.assertTrue(recorded_pen188_scope(descriptor))
   behavior = descriptor['behavior']
   self.assertEqual(behavior['strokeInput'], {'version': 1, 'initialDirection': 'cursorHistory'})
   size = behavior['modulations']['size'][0]['combine']
   self.assertEqual(size['absolute'], {'locked': True, 'angleOffset': 15, 'curve': [[0, 0], [1, 1]]})
   self.assertEqual([x['control'] for x in size['scaling']], ['pressureIn'])
   self.assertEqual([x['control'] for x in size['additive']], ['barrelRotation'])
   del behavior['strokeInput']
   self.assertFalse(recorded_pen188_scope(descriptor))

 def test_full_size_sensor_pack_preserves_each_native_channel(self):
  from sensor_curves import _SENSOR_ORDER
  sensors = ''.join(f'<ChildSensor id="{name}"/>' for name in reversed(_SENSOR_ORDER))
  with tempfile.TemporaryDirectory() as tmp:
   catalog = self.convert(tmp, 'Size', f'<params id="sensorslist">{sensors}</params>')
   self.assertEqual(catalog.skipped, [])
   descriptor = catalog.brushes[0]['descriptor']
   self.assertTrue(recorded_pen188_scope(descriptor))
   size = descriptor['behavior']['modulations']['size'][0]['combine']
   self.assertEqual([x['control'] for x in size['scaling']], [
       'pressure', 'pressureIn', 'tangentialPressure', 'kritaXTiltDegrees', 'kritaYTiltDegrees',
       'kritaDeclination', 'speed', 'dabProgress', 'distance', 'time', 'perspective'])
   self.assertEqual([x['control'] for x in size['additive']], [
       'tiltDirection', 'barrelRotation', 'random', 'strokeRandom'])
   self.assertIn('absolute', size)

 def test_size_preserves_widget_speed_with_recorded_pen(self):
  sensor = ('<params id="sensorslist"><ChildSensor id="speed"/>'
            '<ChildSensor id="rotation"/></params>')
  with tempfile.TemporaryDirectory() as tmp:
   catalog = self.convert(tmp, 'Size', sensor)
   self.assertEqual(catalog.skipped, [])
   descriptor = catalog.brushes[0]['descriptor']
   self.assertTrue(recorded_pen188_scope(descriptor))
   behavior = descriptor['behavior']
   self.assertEqual(behavior['speedInput']['space'], 'view')
   self.assertEqual(behavior['speedInput']['maximum'], 30)
   self.assertEqual(behavior['modulations']['size'][0]['combine']['scaling'][0]['control'], 'speed')
   del behavior['speedInput']
   self.assertFalse(recorded_pen188_scope(descriptor))

 def test_periodic_fade_composes_with_recorded_pen_rotation(self):
  sensor = ('<params id="sensorslist"><ChildSensor id="fade" length="12" periodic="1"/>'
            '<ChildSensor id="rotation"/></params>')
  with tempfile.TemporaryDirectory() as tmp:
   catalog = self.convert(tmp, 'Rotation', sensor)
   self.assertEqual(catalog.skipped, [])
   descriptor = catalog.brushes[0]['descriptor']
   self.assertTrue(recorded_pen188_scope(descriptor))
   fade = descriptor['behavior']['rotation']['composition']['scaling'][0]
   self.assertEqual((fade['control'], fade['period'], fade['periodic']), ('dabProgress', 12, True))
   fade['period'] = 0
   self.assertFalse(recorded_pen188_scope(descriptor))

 def test_periodic_distance_composes_with_recorded_pen_size(self):
  sensor = ('<params id="sensorslist"><ChildSensor id="distance" length="21" periodic="1"/>'
            '<ChildSensor id="rotation"/></params>')
  with tempfile.TemporaryDirectory() as tmp:
   catalog = self.convert(tmp, 'Size', sensor)
   self.assertEqual(catalog.skipped, [])
   descriptor = catalog.brushes[0]['descriptor']
   self.assertTrue(recorded_pen188_scope(descriptor))
   size = descriptor['behavior']['modulations']['size'][0]['combine']
   distance = size['scaling'][0]
   self.assertEqual((distance['control'], distance['period'], distance['periodic']), ('distance', 21, True))
   del distance['periodic']
   self.assertFalse(recorded_pen188_scope(descriptor))

 def test_periodic_time_composes_with_recorded_pen_without_airbrush(self):
  sensor = ('<params id="sensorslist"><ChildSensor id="time" duration="720" periodic="1"/>'
            '<ChildSensor id="rotation"/></params>')
  with tempfile.TemporaryDirectory() as tmp:
   catalog = self.convert(tmp, 'Size', sensor)
   self.assertEqual(catalog.skipped, [])
   descriptor = catalog.brushes[0]['descriptor']
   self.assertTrue(recorded_pen188_scope(descriptor))
   behavior = descriptor['behavior']
   self.assertNotIn('timing', behavior)
   time = behavior['modulations']['size'][0]['combine']['scaling'][0]
   self.assertEqual((time['control'], time['period'], time['periodic']), ('time', 720, True))

 def test_portable_whole_equality_and_new_scope_preoutput_negatives(self):
  with tempfile.TemporaryDirectory()as tmp:
   c=self.convert(tmp);lib=c.write();env={'library':lib,'assets':{a['id']:base64.b64encode((c.output/a['file']).read_bytes()).decode()for a in lib['assets']}};f=Path(tmp)/'x.grafetto-brushes.json';f.write_text(json.dumps(env));out=convert.Catalog(Path(tmp)/'positive');convert.portable_bundle(f,out);self.assertEqual(out.brushes,c.brushes)
   for i,change in enumerate([lambda d:d.update(version=187),lambda d:d.update(filter={'kind':'invert'}),lambda d:d['behavior']['modulations'].update(grainDepth=d['behavior']['modulations']['size']),lambda d:d['behavior']['modulations']['size'][0]['combine']['additive'][0].update(control='tangentialPressure')]):
    bad=copy.deepcopy(env);change(bad['library']['brushes'][0]['descriptor']);f.write_text(json.dumps(bad));out=convert.Catalog(Path(tmp)/('bad'+str(i)))
    with self.assertRaises(ValueError):convert.portable_bundle(f,out)
    self.assertEqual(list(out.output.iterdir()),[])
 def test_other_targets_child_and_native_active_unsafe_flags_declined(self):
  for option,extra in[('Size',{'PaintOpAction':'2'})]:
   with self.subTest(option=option,extra=extra),tempfile.TemporaryDirectory()as tmp:self.assertTrue(self.convert(tmp,option,extra=extra).skipped)

 def test_recorded_pen_airbrush_uses_current_timer_scope(self):
  with tempfile.TemporaryDirectory() as tmp:
   c=self.convert(tmp,extra={'PaintOpSettings/isAirbrushing':'true'});self.assertEqual(c.skipped,[])
   d=c.brushes[0]['descriptor'];self.assertEqual(d['version'],195);self.assertEqual(d['behavior']['timing']['rate'],20)
   self.assertEqual(d['behavior']['modulations']['size'][0]['combine']['additive'][0]['control'],'barrelRotation')
   lib=c.write();env={'library':lib,'assets':{a['id']:base64.b64encode((c.output/a['file']).read_bytes()).decode() for a in lib['assets']}}
   f=Path(tmp)/'timer.grafetto-brushes.json';f.write_text(json.dumps(env));out=convert.Catalog(Path(tmp)/'timer-portable');convert.portable_bundle(f,out);self.assertEqual(out.brushes,c.brushes)

 def test_native_pressure_companion_and_nonidentity_curve_are_not_silently_dropped(self):
  sensor='<params id="sensorslist"><ChildSensor id="rotation"/><ChildSensor id="pressure"/></params>'
  with tempfile.TemporaryDirectory()as tmp:
   c=self.convert(tmp,'Size',sensor,{'SizecommonCurve':'0,1;1,0;'});self.assertEqual(c.skipped,[]);expr=c.brushes[0]['descriptor']['behavior']['modulations']['size'][0]['combine'];self.assertEqual(expr['constant'],.5);self.assertEqual([v['control']for v in expr['scaling']],['pressure']);self.assertEqual([v['control']for v in expr['additive']],['barrelRotation']);self.assertEqual(expr['additive'][0]['curve']['kind'],'uniform');self.assertGreater(expr['additive'][0]['curve']['samples'][0],expr['additive'][0]['curve']['samples'][-1])

class RecordedPenBitmap188Tests(unittest.TestCase):
 def test_public_bitmap_integer_sampling_with_tangential_pressure(self):
  from test_krita import kpp
  from krita_import import preset
  image=Image.new('L',(4,4),128);raw=io.BytesIO();image.save(raw,format='PNG')
  definition='<Brush type="png_brush" filename="mask.png" brushApplication="0"/>'
  data=kpp(definition,resources='<param name="PressureFlow">true</param><param name="FlowUseCurve">true</param><param name="FlowSensor"><![CDATA[<params id="tangentialpressure"/>]]></param>')
  with tempfile.TemporaryDirectory() as tmp:
   record=preset(data,'bitmap.kpp',convert.Catalog(Path(tmp)),{'mask.png':raw.getvalue()});d=record['descriptor']
   self.assertEqual(d['version'],188);self.assertTrue(recorded_pen188_scope(d));self.assertEqual(d['tip']['kind'],'bitmap');self.assertIn('imageSampling',d['tip']);self.assertEqual(d['behavior']['modulations']['flow'][0]['control'],'tangentialPressure')
