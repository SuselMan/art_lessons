"""Curve family QString checkboxes in the ordinary public KPP path."""
import base64,copy,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog,finalize_identity
from krita_import import convert_krita
from test_krita import kpp

def source(option,checked,curve,kind=None):
 attr='' if kind is None else ' type="'+kind+'"'
 if kind=='bytearray':checked=base64.b64encode(checked.encode()).decode();curve=base64.b64encode(curve.encode()).decode()
 extra='<param name="Curve/lineWidth">4</param><param name="Pressure'+option+'"'+attr+'>'+checked+'</param><param name="'+option+'UseCurve"'+attr+'>'+curve+'</param><param name="'+option+'Sensor"><![CDATA[<params id="pressure"><curve>0,0;1,1;</curve></params>]]></param>'
 return kpp(engine='curvebrush',resources=extra)
class CurveQStringBoolean872(unittest.TestCase):
 def test_qstring_yes_no_match_true_for_checked_and_usecurve(self):
  with tempfile.TemporaryDirectory() as tmp:
   for option,key in (('Line width','width'),('Curves opacity','opacity')):
    rows=[]
    for checked,curve,kind in [('true','true',None),('yes','yes',None),('no','no','string'),('yes','no','color'),('yes','no','internal'),('no','yes','unknown'),('yes','no','bytearray'),('no','yes','bytearray')]:
     root=Path(tmp)/str(len(list(Path(tmp).iterdir())));root.mkdir();raw=source(option,checked,curve,kind);p=root/'x.kpp';p.write_bytes(raw);c=Catalog(root/'out');convert_krita(p,c);self.assertEqual(c.skipped,[]);r=c.brushes[0];d=r['descriptor'];self.assertEqual(finalize_identity(copy.deepcopy(d),raw)['id'],d['id']);rows.append(d['curveTrace']['dynamics'][key]);self.assertFalse(any(n['feature']=='activeDynamics' and n['status']=='unsupported' for n in r['compatibility']))
    self.assertTrue(rows[0]);self.assertTrue(all(row==rows[0] for row in rows))
 def test_noncanonical_qt_strings_preserve_checked_and_usecurve(self):
  for option,key in (('Line width','width'),('Curves opacity','opacity')):
   for kind in (None,'bytearray'):
    for checked,curve in (('YES','YES'),(' false ',' false '),('0 ','NO'),('unexpected',' ')):
     with self.subTest(option=option,kind=kind,checked=checked,curve=curve),tempfile.TemporaryDirectory() as tmp:
      p=Path(tmp)/'x.kpp';p.write_bytes(source(option,checked,curve,kind));c=Catalog(Path(tmp)/'out');convert_krita(p,c)
      self.assertEqual(c.skipped,[]);self.assertTrue(c.brushes[0]['descriptor']['curveTrace']['dynamics'][key])
    for checked in ('','0','FALSE','FaLsE'):
     with self.subTest(option=option,kind=kind,checked=checked),tempfile.TemporaryDirectory() as tmp:
      p=Path(tmp)/'x.kpp';p.write_bytes(source(option,checked,'true',kind));c=Catalog(Path(tmp)/'out');convert_krita(p,c)
      self.assertEqual(c.skipped,[]);self.assertNotIn('dynamics',c.brushes[0]['descriptor']['curveTrace'])
 def test_false_checkbox_is_not_reactivated(self):
  for option,kind in ((o,k) for o in ('Line width','Curves opacity') for k in (None,'bytearray')):
   with self.subTest(option=option,kind=kind),tempfile.TemporaryDirectory() as tmp:
    p=Path(tmp)/'x.kpp';p.write_bytes(source(option,'false','yes',kind));c=Catalog(Path(tmp)/'out');convert_krita(p,c);self.assertEqual(c.skipped,[]);self.assertNotIn('dynamics',c.brushes[0]['descriptor']['curveTrace'])
if __name__=='__main__':unittest.main()
