"""Native single-sensor Scatter admits strength 5 (Krita's option maximum)."""
import tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class NativeScatterFive(unittest.TestCase):
    def test_public_single_pressure_scatter_preserves_five(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for engine in ('paintbrush','colorsmudge','tangentnormal'):
                for strength in ('4','5'):
                    with self.subTest(engine=engine,strength=strength):
                        options='<param name="PaintOpAction">1</param><param name="PressureScatter">true</param><param name="ScatterValue">'+strength+'</param><param name="ScatterUseCurve">true</param><param name="ScatterSensor"><![CDATA[<params id="pressure"/>]]></param><param name="Scattering/AxisX">true</param><param name="Scattering/AxisY">true</param>'
                        stem=engine+strength;path=root/(stem+'.kpp');path.write_bytes(kpp(engine=engine,resources=options));c=Catalog(root/('out-'+stem));convert_krita(path,c)
                        self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['scatter']['radius'],float(strength))
