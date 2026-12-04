from pathlib import Path
import tempfile,json,unittest,base64,math,zipfile
from test_krita import kpp
from brush_contract import Catalog
from mypaint_import import mypaint_preset
from krita_import import preset,convert_krita
class MyPaintTests(unittest.TestCase):
    def test_noncanonical_qt_timer_flags_do_not_fall_back_to_ordinary(self):
        import base64
        for key in ('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'):
            for value in ('yes','no'):
                for kind in ('QString','bytearray'):
                    text=base64.b64encode(value.encode()).decode() if kind=='bytearray' else value
                    with self.subTest(key=key,value=value,kind=kind), tempfile.TemporaryDirectory() as tmp:
                        source=kpp(engine='mypaintbrush',resources=f'<param name="{key}" type="{kind}">{text}</param>')
                        with self.assertRaisesRegex(ValueError,'timer boolean'):preset(source,'timer.kpp',Catalog(Path(tmp)),{})

    def test_native_tilt_revision_and_portable_scope(self):
        import copy
        import convert
        with tempfile.TemporaryDirectory() as tmp:
            d=preset(kpp(engine='mypaintbrush'),'tilt.kpp',Catalog(Path(tmp)),{})['descriptor']
        self.assertEqual(d['version'],244)
        self.assertEqual(d['mypaint']['inputPolicy'],'krita-freehand-v2')
        convert.validate_portable_profile(d)
        invalid=copy.deepcopy(d);invalid['behavior']['timing']={'version':1,'rate':60,'ignoreDistanceSpacing':False}
        with self.assertRaisesRegex(ValueError,'tilt244'):convert.validate_portable_profile(invalid)

    def convert(self,settings):
        with tempfile.TemporaryDirectory()as d:return mypaint_preset(json.dumps({'version':3,'settings':settings}).encode(),'a.myb',Catalog(Path(d)))
    def test_raw_sensor_curves(self):
        d=self.convert({'radius_logarithmic':{'base_value':2,'inputs':{'pressure':[[0,-1],[1,0]]}}})['descriptor'];self.assertEqual(d['version'],55);self.assertAlmostEqual(d['mypaint']['baseRadius'],math.exp(2));self.assertEqual(d['mypaint']['settings'][0]['inputs'][0]['id'],0)
    def test_kpp_bytearray(self):
        encoded=base64.b64encode(json.dumps({'version':3,'settings':{}}).encode()).decode();data=kpp(engine='mypaintbrush',resources='<param name="MyPaint/json" type="bytearray">'+encoded+'</param>')
        with tempfile.TemporaryDirectory()as d:out=preset(data,'a.kpp',Catalog(Path(d)),{})
        self.assertEqual(out['descriptor']['mypaint']['kernel'],'libmypaint-1.6.1')
    def test_absent_json_uses_native_defaults_without_hiding_invalid_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for i,extra in enumerate(('', '<param name="EraserMode">true</param>', '<param name="PaintOpSettings/isAirbrushing">true</param><param name="PaintOpSettings/rate">20</param>')):
                with self.subTest(extra=extra):
                    out=preset(kpp(engine='mypaintbrush',resources=extra),'defaults.kpp',Catalog(root/str(i)),{})
                    d=out['descriptor'];self.assertEqual(d['mypaint']['settings'],[])
                    self.assertAlmostEqual(d['mypaint']['baseRadius'],math.exp(2))
                    self.assertEqual(d['mypaint']['erase'],'EraserMode' in extra)
                    self.assertEqual('timing' in d['behavior'],'isAirbrushing' in extra)
                    self.assertTrue(any(n['feature']=='mypaintDefaults' for n in out['compatibility']))
            with self.assertRaises(ValueError):
                preset(kpp(engine='mypaintbrush',resources='<param name="MyPaint/json">invalid</param>'),'invalid.kpp',Catalog(root/'invalid'),{})
    def test_kpp_bytearray_uses_qt_base64_and_stops_before_binary_suffix(self):
        for raw, expected_radius in (
            (b'\0\xff', 2),
            (b'{"version":3,"settings":{"radius_logarithmic":{"base_value":1,"inputs":{}}}}\0\xff', 1),
        ):
            with self.subTest(raw=raw), tempfile.TemporaryDirectory() as tmp:
                encoded = '!' + base64.b64encode(raw).decode().rstrip('=')
                source = kpp(engine='mypaintbrush', resources=f'<param name="MyPaint/json" type="bytearray">{encoded}</param>')
                out = preset(source, 'embedded.kpp', Catalog(Path(tmp)), {})
                self.assertAlmostEqual(out['descriptor']['mypaint']['baseRadius'], math.exp(expected_radius))
                self.assertEqual(any(n['feature'] == 'mypaintDefaults' for n in out['compatibility']), expected_radius == 2)

    def test_native_json_comments_and_trailing_commas(self):
        raw = (b'''/* preset */ {'comment':'literal /* text */ // "text"', // settings''' + b'\n'
               b"'version':3,'settings':{'radius_logarithmic':{'base_value':1,"
               b'"inputs":{"pressure":[[0,0],[1,1],],},},},} ignored')
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            loose = root/'own.myb'
            loose.write_bytes(raw)
            catalog = Catalog(root/'raw')
            convert_krita(loose, catalog)
            self.assertEqual(catalog.skipped, [])
            self.assertAlmostEqual(catalog.brushes[0]['descriptor']['mypaint']['baseRadius'], math.e)
            encoded = base64.b64encode(raw).decode()
            source = kpp(engine='mypaintbrush', resources=f'<param name="MyPaint/json" type="bytearray">{encoded}</param>')
            out = preset(source, 'embedded.kpp', Catalog(root/'embedded'), {})
            self.assertAlmostEqual(out['descriptor']['mypaint']['baseRadius'], math.e)
            with self.assertRaises(ValueError):
                mypaint_preset(raw, 'generic.myb', Catalog(root/'generic'))

    def test_native_json_scalar_conversion(self):
        raw = json.dumps({'version': 3, 'settings': {
            'radius_logarithmic': {'base_value': ' 0x1p0', 'inputs': {}},
            'hardness': {'base_value': True, 'inputs': {'pressure': [[False], [True, '0.5']]}},
        }}).encode()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            loose = root/'own.myb'
            loose.write_bytes(raw)
            catalog = Catalog(root/'raw')
            convert_krita(loose, catalog)
            self.assertEqual(catalog.skipped, [])
            options = catalog.brushes[0]['descriptor']['mypaint']
            self.assertAlmostEqual(options['baseRadius'], math.e)
            hardness = next(setting for setting in options['settings'] if setting['inputs'])
            self.assertEqual(hardness['base'], 1)
            self.assertEqual(hardness['inputs'][0]['points'], [[0, 0], [1, .5]])
            with self.assertRaises(ValueError):
                mypaint_preset(raw, 'generic.myb', Catalog(root/'generic'))

    def test_png_myb_defaults_when_libmypaint_rejects_header(self):
        for doc in ({'version': 2, 'settings': {'radius_logarithmic': {'base_value': 1, 'inputs': {}}}}, {'version': 3}):
            with self.subTest(doc=doc), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                raw = json.dumps(doc).encode()
                encoded = base64.b64encode(raw).decode()
                png = kpp(engine='mypaintbrush', resources=f'<param name="MyPaint/json" type="bytearray">{encoded}</param>')
                path = root/'koresource.myb'
                path.write_bytes(png)
                catalog = Catalog(root/'png')
                convert_krita(path, catalog)
                self.assertEqual(catalog.skipped, [])
                result = catalog.brushes[0]
                self.assertEqual(result['descriptor']['mypaint']['settings'], [])
                self.assertAlmostEqual(result['descriptor']['mypaint']['baseRadius'], math.exp(2))
                self.assertTrue(any(note['feature'] == 'mypaintDefaults' for note in result['compatibility']))
                path.write_bytes(raw)
                catalog = Catalog(root/'raw')
                convert_krita(path, catalog)
                self.assertEqual(catalog.brushes, [])
                self.assertEqual(len(catalog.skipped), 1)

    def test_bundle_raw_json(self):
        with tempfile.TemporaryDirectory()as tmp:
            path=Path(tmp)/'test.bundle'
            with zipfile.ZipFile(path,'w')as z:z.writestr('paintoppresets/test.myb',json.dumps({'version':3,'settings':{'radius_logarithmic':{'base_value':2,'inputs':{}}}}))
            catalog=Catalog(Path(tmp)/'out');convert_krita(path,catalog)
            self.assertEqual(len(catalog.brushes),1);self.assertEqual(catalog.skipped,[])
            standalone=Path(tmp)/'test.myb'
            with zipfile.ZipFile(path) as archive:standalone.write_bytes(archive.read('paintoppresets/test.myb'))
            second=Catalog(Path(tmp)/'standalone');convert_krita(standalone,second)
            self.assertEqual(second.brushes[0]['descriptor'],catalog.brushes[0]['descriptor'])
            self.assertEqual(second.brushes[0]['descriptor']['mypaint']['inputPolicy'],'krita-freehand-v2')
            self.assertAlmostEqual(catalog.brushes[0]['descriptor']['mypaint']['baseRadius'],math.exp(2))
    def test_rejections(self):
        for key,value in [('unknown',0),('paint_mode',1)]:
            with self.assertRaises(ValueError):self.convert({key:{'base_value':value,'inputs':{}}})
        with self.assertRaises(ValueError):self.convert({'hardness':{'base_value':.5,'inputs':{'pressure':[[1,0],[0,1]]}}})
