"""Krita Spray's jitter slider permits 5; 194/195 retain the value."""
import tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class SprayJitterFive(unittest.TestCase):
    def test_public_jitter_slider_and_bounds(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for timed in (False,True):
                for value,enabled,expected in [('4','true',4),('5','true',5),('5.1','true',None),('5','false',0)]:
                    with self.subTest(timed=timed,value=value,enabled=enabled):
                        options='<param name="PaintOpAction">1</param><param name="Spray/jitterMovement">'+enabled+'</param><param name="Spray/jitterMoveAmount">'+value+'</param>'
                        if timed:options+='<param name="PaintOpSettings/isAirbrushing">true</param>'
                        stem=str(timed)+value+enabled;path=root/(stem+'.kpp');path.write_bytes(kpp(engine='spraybrush',resources=options));catalog=Catalog(root/('out-'+stem));convert_krita(path,catalog)
                        if expected is None:self.assertEqual(catalog.brushes,[]);self.assertEqual(len(catalog.skipped),1)
                        else:self.assertEqual(catalog.skipped,[]);self.assertEqual(catalog.brushes[0]['descriptor']['spray']['jitter'],expected)
