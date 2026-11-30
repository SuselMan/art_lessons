"""Paintop uses OptionsData's angle, not initializeTwin's separate field."""
import tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class HatchingDefaultAngle872(unittest.TestCase):
 def test_public_import_absent_and_explicit_angles(self):
  for option,expected in (('',-60),('<param name="Hatching/angle">-60</param>',-60),('<param name="Hatching/angle">0</param>',0)):
   with self.subTest(option=option),tempfile.TemporaryDirectory() as tmp:
    data='<param name="PaintOpAction">1</param><param name="Hatching/separation">6</param>'+option
    path=Path(tmp)/'hatch.kpp';path.write_bytes(kpp(engine='hatchingbrush',resources=data))
    catalog=Catalog(Path(tmp)/'out');convert_krita(path,catalog)
    self.assertEqual(catalog.skipped,[])
    self.assertEqual(catalog.brushes[0]['descriptor']['hatching']['angle'],expected)
