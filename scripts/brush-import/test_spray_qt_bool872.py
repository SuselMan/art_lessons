"""Ordinary Spray geometry flags use Krita QVariant::toBool."""
import base64,copy,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class SprayQtBool872(unittest.TestCase):
 def test_geometry_flags_preserve_qt_true_and_authored_identity(self):
  for key in ('Spray/jitterMovement','Spray/useDensity','Spray/gaussianDistribution','Spray/radialDistributionCenterBiased','SprayShape/enabled','SprayShape/proportional'):
   with self.subTest(key=key),tempfile.TemporaryDirectory() as tmp:
    baseline=None;ids=[];off=None
    for i,(kind,value) in enumerate((('string','true'),('string','no'),('string',' false '),('bytearray','yes'),('bytearray',' 0 '),('string','false'))):
     encoded=base64.b64encode(value.encode()).decode() if kind=='bytearray' else value
     distribution='<param name="Spray/radialDistributionType">gaussian</param>' if key=='Spray/radialDistributionCenterBiased' else ''
     xml=('<param name="PaintOpAction">1</param><param name="Spray/jitterMoveAmount">.7</param><param name="Spray/coverage">20</param>'
          +distribution+'<param name="'+key+'" type="'+kind+'">'+encoded+'</param>')
     p=Path(tmp)/f'{i}.kpp';p.write_bytes(kpp(engine='spraybrush',resources=xml));c=Catalog(Path(tmp)/f'out{i}');convert_krita(p,c)
     self.assertEqual(c.skipped,[]);d=copy.deepcopy(c.brushes[0]['descriptor']);ids.append(d.pop('id'));assets={k:(c.output/a['file']).read_bytes()for k,a in c.assets.items()}
     if value=='false':off=(d,assets)
     elif baseline is None:baseline=(d,assets)
     else:self.assertEqual((d,assets),baseline)
    self.assertEqual(len(set(ids)),len(ids));self.assertNotEqual(baseline,off)
