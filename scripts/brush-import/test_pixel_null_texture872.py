"""Public Pixel KPP: a null texture identity is disabled by Krita."""
import tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class NullTexture872(unittest.TestCase):
 def convert(self,extra):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);path=root/'x.kpp';path.write_bytes(kpp(resources='<param name="Texture/Pattern/Enabled">true</param>'+extra))
   catalog=Catalog(root/'out');convert_krita(path,catalog);return catalog
 def test_null_identity_and_orphaned_payload_disable_texture(self):
  for extra in ('','<param name="Texture/Pattern/Pattern">not base64</param>'):
   with self.subTest(extra=extra):
    c=self.convert(extra);self.assertEqual(c.skipped,[]);row=c.brushes[0];self.assertNotIn('texture',row['descriptor']);self.assertTrue(any(n['feature']=='nullTexture' for n in row['compatibility']))
 def test_missing_link_leaves_plain_root_pixel_stroke(self):
  for field in ('PatternFileName', 'Name'):
   with self.subTest(field=field):
    catalog = self.convert('<param name="Texture/Pattern/'+field+'">missing</param>')
    self.assertEqual(catalog.skipped, [])
    row, = catalog.brushes
    self.assertNotIn('texture', row['descriptor'])
    self.assertIn('missingTexture', [note['feature'] for note in row['compatibility']])
 def test_invalid_checksum_only_is_not_treated_as_null(self):
  for field in ('PatternMD5Sum', 'PatternMD5'):
   with self.subTest(field=field):
    catalog = self.convert('<param name="Texture/Pattern/'+field+'">missing</param>')
    self.assertEqual(len(catalog.skipped), 1)
    self.assertEqual(catalog.brushes, [])
 def test_qt_true_mask_flags_do_not_use_root_null_fallback(self):
  for flag in ('yes','no','true','1'):
   with self.subTest(flag=flag):
    c=self.convert('<param name="PaintOpAction">2</param><param name="MaskingBrush/Enabled">'+flag+'</param>')
    for row in c.brushes:self.assertFalse(any(n['feature']=='nullTexture' for n in row['compatibility']))
 def test_duplicate_mask_flags_resolve_last_and_other_duplicates_rejected(self):
  # af5908ed2: flag slots follow fromXML last-wins; d7cc94cee: Build-up ignores the mask.
  c=self.convert('<param name="MaskingBrush/Enabled">false</param><param name="MaskingBrush/Enabled">yes</param>')
  self.assertEqual(c.skipped,[]);self.assertEqual(len(c.brushes),1);d=c.brushes[0]['descriptor'];self.assertNotIn('dual',d['behavior']);self.assertNotIn('texture',d)
  c=self.convert('<param name="FlowValue">0.5</param><param name="FlowValue">0.4</param>')
  self.assertEqual(c.brushes,[]);self.assertEqual(len(c.skipped),1);self.assertIn('Duplicate Krita parameter',c.skipped[0]['reasons'][0])
if __name__=='__main__':unittest.main()
