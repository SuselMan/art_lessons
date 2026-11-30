"""Native missing particleCount is zero; density/background stay independent."""
import io
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

from PIL import Image
from brush_contract import Catalog
from krita_import import preset
from native_mask190 import png_preset
from test_sketch_spray194 import native194


class SprayCountDefault872Tests(unittest.TestCase):
 def test_missing_count_and_independent_density_background(self):
  for options in ({}, {'Spray/useDensity':'true','Spray/coverage':'30'}, {'ColorOption/fillBackground':'true'}):
   with self.subTest(options=options), tempfile.TemporaryDirectory() as tmp:
    raw=native194('spraybrush',params=options)
    with Image.open(io.BytesIO(raw)) as image:
     root=ET.fromstring(image.info['preset'])
    node=next(p for p in root.findall('param') if p.get('name')=='Spray/particleCount')
    root.remove(node)
    record=preset(png_preset(root),'missing.kpp',Catalog(Path(tmp)/'out'),{})
    spray=record['descriptor']['spray']
    self.assertEqual(spray['count'],0)
    if 'Spray/useDensity' in options:self.assertAlmostEqual(spray['density'],.3)
    if 'ColorOption/fillBackground' in options:self.assertTrue(spray['color']['fillBackground'])

 def test_explicit_count_is_preserved(self):
  with tempfile.TemporaryDirectory() as tmp:
   record=preset(native194('spraybrush'),'explicit.kpp',Catalog(Path(tmp)/'out'),{})
   self.assertEqual(record['descriptor']['spray']['count'],7)
