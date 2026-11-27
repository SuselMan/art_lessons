"""KisDomUtils C-locale first, then bounded German fallback for diameter."""
import tempfile,unittest,xml.etree.ElementTree as ET
from legacy_radius872 import auto_generator_diameter
import test_legacy_radius872 as fixtures

class GeneratorDomDouble872(unittest.TestCase):
 def test_native_c_first_and_german_fallback(self):
  for text,expected in (('1.234',1.234),('1,234',1.234),('1.234,5',1234.5),('1.234.567',1234567),('1,5e2',150),('+,5',.5),(' 1,5 ',1.5),('bad',0)):
   with self.subTest(text=text):self.assertEqual(auto_generator_diameter(ET.fromstring('<MaskGenerator radius="'+text+'" diameter="9"/>')),expected)
 def test_public_pixel_radius_and_diameter_match_decimal_controls(self):
  for key in ('radius','diameter'):
   with self.subTest(key=key),tempfile.TemporaryDirectory() as tmp:
    from pathlib import Path
    root=Path(tmp);(root/'comma').mkdir();(root/'plain').mkdir()
    a=fixtures.imported(root/'comma',fixtures.generator(**{key:'1,5'}));b=fixtures.imported(root/'plain',fixtures.generator(**{key:'1.5'}))
    self.assertEqual(a['sourceDefaults']['sizePx'],1.5);self.assertEqual(b['sourceDefaults']['sizePx'],1.5)
    da=dict(a['descriptor']);db=dict(b['descriptor']);self.assertNotEqual(da.pop('id'),db.pop('id'));self.assertEqual(da,db)
 def test_public_mask_resource_diameter_matches_native(self):
  with tempfile.TemporaryDirectory() as tmp:
   brush=fixtures.LegacyRadius872Tests().masking_brush(tmp,{'radius':'1,5','diameter':'9'})
   self.assertEqual(brush['descriptor']['behavior']['dual']['sizePolicy'],{'kind':'resource','diameter':1.5})
 def test_sketch_closed_scope_accepts_german_diameter(self):
  with tempfile.TemporaryDirectory() as tmp:
   brush=fixtures.LegacyRadius872Tests().sketch_import(tmp,radius='1,5')
   self.assertEqual(brush['sourceDefaults']['sizePx'],1.5)
