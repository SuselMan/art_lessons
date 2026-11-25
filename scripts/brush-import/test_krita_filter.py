from pathlib import Path
import tempfile,unittest
from test_krita import kpp
from brush_contract import Catalog
from krita_import import preset
class FilterTests(unittest.TestCase):
    def convert(self,kind='gaussian blur',extra=''):
        data=kpp(engine='filter',mode='copy',resources='<param name="Filter/id">'+kind+'</param>'+extra)
        with tempfile.TemporaryDirectory()as d:return preset(data,'filter.kpp',Catalog(Path(d)),{})
    def test_factory_defaults(self):
        blur=self.convert()['descriptor'];sharp=self.convert('unsharp')['descriptor'];self.assertEqual(blur['filter']['radiusX'],5);self.assertEqual(sharp['filter']['radiusX'],1);self.assertEqual(sharp['filter']['amount'],.5);self.assertEqual(blur['mixer']['source'],'previousCanvas');self.assertEqual(blur['version'],52);self.assertEqual(sharp['version'],52);self.assertNotIn('spatialPolicy',sharp['filter'])
    def test_config_and_rejections(self):
        extra='<filterconfig><param name="horizRadius">0</param><param name="vertRadius">8</param></filterconfig>'
        f=self.convert(extra=extra)['descriptor']['filter'];self.assertEqual((f['radiusX'],f['radiusY']),(0,8))
        sharp=self.convert(kind='unsharp',extra='<param name="Filter/smudgeMode">true</param>')['descriptor'];self.assertEqual(sharp['version'],159);self.assertEqual(sharp['filter']['sourcePolicy'],'canonical-begin-v1');self.assertEqual(sharp['filter']['spatialPolicy'],'unsharp-lab-halo-v1')
        with self.assertRaisesRegex(ValueError,'Unsupported'):self.convert('unknown')
    def test_gaussian_nested_config_is_replaced_by_root_or_defaults(self):
        nested='<param name="Filter/configuration"><![CDATA[<params><param name="horizRadius">2</param><param name="vertRadius">3</param></params>]]></param>'
        fallback=self.convert(extra=nested)['descriptor']['filter'];self.assertEqual((fallback['radiusX'],fallback['radiusY']),(5,5))
        root='<filterconfig><param name="horizRadius">7</param><param name="vertRadius">9</param></filterconfig>'
        explicit=self.convert(extra=nested+root)['descriptor']['filter'];self.assertEqual((explicit['radiusX'],explicit['radiusY']),(7,9))
