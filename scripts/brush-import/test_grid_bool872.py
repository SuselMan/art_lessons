"""Authored KPP values exercising Krita's Grid QVariant::toBool behavior."""
from pathlib import Path
import tempfile, unittest
from brush_contract import Catalog
from krita_import import convert_krita
from test_grid_wash137 import authored

class GridBool872(unittest.TestCase):
 def test_public_import_and_wash_rejection(self):
  for key,field in [('Grid/pressureDivision','pressureDivision'),('Grid/randomBorder','randomBorder')]:
   for text,expected in [('',False),('0',False),('FaLsE',False),('1',True),('true',True),('2',True),(' false ',True)]:
    with self.subTest(key=key,text=text),tempfile.TemporaryDirectory() as tmp:
     p=Path(tmp)/'grid.kpp';p.write_bytes(authored('1',{key:text}));c=Catalog(Path(tmp)/'direct');convert_krita(p,c)
     self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['grid'][field],expected)
     p.write_bytes(authored('2',{key:text}));wash=Catalog(Path(tmp)/'wash');convert_krita(p,wash)
     # 723bc764c: Wash keeps both dynamic options with the same Qt toBool value.
     self.assertEqual(wash.skipped,[]);self.assertIs(wash.brushes[0]['descriptor']['grid'][field],expected)
