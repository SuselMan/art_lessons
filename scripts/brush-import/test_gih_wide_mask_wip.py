"""Wide random GIH in independent mask components."""
import tempfile,unittest
from test_independent_mask190 import native
from test_gih_selection92 import pipe

class WideRandomMask(unittest.TestCase):
 def test_child_retains_all_frames(self):
  with tempfile.TemporaryDirectory() as tmp:
   _,c=native(tmp,{'MaskingBrush/Preset/brush_definition':'<Brush type="gbr_brush" filename="own.gih" brushApplication="0" scale="1" spacing=".2"/>'},{'own.gih':pipe(257,257,'random')})
   self.assertEqual(c.skipped,[])
   self.assertEqual(len(c.brushes[0]['descriptor']['behavior']['dual']['brush']['tip']['animation']['frames']),257)
