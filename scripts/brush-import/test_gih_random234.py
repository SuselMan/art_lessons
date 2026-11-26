"""Wide random alpha GIH import and portable scope."""
import base64,copy,json,tempfile,unittest
from pathlib import Path
from test_krita import kpp
from test_gih_selection92 import pipe
from krita_import import convert_krita
import convert

class WideRandom234(unittest.TestCase):
 def test_public_import_and_portable_roundtrip(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);path=root/'x.kpp';path.write_bytes(kpp('<Brush type="gbr_brush" filename="own.gih"/>'))
   c=convert.Catalog(root/'out');convert_krita(path,c,{'own.gih':pipe(257,257,'random')})
   self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertEqual(d['version'],234);self.assertEqual(len(d['tip']['animation']['frames']),257)
   payload={'library':c.write(),'assets':{a:base64.b64encode((c.output/v['file']).read_bytes()).decode() for a,v in c.assets.items()}}
   p=root/'portable.json';p.write_text(json.dumps(payload));out=convert.Catalog(root/'round');convert.portable_bundle(p,out);self.assertEqual(out.brushes,c.brushes)
   bad=copy.deepcopy(payload);bad['library']['brushes'][0]['descriptor']['version']=27;p.write_text(json.dumps(bad))
   with self.assertRaises(ValueError):convert.portable_bundle(p,convert.Catalog(root/'bad'))
