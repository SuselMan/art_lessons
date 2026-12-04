"""Particle eraser is limited to an ordinary direct request."""
import tempfile,unittest
from pathlib import Path
from test_krita import kpp
from brush_contract import Catalog
from krita_import import convert_krita
from particle_erase232 import particle_erase232_scope

class ParticleErase232(unittest.TestCase):
 def test_public_erase_and_excluded_timer(self):
  for mode,eraser in (('normal','<param name="EraserMode">true</param>'),('erase','')):
   with self.subTest(mode=mode),tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'brush.kpp';path.write_bytes(kpp(engine='particlebrush',mode=mode,resources='<param name="PaintOpAction">1</param>'+eraser))
    c=Catalog(Path(tmp)/'out');convert_krita(path,c)
    self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor']
    self.assertEqual(d['version'],232);self.assertTrue(d['behavior']['erase']);self.assertTrue(particle_erase232_scope(d))
    d['behavior']['timing']={'version':1};self.assertFalse(particle_erase232_scope(d))
  with tempfile.TemporaryDirectory() as tmp:
   path=Path(tmp)/'brush.kpp';path.write_bytes(kpp(engine='particlebrush',resources='<param name="PaintOpAction">1</param><param name="EraserMode">true</param><param name="PaintOpSettings/isAirbrushing">true</param>'))
   # 1fcf1d722: a timed eraser imports on the native clock (v195), outside the untimed 232 scope.
   c=Catalog(Path(tmp)/'out');convert_krita(path,c);self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor']
   self.assertEqual(d['version'],195);self.assertTrue(d['behavior']['erase']);self.assertIn('timing',d['behavior']);self.assertFalse(particle_erase232_scope(d))
