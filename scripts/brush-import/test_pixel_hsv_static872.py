"""Checked Pixel HSV with a disabled curve keeps Krita's static response."""
import tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class PixelHSVStatic872(unittest.TestCase):
 def test_public_import_constants(self):
  for option,target in (('h','hue'),('s','saturation'),('v','value')):
   for strength in (0,.25,1):
    with self.subTest(option=option,strength=strength),tempfile.TemporaryDirectory() as tmp:
     params=(f'<param name="PaintOpAction">1</param><param name="Pressure{option}">true</param>'
             f'<param name="{option}UseCurve">false</param><param name="{option}Value">{strength}</param>')
     p=Path(tmp)/'brush.kpp';p.write_bytes(kpp(engine='paintbrush',resources=params))
     catalog=Catalog(Path(tmp)/'out');convert_krita(p,catalog)
     self.assertEqual(catalog.skipped,[])
     response=catalog.brushes[0]['descriptor']['behavior']['colorAdjustment'][target]
     expected=.5 if option=='h' else (1-strength)/2+strength*strength
     self.assertEqual(response['curve'],[[0,expected],[1,expected]])
