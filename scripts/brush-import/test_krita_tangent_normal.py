from pathlib import Path
import tempfile,unittest
from test_krita import kpp
from brush_contract import Catalog
from krita_import import preset

class TangentNormalTests(unittest.TestCase):
    def convert(self,extra=''):
        with tempfile.TemporaryDirectory()as d:return preset(kpp(engine='tangentnormal',resources=extra),'normal.kpp',Catalog(Path(d)),{})
    def test_default_and_swizzles(self):
        d=self.convert()['descriptor'];self.assertEqual(d['tangentNormal'],{'version':1,'direction':'tilt','channels':[0,2,4],'elevationSensitivity':1,'mix':.5});self.assertEqual(d['behavior']['rendering']['accumulation'],'directOver')
        d=self.convert('<param name="Tangent/directionType">3</param><param name="Tangent/swizzleGreen">3</param><param name="Tangent/elevationSensitivity">25</param>')['descriptor']
        self.assertEqual(d['tangentNormal']['direction'],'mix');self.assertEqual(d['tangentNormal']['channels'],[0,3,4]);self.assertEqual(d['tangentNormal']['elevationSensitivity'],.25)
    def test_rotation_uses_recorded_twist(self):
        d=self.convert('<param name="Tangent/directionType">2</param>')['descriptor'];self.assertEqual(d['version'],216);self.assertEqual(d['tangentNormal']['direction'],'rotation')
    def test_invalid_and_missing_sensor(self):
        for key,value in [('directionType','1.5'),('swizzleRed','6'),('mixValue','nan'),('elevationSensitivity','-1')]:
            with self.assertRaises(ValueError):self.convert('<param name="Tangent/'+key+'">'+value+'</param>')

class TangentCompoundScatterTests(unittest.TestCase):
    def test_root_buildup_scatter_compound(self):
        from tempfile import TemporaryDirectory
        from pathlib import Path
        from brush_contract import Catalog
        from krita_import import preset
        extra='<param name="PressureScatter">true</param><param name="ScatterValue">5</param><param name="ScattercurveMode">1</param><param name="ScatterSensor"><![CDATA[<params id="sensorslist"><ChildSensor id="pressure"/><ChildSensor id="speed"/></params>]]></param>'
        with TemporaryDirectory() as folder:
            d=preset(kpp(engine='tangentnormal',resources=extra),'normal.kpp',Catalog(Path(folder)),{})['descriptor']
        self.assertEqual(d['version'],148);self.assertEqual(d['scatter']['radius'],5)
        self.assertEqual(d['behavior']['modulations']['scatter'][0]['combine']['constant'],5)
