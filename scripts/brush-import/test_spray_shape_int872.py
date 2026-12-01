"""Native shape geometry uses Qt integer conversion."""
import tempfile
import unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset
from test_sketch_spray194 import native194


class SprayShapeInt872Tests(unittest.TestCase):
 def test_integer_geometry_and_invalid_fraction(self):
  with tempfile.TemporaryDirectory() as tmp:
   values={'SprayShape/enabled':'true','SprayShape/shape':'0','SprayShape/width':' +12 ','SprayShape/height':'7'}
   record=preset(native194('spraybrush',params=values),'shape.kpp',Catalog(Path(tmp)/'valid'),{})
   particle=record['descriptor']['spray']['particle']
   self.assertEqual((particle['width'],particle['height']),(12,7))
   values['SprayShape/width']='12.5'
   record=preset(native194('spraybrush',params=values),'fraction.kpp',Catalog(Path(tmp)/'fraction'),{})

   self.assertEqual(record['descriptor']['spray']['particle']['width'],0)
