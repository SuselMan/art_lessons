"""Ordinary native Sketch boolean options use QVariant::toBool."""
import base64,copy,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class SketchQtBool872(unittest.TestCase):
 def test_native_flags_keep_qt_true_and_original_identity(self):
  fields={'simpleMode':'mode','makeConnection':'connect','magnetify':'magnetify','randomRGB':'randomRGB','randomOpacity':'randomOpacity','distanceDensity':'distanceDensity','distanceOpacity':'distanceOpacity','antiAliasing':'antialias'}
  for key,out in fields.items():
   with self.subTest(key=key),tempfile.TemporaryDirectory() as tmp:
    baseline=None;ids=[];off=None
    for i,(kind,value) in enumerate((('string','true'),('string','no'),('string',' false '),('bytearray','yes'),('bytearray',' 0 '),('string','false'))):
     encoded=base64.b64encode(value.encode()).decode() if kind=='bytearray' else value
     xml='<param name="PaintOpAction">1</param><param name="Sketch/'+key+'" type="'+kind+'">'+encoded+'</param>'
     p=Path(tmp)/f'{i}.kpp';p.write_bytes(kpp(engine='sketchbrush',resources=xml));c=Catalog(Path(tmp)/f'out{i}');convert_krita(p,c)
     self.assertEqual(c.skipped,[]);d=copy.deepcopy(c.brushes[0]['descriptor']);ids.append(d.pop('id'))
     self.assertEqual(d['sketch'][out],('mask' if value=='false' else 'simple') if key=='simpleMode' else value!='false')
     assets={k:(c.output/a['file']).read_bytes()for k,a in c.assets.items()}
     if value=='false':off=(d,assets)
     elif baseline is None:baseline=(d,assets)
     else:self.assertEqual((d,assets),baseline)
    self.assertEqual(len(set(ids)),len(ids));self.assertNotEqual(baseline,off)
