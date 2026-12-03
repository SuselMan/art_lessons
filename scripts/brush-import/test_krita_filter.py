from pathlib import Path
import tempfile,unittest
from test_krita import kpp
from brush_contract import Catalog
from krita_import import preset
class FilterTests(unittest.TestCase):
    def test_ordinary_gaussian_mask_widget_radius(self):
        import copy
        from convert import validate_portable_profile
        cfg='<filterconfig><param name="horizRadius">19</param><param name="vertRadius">16.5</param></filterconfig>'
        result=self.convert(extra=cfg);d=result['descriptor']
        self.assertEqual(d['version'],52)
        self.assertEqual((d['filter']['radiusX'],d['filter']['radiusY']),(19,16.5))
        validate_portable_profile(d)
        validate_portable_profile(self.convert(extra=cfg.replace('19','100'))['descriptor'])
        for change in (lambda x:x['behavior'].update(erase=True),lambda x:x.update(version=51),lambda x:x['filter'].update(radiusX=100.01),lambda x:x['filter'].update(smudgeMode=True)):
            bad=copy.deepcopy(d);change(bad)
            with self.assertRaisesRegex(ValueError,'wide spatial Filter'):validate_portable_profile(bad)
        with self.assertRaises(ValueError):self.convert(extra=cfg.replace('19','100.01'))
        self.assertTrue(self.convert(extra='<param name="Filter/smudgeMode">true</param>'+cfg)['descriptor']['filter']['smudgeMode'])
        with self.assertRaises(ValueError):self.convert(extra='<param name="EraserMode">yes</param>'+cfg)
        # Filter/smudgeMode and PressureFlow use QVariant::toBool: 'yes' is true (af5908ed2).
        def descriptor(extra):
            d=self.convert(extra=extra+cfg)['descriptor'];d.pop('id');return d
        for flag in ('Filter/smudgeMode','PressureFlow'):
            with self.subTest(flag=flag):
                self.assertEqual(descriptor(f'<param name="{flag}">yes</param>'),descriptor(f'<param name="{flag}">true</param>'))
        with self.assertRaises(ValueError):self.convert(kind='unsharp',extra='<filterconfig><param name="halfSize">100</param></filterconfig>')
    def test_ordinary_unsharp_wide_radius_and_closed_scope(self):
        import copy
        from convert import validate_portable_profile
        cfg='<filterconfig><param name="halfSize">19</param></filterconfig>'
        d=self.convert(kind='unsharp',extra=cfg)['descriptor']
        validate_portable_profile(self.convert(kind='unsharp',extra=cfg.replace('19','99.99'))['descriptor'])
        self.assertEqual((d['filter']['radiusX'],d['filter']['radiusY']),(19,19));validate_portable_profile(d)
        for change in (lambda x:x['behavior'].update(erase=True),lambda x:x['filter'].update(radiusY=18),lambda x:x['filter'].update(radiusX=19.1)):
            bad=copy.deepcopy(d);change(bad)
            with self.assertRaisesRegex(ValueError,'wide spatial Filter'):validate_portable_profile(bad)
        self.assertTrue(self.convert(kind='unsharp',extra='<param name="Filter/smudgeMode">true</param>'+cfg)['descriptor']['filter']['smudgeMode'])
    def test_wide_gaussian_portable_rejects_forged_erase(self):
        import base64,json
        from convert import portable_bundle
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);catalog=Catalog(root/'source')
            data=kpp(engine='filter',mode='copy',resources='<param name="Filter/id">gaussian blur</param><filterconfig><param name="horizRadius">19</param><param name="vertRadius">1</param></filterconfig>')
            catalog.brushes.append(preset(data,'wide.kpp',catalog,{}))
            envelope={'library':catalog.write(),'assets':{k:base64.b64encode((catalog.output/v['file']).read_bytes()).decode() for k,v in catalog.assets.items()}}
            path=root/'wide.grafetto-brushes.json';path.write_text(json.dumps(envelope))
            out=Catalog(root/'good');portable_bundle(path,out);self.assertEqual(out.brushes,catalog.brushes)
            envelope['library']['brushes'][0]['descriptor']['behavior']['erase']=True;path.write_text(json.dumps(envelope))
            bad=Catalog(root/'bad')
            with self.assertRaisesRegex(ValueError,'wide spatial Filter'):portable_bundle(path,bad)
            self.assertEqual(bad.brushes,[]);self.assertEqual(bad.assets,{})
    def test_wide_unsharp_portable_rejects_unequal_radius(self):
        import base64,json
        from convert import portable_bundle
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);catalog=Catalog(root/'source')
            data=kpp(engine='filter',mode='copy',resources='<param name="Filter/id">unsharp</param><filterconfig><param name="halfSize">19</param></filterconfig>')
            catalog.brushes.append(preset(data,'wide.kpp',catalog,{}))
            envelope={'library':catalog.write(),'assets':{k:base64.b64encode((catalog.output/v['file']).read_bytes()).decode() for k,v in catalog.assets.items()}}
            path=root/'wide.grafetto-brushes.json';path.write_text(json.dumps(envelope))
            out=Catalog(root/'good');portable_bundle(path,out);self.assertEqual(out.brushes,catalog.brushes)
            envelope['library']['brushes'][0]['descriptor']['filter']['radiusY']=18;path.write_text(json.dumps(envelope));bad=Catalog(root/'bad')
            with self.assertRaisesRegex(ValueError,'wide spatial Filter'):portable_bundle(path,bad)
            self.assertEqual(bad.brushes,[]);self.assertEqual(bad.assets,{})
    def convert(self,kind='gaussian blur',extra=''):
        data=kpp(engine='filter',mode='copy',resources='<param name="Filter/id">'+kind+'</param>'+extra)
        with tempfile.TemporaryDirectory()as d:return preset(data,'filter.kpp',Catalog(Path(d)),{})
    def test_factory_defaults(self):
        blur=self.convert()['descriptor'];sharp=self.convert('unsharp')['descriptor'];self.assertEqual(blur['filter']['radiusX'],5);self.assertEqual(sharp['filter']['radiusX'],1);self.assertEqual(sharp['filter']['amount'],.5);self.assertEqual(blur['mixer']['source'],'previousCanvas');self.assertEqual(blur['version'],52);self.assertEqual(sharp['version'],192);self.assertEqual(sharp['filter']['spatialPolicy'],'unsharp-lab-halo-v1');self.assertFalse(sharp['filter']['smudgeMode'])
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
