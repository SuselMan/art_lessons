"""Public KPP regression for Deform's legacy host timer setting."""
import tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class DeformHostOnly872(unittest.TestCase):
 def test_legacy_true_and_explicit_airbrush_override(self):
  for value in (None,'false','true'):
   with self.subTest(value=value),tempfile.TemporaryDirectory() as tmp:
    setting='<param name="Deform/useMovementPaint">true</param>'
    if value is not None:setting+='<param name="PaintOpSettings/isAirbrushing">'+value+'</param>'
    path=Path(tmp)/'x.kpp';path.write_bytes(kpp(engine='deformbrush',mode='copy',resources=setting));catalog=Catalog(Path(tmp)/'out');convert_krita(path,catalog)
    self.assertEqual(catalog.skipped,[]);d=catalog.brushes[0]['descriptor'];timing=d['behavior'].get('timing')
    if value is None:self.assertEqual(timing,{'version':2,'rate':0,'hostRate':1,'ignoreDistanceSpacing':False,'updateSpacingBetweenDabs':False,'hostOnly':True})
    elif value=='false':self.assertIsNone(timing)
    else:self.assertEqual(timing,{'version':2,'rate':20,'hostRate':1,'ignoreDistanceSpacing':False,'updateSpacingBetweenDabs':False})
if __name__=='__main__':unittest.main()
