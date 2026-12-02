"""Checked Pixel HSV with a disabled curve keeps Krita's static response."""
import base64,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class PixelHSVStatic872(unittest.TestCase):
 def test_qstring_usecurve_true_pressure(self):
  for checked in ('true','no'):
   for usecurve in ('yes','no'):
    for option,target in (('h','hue'),('s','saturation'),('v','value')):
     with self.subTest(checked=checked,usecurve=usecurve,option=option),tempfile.TemporaryDirectory() as tmp:
      params=(f'<param name="PaintOpAction">1</param><param name="Pressure{option}">{checked}</param>'
              f'<param name="{option}UseCurve" type="string">{usecurve}</param><param name="{option}Value">.5</param>'
              f'<param name="{option}Sensor">&lt;params id="pressure"/&gt;</param>')
      p=Path(tmp)/'brush.kpp';p.write_bytes(kpp(engine='paintbrush',resources=params))
      catalog=Catalog(Path(tmp)/'out');convert_krita(p,catalog)
      self.assertEqual(catalog.skipped,[])
      response=catalog.brushes[0]['descriptor']['behavior']['colorAdjustment'][target]
      self.assertEqual(response['control'],'pressure')
      self.assertLess(response['curve'][0][1],response['curve'][-1][1])

 def speed_saturation(self,checked,usecurve):
  with tempfile.TemporaryDirectory() as tmp:
   params=f'<param name="PaintOpAction">1</param><param name="Pressures">{checked}</param><param name="sUseCurve">{usecurve}</param><param name="sSensor">&lt;params id="speed"/&gt;</param>'
   p=Path(tmp)/'brush.kpp';p.write_bytes(kpp(engine='paintbrush',resources=params))
   catalog=Catalog(Path(tmp)/'out');convert_krita(p,catalog)
   self.assertEqual(catalog.skipped,[])
   return {k:v for k,v in catalog.brushes[0]['descriptor'].items() if k!='id'}

 def test_qstring_usecurve_other_sensor_matches_canonical(self):
  # QVariant::toBool reads 'yes' as true (af5908ed2): same as the canonical speed curve.
  expected=self.speed_saturation('true','true')
  self.assertEqual(expected['behavior']['colorAdjustment']['saturation']['control'],'speed')
  self.assertEqual(self.speed_saturation('true','yes'),expected)

 def test_qstring_checked_and_false_curve(self):
  for flag in ('yes','no'):
   for option,target in (('h','hue'),('s','saturation'),('v','value')):
    with self.subTest(flag=flag,option=option),tempfile.TemporaryDirectory() as tmp:
     params=(f'<param name="PaintOpAction">1</param><param name="Pressure{option}" type="string">{flag}</param>'
             f'<param name="{option}UseCurve" type="string">FALSE</param><param name="{option}Value">.25</param>')
     p=Path(tmp)/'brush.kpp';p.write_bytes(kpp(engine='paintbrush',resources=params))
     catalog=Catalog(Path(tmp)/'out');convert_krita(p,catalog)
     self.assertEqual(catalog.skipped,[])
     value=.5 if option=='h' else .4375
     self.assertEqual(catalog.brushes[0]['descriptor']['behavior']['colorAdjustment'][target]['curve'],[[0,value],[1,value]])

 def test_noncanonical_checked_with_dynamic_curve_matches_canonical(self):
  # Checked 'no' is QVariant true (af5908ed2).
  self.assertEqual(self.speed_saturation('no','true'),self.speed_saturation('true','true'))

 def test_noncanonical_checked_with_pressure_curve(self):
  for flag in ('yes','no'):
   for option,target in (('h','hue'),('s','saturation'),('v','value')):
    with self.subTest(flag=flag,option=option),tempfile.TemporaryDirectory() as tmp:
     params=(f'<param name="PaintOpAction">1</param><param name="Pressure{option}">{flag}</param>'
             f'<param name="{option}UseCurve">true</param><param name="{option}Value">.5</param>'
             f'<param name="{option}Sensor">&lt;params id="pressure"/&gt;</param>')
     p=Path(tmp)/'brush.kpp';p.write_bytes(kpp(engine='paintbrush',resources=params))
     catalog=Catalog(Path(tmp)/'out');convert_krita(p,catalog)
     self.assertEqual(catalog.skipped,[])
     response=catalog.brushes[0]['descriptor']['behavior']['colorAdjustment'][target]
     self.assertEqual(response['control'],'pressure')
     self.assertLess(response['curve'][0][1],response['curve'][-1][1])

 def test_qbytearray_static_controls_and_value(self):
  def item(key,value):
   encoded=base64.b64encode(value.encode()).decode()
   return f'<param name="{key}" type="bytearray">{encoded}</param>'
  for option,target in (('h','hue'),('s','saturation'),('v','value')):
   with self.subTest(option=option),tempfile.TemporaryDirectory() as tmp:
    params='<param name="PaintOpAction">1</param>'+item('Pressure'+option,'true')+item(option+'UseCurve','false')+item(option+'Value','.25')
    p=Path(tmp)/'brush.kpp';p.write_bytes(kpp(engine='paintbrush',resources=params))
    catalog=Catalog(Path(tmp)/'out');convert_krita(p,catalog)
    self.assertEqual(catalog.skipped,[])
    result=catalog.brushes[0]['descriptor']['behavior']['colorAdjustment'][target]
    value=.5 if option=='h' else .4375
    self.assertEqual(result['curve'],[[0,value],[1,value]])

 def test_qbytearray_unchecked_does_not_activate_adjustment(self):
  with tempfile.TemporaryDirectory() as tmp:
   params='<param name="PaintOpAction">1</param><param name="Pressures" type="bytearray">ZmFsc2U=</param><param name="sUseCurve" type="bytearray">ZmFsc2U=</param>'
   p=Path(tmp)/'brush.kpp';p.write_bytes(kpp(engine='paintbrush',resources=params))
   catalog=Catalog(Path(tmp)/'out');convert_krita(p,catalog)
   self.assertEqual(catalog.skipped,[])
   self.assertNotIn('saturation',catalog.brushes[0]['descriptor']['behavior'].get('colorAdjustment',{}))

 def test_bytearray_flags_are_not_interpreted_as_plain_text(self):
  with tempfile.TemporaryDirectory() as tmp:
   params='<param name="PaintOpAction">1</param><param name="Pressures">true</param><param name="sUseCurve" type="bytearray">false</param>'
   p=Path(tmp)/'brush.kpp';p.write_bytes(kpp(engine='paintbrush',resources=params))
   catalog=Catalog(Path(tmp)/'out');convert_krita(p,catalog)
   self.assertEqual(catalog.brushes,[])
   self.assertEqual(len(catalog.skipped),1)

 def test_active_qbytearray_with_dynamic_curve_is_rejected(self):
  for checked in ('<param name="Pressures">true</param>', '<param name="Pressures" type="bytearray">dHJ1ZQ==</param>'):
   with self.subTest(checked=checked),tempfile.TemporaryDirectory() as tmp:
    params=('<param name="PaintOpAction">1</param>'+checked+'<param name="sUseCurve">true</param>'
            '<param name="sValue" type="bytearray">MC4yNQ==</param>')
    p=Path(tmp)/'brush.kpp';p.write_bytes(kpp(engine='paintbrush',resources=params))
    catalog=Catalog(Path(tmp)/'out');convert_krita(p,catalog)
    self.assertEqual(catalog.brushes,[])
    self.assertEqual(len(catalog.skipped),1)

 def test_absent_values_and_simultaneous_options(self):
  with tempfile.TemporaryDirectory() as tmp:
   params='<param name="PaintOpAction">1</param>' + ''.join(
    f'<param name="Pressure{opt}">true</param><param name="{opt}UseCurve">false</param>' for opt in ('h','s','v'))
   p=Path(tmp)/'brush.kpp';p.write_bytes(kpp(engine='paintbrush',resources=params))
   catalog=Catalog(Path(tmp)/'out');convert_krita(p,catalog)
   self.assertEqual(catalog.skipped,[])
   adjustment=catalog.brushes[0]['descriptor']['behavior']['colorAdjustment']
   self.assertEqual({key:value['curve'] for key,value in adjustment.items()},
                    {'hue':[[0,.5],[1,.5]],'saturation':[[0,1],[1,1]],'value':[[0,1],[1,1]]})

 def test_public_import_constants(self):
  for option,target in (('h','hue'),('s','saturation'),('v','value')):
   for strength in (0,.25,1):
    with self.subTest(option=option,strength=strength),tempfile.TemporaryDirectory() as tmp:
     params=(f'<param name="PaintOpAction">1</param><param name="Pressure{option}">true</param>'
             f'<param name="{option}UseCurve">false</param><param name="{option}Value">{strength}</param>')
     p=Path(tmp)/'brush.kpp';p.write_bytes(kpp(engine='paintbrush',resources=params))
     catalog=Catalog(Path(tmp)/'out');convert_krita(p,catalog)
     self.assertEqual(catalog.skipped,[])
     response=catalog.brushes[0]['descriptor']['behavior']['colorAdjustment'][target]
     expected=.5 if option=='h' else (1-strength)/2+strength*strength
     self.assertEqual(response['curve'],[[0,expected],[1,expected]])
