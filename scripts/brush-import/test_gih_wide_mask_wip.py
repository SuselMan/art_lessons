"""Wide random GIH in independent mask components."""
import base64,copy,json,tempfile,unittest
from pathlib import Path
import convert
from test_independent_mask190 import native
from test_gih_selection92 import pipe

class WideRandomMask(unittest.TestCase):
 def test_child_retains_all_frames_and_portable(self):
  with tempfile.TemporaryDirectory() as tmp:
   _,c=native(tmp,{'MaskingBrush/Preset/brush_definition':'<Brush type="gbr_brush" filename="own.gih" brushApplication="0" scale="1" spacing=".2"/>'},{'own.gih':pipe(257,257,'random')})
   self.assertEqual(c.skipped,[])
   d=c.brushes[0]['descriptor'];self.assertEqual(len(d['behavior']['dual']['brush']['tip']['animation']['frames']),257)
   envelope={'library':c.write(),'assets':{a:base64.b64encode((c.output/v['file']).read_bytes()).decode() for a,v in c.assets.items()}}
   p=Path(tmp)/'portable.json';p.write_text(json.dumps(envelope));out=convert.Catalog(Path(tmp)/'round');convert.portable_bundle(p,out);self.assertEqual(out.brushes,c.brushes)
   bad=copy.deepcopy(envelope);bad['library']['brushes'][0]['descriptor']['behavior']['dual']['brush']['tip']['animation']['mode']='incremental';p.write_text(json.dumps(bad))
   with self.assertRaises(ValueError):convert.portable_bundle(p,convert.Catalog(Path(tmp)/'bad'))

 def test_root_and_child_both_retain_all_frames(self):
  with tempfile.TemporaryDirectory() as tmp:
   definition='<Brush type="gbr_brush" filename="own.gih" brushApplication="0" scale="1" spacing=".2"/>'
   _,c=native(tmp,{'brush_definition':definition,'MaskingBrush/Preset/brush_definition':definition},{'own.gih':pipe(257,257,'random')})
   self.assertEqual(c.skipped,[])
   d=c.brushes[0]['descriptor'];self.assertEqual(len(d['tip']['animation']['frames']),257);self.assertEqual(len(d['behavior']['dual']['brush']['tip']['animation']['frames']),257)
