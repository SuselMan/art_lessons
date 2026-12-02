"""Native Sketch Offset scale uses QVariant boolean controls."""
import base64,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class SketchOffsetQt872(unittest.TestCase):
 def test_density_qt_booleans_keep_captured_controls(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);baseline=None
   for index,(checked,curve,typed) in enumerate((('true','true',False),('yes','no',False),('YES',' false ',False),('no','yes',True),(' false ','YES',True))):
    with self.subTest(checked=checked,curve=curve,typed=typed):
     def flag(key,value):
      text=base64.b64encode(value.encode()).decode() if typed else value
      return '<param name="'+key+'"'+(' type="bytearray"' if typed else '')+'>'+text+'</param>'
     options='<param name="PaintOpAction">1</param><param name="Sketch/simpleMode">true</param>'+flag('PressureOffset scale',checked)+flag('Offset scaleUseCurve',curve)+'<param name="Offset scaleSensor"><![CDATA[<params id="pressure"/>]]></param>'
     path=root/(str(index)+'.kpp');path.write_bytes(kpp(engine='sketchbrush',resources=options));c=Catalog(root/('out'+str(index)));convert_krita(path,c)
     self.assertEqual(c.skipped,[]);controls=c.brushes[0]['descriptor']['sketch']['dynamics']['offset'];self.assertTrue(controls)
     if baseline is None:baseline=controls
     else:self.assertEqual(controls,baseline)
 def test_noncanonical_other_sensors_fail_closed(self):
  # Time is a supported Sketch sensor now; an unknown sensor id must still fail closed.
  with tempfile.TemporaryDirectory() as tmp:
   options='<param name="PaintOpAction">1</param><param name="Sketch/simpleMode">true</param><param name="PressureOffset scale">yes</param><param name="Offset scaleUseCurve">yes</param><param name="Offset scaleSensor"><![CDATA[<params id="bogus"/>]]></param>'
   path=Path(tmp)/'x.kpp';path.write_bytes(kpp(engine='sketchbrush',resources=options));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
   self.assertEqual(c.brushes,[]);self.assertIn('Unsupported Sketch Offset',str(c.skipped))
 def test_typed_checked_flag_cannot_bypass_sensor_preflight(self):
  with tempfile.TemporaryDirectory() as tmp:
   options='<param name="PaintOpAction">1</param><param name="Sketch/simpleMode">true</param><param name="PressureOffset scale" type="bytearray">dHJ1ZQ==</param><param name="Offset scaleSensor"><![CDATA[<params id="bogus"/>]]></param>'
   path=Path(tmp)/'x.kpp';path.write_bytes(kpp(engine='sketchbrush',resources=options));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
   self.assertEqual(c.brushes,[]);self.assertIn('Unsupported Sketch Offset',str(c.skipped))
 def test_qt_spellings_of_time_sensor_match_canonical(self):
  def controls(checked,curve,typed):
   def flag(k,v):return '<param name="'+k+'"'+(' type="bytearray"' if typed else '')+'>'+(base64.b64encode(v.encode()).decode() if typed else v)+'</param>'
   options='<param name="PaintOpAction">1</param><param name="Sketch/simpleMode">true</param>'+flag('PressureOffset scale',checked)+(flag('Offset scaleUseCurve',curve) if curve else '')+'<param name="Offset scaleSensor"><![CDATA[<params id="time"/>]]></param>'
   with tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'x.kpp';path.write_bytes(kpp(engine='sketchbrush',resources=options));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
    self.assertEqual(c.skipped,[]);return c.brushes[0]['descriptor']['sketch']['dynamics']['offset']
  canonical=controls('true','true',False);self.assertEqual(canonical[0]['control'],'time')
  self.assertEqual(controls('yes','yes',False),canonical);self.assertEqual(controls('true',None,True),canonical)
 def test_typed_pressure_sensor_is_not_decoded_twice(self):
  with tempfile.TemporaryDirectory() as tmp:
   sensor=base64.b64encode(b'<params id="pressure"/>').decode()
   options='<param name="PaintOpAction">1</param><param name="Sketch/simpleMode">true</param><param name="PressureOffset scale">yes</param><param name="Offset scaleUseCurve">yes</param><param name="Offset scaleSensor" type="bytearray">'+sensor+'</param>'
   path=Path(tmp)/'x.kpp';path.write_bytes(kpp(engine='sketchbrush',resources=options));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
   self.assertEqual(c.skipped,[]);self.assertTrue(c.brushes[0]['descriptor']['sketch']['dynamics']['offset'])
