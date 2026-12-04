"""Wide random alpha GIH import and portable scope."""
import base64,copy,json,tempfile,unittest
from pathlib import Path
from test_krita import kpp
from test_gih_selection92 import pipe
from krita_import import convert_krita
import convert

class WideRandom234(unittest.TestCase):
 def test_rejects_oversize_before_decoder(self):
  import struct
  from unittest.mock import patch
  from krita_import import gih
  header=b'Own\n257 dim:1 ncells:257 rank0:257 sel0:random\n'+struct.pack('>5I',29,2,8193,8192,1)
  with patch('krita_import.gbr',side_effect=AssertionError('decoder called')) as decode:
   with self.assertRaisesRegex(ValueError,'frame exceeds limits'):gih(header)
   decode.assert_not_called()
 def test_public_import_and_portable_roundtrip(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);path=root/'x.kpp'
   path.write_bytes(kpp('<Brush type="gbr_brush" filename="own.gih"/>',
                        '<param name="KisPrecisionOption/precisionLevel">2</param>'))
   c=convert.Catalog(root/'out');convert_krita(path,c,{'own.gih':pipe(257,257,'random')})
   self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertEqual(d['version'],234);self.assertEqual(len(d['tip']['animation']['frames']),257)
   self.assertEqual(d['behavior']['precision']['level'],2)
   self.assertEqual(set(d['behavior']['precision']['bitmapSize']),{'width','height'})
   payload={'library':c.write(),'assets':{a:base64.b64encode((c.output/v['file']).read_bytes()).decode() for a,v in c.assets.items()}}
   p=root/'portable.json';p.write_text(json.dumps(payload));out=convert.Catalog(root/'round');convert.portable_bundle(p,out);self.assertEqual(out.brushes,c.brushes)
   bad=copy.deepcopy(payload);bad['library']['brushes'][0]['descriptor']['tip']['animation']['frames']*=4;p.write_text(json.dumps(bad))
   with self.assertRaises(ValueError):convert.portable_bundle(p,convert.Catalog(root/'bad'))

 def test_exact_eof_and_single_frame_do_not_require_the_declared_bank(self):
  from krita_import import gih
  single=gih(pipe(2147483647,1,'random'))
  self.assertEqual(len(single['frames']),1)
  short=gih(pipe(257,3,'random'))
  self.assertEqual(short['decodedCount'],3)
  self.assertEqual(len(short['frames']),257)
  self.assertIs(short['frames'][256],short['frames'][1])

 def test_independent_count_cells_and_wide_rank(self):
  from krita_import import gih
  # Krita stride is ncells/rank in integer arithmetic: 1028/257=4, 1027/257=3.
  for cells,stride in ((1028,4),(1027,3)):
   source=pipe(9,3,'random').replace(b'ncells:9',b'ncells:%d'%cells).replace(b'rank0:9',b'rank0:257')
   parsed=gih(source)
   self.assertEqual(parsed['decodedCount'],3)
   self.assertEqual(len(parsed['frames']),257)
   self.assertEqual([frame.getpixel((0,0)) for frame in parsed['frames']],[(stride*i)%3 for i in range(257)])

 def test_physical_plane_budget_deduplicates_gray_and_rgb(self):
  from gih_random234 import validate_random_bank
  refs=['asset:'+str(i)*64 for i in range(5)]
  tip={'animation':{'mode':'random','frames':[refs[0]]*257},'color':{'frames':[refs[1:4]]*257}}
  validate_random_bank(tip,lambda _:2048)
  tip['color']['frames'][-1]=[refs[1],refs[2],refs[4]]
  with self.assertRaisesRegex(ValueError,'unique plane budget'):validate_random_bank(tip,lambda _:2048)
