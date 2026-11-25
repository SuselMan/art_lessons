"""Unchecked Hatching thickness has native 0.5 sensor factor."""
import tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class HatchingUncheckedThickness872(unittest.TestCase):
 def test_missing_and_zero_thickness_are_preserved(self):
  for option in ('','<param name="Hatching/thickness">0</param>'):
   with self.subTest(option=option),tempfile.TemporaryDirectory() as tmp:
    p=Path(tmp)/'hatch.kpp';p.write_bytes(kpp(engine='hatchingbrush',resources='<param name="PaintOpAction">1</param>'+option))
    c=Catalog(Path(tmp)/'out');convert_krita(p,c)
    self.assertEqual(c.skipped,[])
    self.assertEqual(c.brushes[0]['descriptor']['hatching']['thickness'],0)

 def test_public_import_checked_and_unchecked_are_distinct(self):
  for flag in (None,'false','0','true','no',' false '):
   with self.subTest(flag=flag),tempfile.TemporaryDirectory() as tmp:
    option='' if flag is None else '<param name="PressureThickness">'+flag+'</param>'
    xml='<param name="PaintOpAction">1</param><param name="Hatching/thickness">4</param><param name="ThicknessUseCurve">false</param>'+option
    p=Path(tmp)/'hatch.kpp';p.write_bytes(kpp(engine='hatchingbrush',resources=xml));c=Catalog(Path(tmp)/'out');convert_krita(p,c)
    self.assertEqual(c.skipped,[]);h=c.brushes[0]['descriptor']['hatching'];self.assertEqual(h['thickness'],4)
    if flag in ('true','no',' false '):self.assertEqual(h['dynamics']['thickness'],[])
    else:self.assertEqual(h['dynamics']['thickness'],[{'control':'off','minimum':0,'jitter':0,'curve':[[0,.5],[1,.5]]}])
