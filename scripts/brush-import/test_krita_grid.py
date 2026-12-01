from pathlib import Path
import tempfile,unittest
from test_krita import kpp
from brush_contract import Catalog
from krita_import import preset
class GridTests(unittest.TestCase):
    def convert(self,extra=''):
        data=kpp(engine='gridbrush',resources='<param name="Grid/gridWidth">20</param><param name="Grid/gridHeight">20</param><param name="Grid/divisionLevel">0</param><param name="Grid/scale">1</param>'+extra)
        with tempfile.TemporaryDirectory()as d:return preset(data,'test.kpp',Catalog(Path(d)),{})
    def test_legacy_diameter_and_point_source(self):
        a=self.convert('<param name="ColorOption/sampleInputColor">true</param>');self.assertEqual(a['descriptor']['version'],48);self.assertEqual(a['sourceDefaults']['sizePx'],20);self.assertEqual(a['descriptor']['mixer']['source'],'previousCanvas');self.assertFalse(a['descriptor']['grid']['colorPerCell'])
    def test_qt_true_eraser_values_select_native_erase(self):
        import base64
        for value in ('true','yes','no','YES',' false ','1'):
            for typed in (False,True):
                with self.subTest(value=value,typed=typed):
                    text=base64.b64encode(value.encode()).decode() if typed else value
                    flag='<param name="EraserMode"'+(' type="bytearray"' if typed else '')+'>'+text+'</param>'
                    d=self.convert(flag)['descriptor']
                    self.assertEqual(d['version'],291)
                    self.assertIs(d['behavior']['erase'],True)
        for value in ('','0','false','FALSE'):
            with self.subTest(value=value):
                d=self.convert('<param name="EraserMode">'+value+'</param>')['descriptor']
                self.assertIn('grid',d)
                self.assertNotIn('erase',d['behavior'])
    def test_sample_input_uses_qt_string_boolean(self):
        import base64
        for value in ('true','yes','no','YES',' false ','1'):
            for typed in (False,True):
                with self.subTest(value=value,typed=typed):
                    text=base64.b64encode(value.encode()).decode() if typed else value
                    flag='<param name="ColorOption/sampleInputColor"'+(' type="bytearray"' if typed else '')+'>'+text+'</param>'
                    d=self.convert(flag)['descriptor'];self.assertTrue(d['grid']['sampleInput']);self.assertEqual(d['mixer']['source'],'previousCanvas')
        for value in ('','0','false','FALSE'):
            with self.subTest(value=value):
                d=self.convert('<param name="ColorOption/sampleInputColor">'+value+'</param>')['descriptor']
                self.assertFalse(d['grid']['sampleInput']);self.assertNotIn('source',d['mixer'])
    def test_public_grid_qt_bytearray_sample_is_not_lost(self):
        import base64
        from krita_import import convert_krita
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);value=base64.b64encode(b'no').decode()
            extra='<param name="PaintOpAction">1</param><param name="Grid/gridWidth">20</param><param name="Grid/gridHeight">20</param><param name="Grid/divisionLevel">0</param><param name="Grid/scale">1</param><param name="ColorOption/sampleInputColor" type="bytearray">'+value+'</param>'
            path=root/'grid.kpp';path.write_bytes(kpp(engine='gridbrush',resources=extra));c=Catalog(root/'out');convert_krita(path,c)
            self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertTrue(d['grid']['sampleInput']);self.assertEqual(d['mixer']['source'],'previousCanvas')
    def test_random_opacity_uses_qt_string_boolean(self):
        import base64
        for value in ('true','yes','no','YES',' false ','1'):
            for typed in (False,True):
                with self.subTest(value=value,typed=typed):
                    text=base64.b64encode(value.encode()).decode() if typed else value
                    flag='<param name="ColorOption/useRandomOpacity"'+(' type="bytearray"' if typed else '')+'>'+text+'</param>'
                    self.assertTrue(self.convert(flag)['descriptor']['grid']['randomOpacity'])
        for value in ('','0','false','FALSE'):
            with self.subTest(value=value):
                self.assertFalse(self.convert('<param name="ColorOption/useRandomOpacity">'+value+'</param>')['descriptor']['grid']['randomOpacity'])

    def test_public_qt_bytearray_random_opacity_is_retained(self):
        import base64
        from krita_import import convert_krita
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);value=base64.b64encode(b'no').decode()
            extra='<param name="PaintOpAction">1</param><param name="Grid/gridWidth">20</param><param name="Grid/gridHeight">20</param><param name="Grid/divisionLevel">0</param><param name="Grid/scale">1</param><param name="ColorOption/useRandomOpacity" type="bytearray">'+value+'</param>'
            path=root/'grid.kpp';path.write_bytes(kpp(engine='gridbrush',resources=extra));c=Catalog(root/'out');convert_krita(path,c)
            self.assertEqual(c.skipped,[]);self.assertTrue(c.brushes[0]['descriptor']['grid']['randomOpacity'])
    def test_color_per_cell_uses_qt_string_boolean(self):
        import base64
        for value in ('true','yes','no','YES',' false ','1'):
            for typed in (False,True):
                with self.subTest(value=value,typed=typed):
                    text=base64.b64encode(value.encode()).decode() if typed else value
                    flag='<param name="ColorOption/colorPerParticle"'+(' type="bytearray"' if typed else '')+'>'+text+'</param>'
                    self.assertTrue(self.convert(flag)['descriptor']['grid']['colorPerCell'])
        for value in ('','0','false','FALSE'):
            with self.subTest(value=value):
                self.assertFalse(self.convert('<param name="ColorOption/colorPerParticle">'+value+'</param>')['descriptor']['grid']['colorPerCell'])

    def test_public_grid_color_per_cell_bytearray(self):
        import base64
        from krita_import import convert_krita
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);value=base64.b64encode(b'no').decode()
            extra='<param name="PaintOpAction">1</param><param name="Grid/gridWidth">20</param><param name="Grid/gridHeight">20</param><param name="Grid/divisionLevel">0</param><param name="Grid/scale">1</param><param name="ColorOption/colorPerParticle" type="bytearray">'+value+'</param>'
            path=root/'grid.kpp';path.write_bytes(kpp(engine='gridbrush',resources=extra));c=Catalog(root/'out');convert_krita(path,c)
            self.assertEqual(c.skipped,[]);self.assertTrue(c.brushes[0]['descriptor']['grid']['colorPerCell'])
    def test_background_options_use_qt_string_boolean(self):
        import base64
        for native,key in (('fillBackground','fillBackground'),('mixBgColor','mixBackground')):
            for value in ('true','yes','no','YES',' false ','1'):
                for typed in (False,True):
                    with self.subTest(native=native,value=value,typed=typed):
                        text=base64.b64encode(value.encode()).decode() if typed else value
                        flag='<param name="ColorOption/'+native+'"'+(' type="bytearray"' if typed else '')+'>'+text+'</param>'
                        self.assertTrue(self.convert(flag)['descriptor']['grid'][key])
            for value in ('','0','false','FALSE'):
                with self.subTest(native=native,value=value):
                    d=self.convert('<param name="ColorOption/'+native+'">'+value+'</param>')['descriptor']
                    self.assertNotIn(key,d['grid'])

    def test_public_grid_background_bytearray(self):
        import base64
        from krita_import import convert_krita
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);value=base64.b64encode(b'no').decode()
            for native,key in (('fillBackground','fillBackground'),('mixBgColor','mixBackground')):
                extra='<param name="PaintOpAction">1</param><param name="Grid/gridWidth">20</param><param name="Grid/gridHeight">20</param><param name="Grid/divisionLevel">0</param><param name="Grid/scale">1</param><param name="ColorOption/'+native+'" type="bytearray">'+value+'</param>'
                path=root/(native+'.kpp');path.write_bytes(kpp(engine='gridbrush',resources=extra));c=Catalog(root/('out'+native));convert_krita(path,c)
                self.assertEqual(c.skipped,[]);self.assertTrue(c.brushes[0]['descriptor']['grid'][key])
    def test_random_hsv_qt_boolean_and_integer_values(self):
        import base64
        for flag in ('yes','no','YES',' false '):
            for typed in (False,True):
                with self.subTest(flag=flag,typed=typed):
                    text=base64.b64encode(flag.encode()).decode() if typed else flag
                    field='<param name="ColorOption/useRandomHSV"'+(' type="bytearray"' if typed else '')+'>'+text+'</param>'
                    d=self.convert(field+'<param name="ColorOption/hue">90</param><param name="ColorOption/saturation">-50</param><param name="ColorOption/value">1.5</param>')['descriptor']
                    self.assertEqual(d['grid']['hsv'],{'hue':.5,'saturation':-.5,'value':0})
        for flag in ('','0','false','FALSE'):
            with self.subTest(flag=flag):
                d=self.convert('<param name="ColorOption/useRandomHSV">'+flag+'</param>')['descriptor']
                self.assertNotIn('hsv',d['grid'])

    def test_canonical_hsv_uses_qt_integer_values(self):
        import base64
        for flag in ('true','1'):
            for value,expected in (('1.5',0),('1e1',0),('garbage',0),(' 90 ',.5),('-180',-1)):
                for typed in (False,True):
                    with self.subTest(flag=flag,value=value,typed=typed):
                        text=base64.b64encode(value.encode()).decode() if typed else value
                        extra='<param name="ColorOption/useRandomHSV">'+flag+'</param><param name="ColorOption/hue"'+(' type="bytearray"' if typed else '')+'>'+text+'</param>'
                        self.assertEqual(self.convert(extra)['descriptor']['grid']['hsv']['hue'],expected)

    def test_public_grid_hsv_qt_bytearray(self):
        import base64
        from krita_import import convert_krita
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);value=base64.b64encode(b'no').decode()
            extra='<param name="PaintOpAction">1</param><param name="Grid/gridWidth">20</param><param name="Grid/gridHeight">20</param><param name="Grid/divisionLevel">0</param><param name="Grid/scale">1</param><param name="ColorOption/useRandomHSV" type="bytearray">'+value+'</param><param name="ColorOption/hue">90</param>'
            path=root/'grid.kpp';path.write_bytes(kpp(engine='gridbrush',resources=extra));c=Catalog(root/'out');convert_krita(path,c)
            self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['grid']['hsv']['hue'],.5)
    def test_plain_foreground_grid_stays_supported(self):
        a=self.convert();self.assertNotIn('source',a['descriptor']['mixer']);self.assertEqual(a['descriptor']['mixer']['load'],1)
    def test_background_hsv_and_invalid_shape_rejected(self):
        d=self.convert('<param name="ColorOption/fillBackground">true</param>')['descriptor'];self.assertEqual(d['version'],70);self.assertTrue(d['grid']['fillBackground'])
        d=self.convert('<param name="ColorOption/useRandomHSV">true</param><param name="ColorOption/hue">90</param><param name="ColorOption/saturation">-50</param>')['descriptor'];self.assertEqual(d['grid']['hsv'],{'hue':.5,'saturation':-.5,'value':0})
        with self.assertRaisesRegex(ValueError,'HSV'):self.convert('<param name="ColorOption/useRandomHSV">true</param><param name="ColorOption/hue">181</param>')
        with self.assertRaisesRegex(ValueError,'shape'):self.convert('<param name="GridShape/shape">10</param>')
