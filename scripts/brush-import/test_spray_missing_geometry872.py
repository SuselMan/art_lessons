"""Do not silently replace missing native zero geometry with positive defaults."""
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


class SprayMissingGeometry872Tests(unittest.TestCase):
 def test_each_missing_geometry_is_rejected(self):
  raw=native194('spraybrush')
  for key in ('Spray/diameter','Spray/scale','Spray/aspect'):
   with self.subTest(key=key), tempfile.TemporaryDirectory() as tmp:
    with Image.open(io.BytesIO(raw)) as image:root=ET.fromstring(image.info['preset'])
    root.remove(next(p for p in root.findall('param') if p.get('name')==key))
    with self.assertRaisesRegex(ValueError,'Unsupported zero native Spray geometry'):
     preset(png_preset(root),'missing.kpp',Catalog(Path(tmp)/'out'),{})
