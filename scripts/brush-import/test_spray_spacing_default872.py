"""Missing native Spray spacing uses zero, not the legacy bridge default."""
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


class SpraySpacingDefault872Tests(unittest.TestCase):
 def test_missing_and_explicit_spacing(self):
  raw=native194('spraybrush')
  with Image.open(io.BytesIO(raw)) as image:root=ET.fromstring(image.info['preset'])
  node=next(p for p in root.findall('param') if p.get('name')=='Spray/spacing')
  with tempfile.TemporaryDirectory() as tmp:
   explicit=preset(raw,'explicit.kpp',Catalog(Path(tmp)/'explicit'),{})
   self.assertEqual(explicit['descriptor']['behavior']['spacing']['coefficient'],.25)
   root.remove(node)
   missing=preset(png_preset(root),'missing.kpp',Catalog(Path(tmp)/'missing'),{})
   self.assertEqual(missing['descriptor']['behavior']['spacing']['coefficient'],0)
