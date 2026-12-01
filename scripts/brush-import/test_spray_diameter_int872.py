"""Native Spray diameter uses Qt int followed by quint16 conversion."""
import tempfile
import unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset
from test_sketch_spray194 import native194


class SprayDiameterInt872Tests(unittest.TestCase):
 def test_narrowed_diameter_and_invalid_fraction(self):
  with tempfile.TemporaryDirectory() as tmp:
   for value in (' +12 ','65548','-65524'):
    with self.subTest(value=value):
     record=preset(native194('spraybrush',params={'Spray/diameter':value}),'diameter.kpp',Catalog(Path(tmp)/value.strip()),{})
     self.assertEqual(record['descriptor']['spray']['diameter'],12)
   record=preset(native194('spraybrush',params={'Spray/diameter':'12.5'}),'fraction.kpp',Catalog(Path(tmp)/'fraction'),{})

   self.assertEqual(record['descriptor']['spray']['diameter'],0)
