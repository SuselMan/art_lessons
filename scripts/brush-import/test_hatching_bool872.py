"""Qt bool conversions for the ordinary Hatching family sensor path."""
import base64,copy,json,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog,finalize_identity
from krita_import import convert_krita
from convert import portable_bundle
from test_krita import kpp

def source(option,checked,curve,kind=None,*,implicit_hatching_separation=False):
 attr='' if kind is None else ' type="'+kind+'"'
 if kind=='bytearray':checked=base64.b64encode(checked.encode()).decode();curve=base64.b64encode(curve.encode()).decode()
 extra='<param name="PaintOpAction">1</param><param name="Pressure'+option+'"'+attr+'>'+checked+'</param><param name="'+option+'UseCurve"'+attr+'>'+curve+'</param><param name="'+option+'Sensor"><![CDATA[<params id="pressure"><curve>0,0;1,1;</curve></params>]]></param>'
 return kpp(engine='hatchingbrush',resources=extra,implicit_hatching_separation=implicit_hatching_separation)
class HatchingBoolean872(unittest.TestCase):
 def test_supported_families_qt_checked_and_usecurve(self):
  for option,key in (('Angle','angle'),('Crosshatching','cross'),('Thickness','thickness')):
   with self.subTest(option=option),tempfile.TemporaryDirectory() as tmp:
    rows=[]
    for checked,curve,kind in (('true','true',None),('yes','no',None),('no','yes','string'),('yes','no','internal'),('no','yes','bytearray')):
     root=Path(tmp)/str(len(rows));root.mkdir();raw=source(option,checked,curve,kind);p=root/'x.kpp';p.write_bytes(raw);c=Catalog(root/'out');convert_krita(p,c);self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertEqual(finalize_identity(copy.deepcopy(d),raw)['id'],d['id']);rows.append(d['hatching']['dynamics'][key]);env={'library':c.write(),'assets':{a:base64.b64encode((c.output/v['file']).read_bytes()).decode() for a,v in c.assets.items()}};f=root/'portable.json';f.write_text(json.dumps(env));out=Catalog(root/'portable');portable_bundle(f,out);self.assertEqual(out.brushes,c.brushes)
    self.assertTrue(rows[0]);self.assertTrue(all(row==rows[0] for row in rows))
 def test_qt_other_string_values_keep_sensor_dynamics(self):
  for option,key in (('Angle','angle'),('Crosshatching','cross'),('Thickness','thickness')):
   for kind in (None,'bytearray'):
    for checked,curve in (('YES','YES'),(' false ',' false '),('0 ','NO'),('unexpected',' ')):
     with self.subTest(option=option,kind=kind,checked=checked,curve=curve),tempfile.TemporaryDirectory() as tmp:
      path=Path(tmp)/'x.kpp';path.write_bytes(source(option,checked,curve,kind));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
      self.assertEqual(c.skipped,[]);self.assertTrue(c.brushes[0]['descriptor']['hatching']['dynamics'][key])
    for checked in ('','0','FALSE','FaLsE'):
     with self.subTest(option=option,kind=kind,checked=checked),tempfile.TemporaryDirectory() as tmp:
      path=Path(tmp)/'x.kpp';path.write_bytes(source(option,checked,'true',kind));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
      self.assertEqual(c.skipped,[])
      self.assertEqual(c.brushes[0]['descriptor']['hatching']['dynamics'],{'thickness':[{'control':'off','minimum':0,'jitter':0,'curve':[[0,0.5],[1,0.5]]}]})
 def test_separation_qt_flags_require_valid_intervals(self):
  for kind in (None,'bytearray'):
   for checked,curve in (('true','true'),('yes','no'),('YES',' false '),(' false ','YES')):
    with self.subTest(kind=kind,checked=checked,curve=curve),tempfile.TemporaryDirectory() as tmp:
     raw=source('Separation',checked,curve,kind)
     from PIL import Image,PngImagePlugin
     import io,xml.etree.ElementTree as ET
     image=Image.open(io.BytesIO(raw));node=ET.fromstring(image.info['preset'])
     ET.SubElement(node,'param',name='Hatching/separationintervals').text='2'
     metadata=PngImagePlugin.PngInfo();metadata.add_text('version','5.0');metadata.add_text('preset',ET.tostring(node,encoding='unicode'))
     data=io.BytesIO();image.save(data,format='PNG',pnginfo=metadata)
     path=Path(tmp)/'x.kpp';path.write_bytes(data.getvalue());c=Catalog(Path(tmp)/'out');convert_krita(path,c)
     self.assertEqual(c.skipped,[]);self.assertTrue(c.brushes[0]['descriptor']['hatching']['dynamics']['separation'])
   with tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'bad.kpp';path.write_bytes(source('Separation','yes','yes',kind,implicit_hatching_separation=True));c=Catalog(Path(tmp)/'out');convert_krita(path,c)
    self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['hatching']['separation'],0)
 def test_false_remains_unchecked(self):
  for option in ('Angle','Crosshatching','Thickness'):
   with self.subTest(option=option),tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'x.kpp';path.write_bytes(source(option,'false','yes'));c=Catalog(Path(tmp)/'out');convert_krita(path,c);self.assertEqual(c.skipped,[])
    # The current adapter explicitly emits Krita's constant thickness fallback.
    # A disabled sensor must not add pressure dynamics for any family.
    self.assertEqual(c.brushes[0]['descriptor']['hatching']['dynamics'],{'thickness':[{'control':'off','minimum':0,'jitter':0,'curve':[[0,0.5],[1,0.5]]}]})
if __name__=='__main__':unittest.main()
