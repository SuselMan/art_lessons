from pathlib import Path
import tempfile,unittest
from test_krita import kpp
from brush_contract import Catalog
from krita_import import DEFAULT_NATIVE_INPUT_POLICY,preset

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
    def test_eraser_mode_uses_existing_composite_and_retains_identity(self):
        action='<param name="PaintOpAction">1</param>'
        for composite,kind,value in [('normal','string','true'),('multiply','internal','true'),('unknown','bytearray','dHJ1ZQ==')]:
            with self.subTest(composite=composite,kind=kind),tempfile.TemporaryDirectory() as tmp:
                flag=f'<param name="EraserMode" type="{kind}">{value}</param>'
                actual=preset(kpp(engine='tangentnormal',mode=composite,resources=action+flag),'a.kpp',Catalog(Path(tmp)/'a'),{})['descriptor']
                reference=preset(kpp(engine='tangentnormal',mode='erase',resources=action),'b.kpp',Catalog(Path(tmp)/'b'),{})['descriptor']
                self.assertTrue(actual['behavior']['erase']);self.assertNotEqual(actual['id'],reference['id'])
                actual.pop('id');reference.pop('id');self.assertEqual(actual,reference)
    def test_eraser_mode_rejects_unimplemented_scopes(self):
        flag='<param name="EraserMode">true</param>'
        for extra in ('<param name="PaintOpAction">2</param><param name="MaskingBrush/Enabled">true</param>','<param name="PaintOpAction">1</param><param name="MaskingBrush/Enabled">true</param>','<param name="PaintOpAction">1</param><param name="Texture/Pattern/Enabled">true</param>','<param name="PaintOpAction">1</param><param name="PaintOpSettings/isAirbrushing">true</param>'):
            with self.subTest(extra=extra),self.assertRaises(ValueError):self.convert(flag+extra)

    def test_tangent_scalar_texture_auto_inverts_for_erase(self):
        import io
        from PIL import Image
        image=Image.new('L',(2,2));image.putdata([0,80,160,255])
        png=io.BytesIO();image.save(png,format='PNG')
        options=('<param name="Texture/Pattern/Enabled">true</param>'
                 '<param name="Texture/Pattern/PatternFileName">pattern.png</param>'
                 '<param name="Texture/Pattern/TexturingMode">3</param>'
                 '<param name="Texture/Pattern/AutoInvertOnErase">true</param>'
                 '<param name="EraserMode">true</param>')
        with tempfile.TemporaryDirectory() as folder:
            catalog=Catalog(Path(folder))
            d=preset(kpp(engine='tangentnormal',resources=options),'normal.kpp',catalog,{'pattern.png':png.getvalue()})['descriptor']
            self.assertEqual(d['version'],295)
            self.assertTrue(d['behavior']['erase'])
            self.assertEqual(d['texture']['application']['mode'],'subtract')
            self.assertNotEqual(d['texture']['id'],d['texture']['eraseId'])
            timed=options+'<param name="PaintOpSettings/isAirbrushing">true</param>'
            d=preset(kpp(engine='tangentnormal',resources=timed),'timed.kpp',catalog,{'pattern.png':png.getvalue()},_default_input_policy=DEFAULT_NATIVE_INPUT_POLICY)['descriptor']
            self.assertEqual(d['version'],195)
            self.assertEqual(d['behavior']['timing']['version'],2)
            self.assertEqual(d['behavior']['rendering']['accumulation'],'directOver')
            self.assertTrue(d['behavior']['erase'])
            self.assertNotEqual(d['texture']['id'],d['texture']['eraseId'])

    def test_texture_cutoff_and_phase_use_native_integer_fields(self):
        import io
        from PIL import Image

        pattern=Image.new('L',(2,2))
        pattern.putdata([0,80,160,255])
        png=io.BytesIO()
        pattern.save(png,format='PNG')
        common=('<param name="Texture/Pattern/Enabled">true</param>'
                '<param name="Texture/Pattern/PatternFileName">pattern.png</param>'
                '<param name="Texture/Pattern/AutoInvertOnErase">true</param>'
                '<param name="EraserMode">true</param>')
        cases=(
            {'OffsetX': ('1.5', '0'), 'OffsetY': ('1e0', '0'),
             'CutoffPolicy': ('1', '1'), 'CutoffLeft': ('40.5', '0'), 'CutoffRight': ('240.5', '0')},
            {'CutoffPolicy': ('1.5', '0'), 'CutoffLeft': ('100', '100'), 'CutoffRight': ('200', '200')},
        )
        for fields in cases:
            with self.subTest(fields=fields), tempfile.TemporaryDirectory() as folder:
                catalog=Catalog(Path(folder))
                brushes=[]
                for column in (0,1):
                    options=common+''.join(
                        f'<param name="Texture/Pattern/{key}">{values[column]}</param>'
                        for key,values in fields.items()
                    )
                    brushes.append(preset(kpp(engine='tangentnormal',resources=options),
                        'normal.kpp',catalog,{'pattern.png':png.getvalue()})['descriptor'])
                self.assertNotEqual(brushes[0]['id'],brushes[1]['id'])
                self.assertEqual(brushes[0]['texture'],brushes[1]['texture'])
                self.assertEqual(brushes[0]['texture']['offset']['x'],0)
                self.assertEqual(brushes[0]['texture']['offset']['y'],0)

    def test_tangent_wash_scalar_texture_keeps_dab_alpha_and_erase_variant(self):
        import io
        from PIL import Image
        from tangent_wash136 import tangent_wash136_scope
        image=Image.new('L',(2,2))
        image.putdata([0,80,160,255])
        png=io.BytesIO()
        image.save(png,format='PNG')
        options=('<param name="PaintOpAction">2</param>'
                 '<param name="Texture/Pattern/Enabled">true</param>'
                 '<param name="Texture/Pattern/PatternFileName">pattern.png</param>'
                 '<param name="Texture/Pattern/TexturingMode">3</param>'
                 '<param name="Texture/Pattern/AutoInvertOnErase">true</param>'
                 '<param name="EraserMode">true</param>')
        for timed in (False,True):
            with self.subTest(timed=timed),tempfile.TemporaryDirectory() as folder:
                timer='<param name="PaintOpSettings/isAirbrushing">true</param>' if timed else ''
                brush=kpp(engine='tangentnormal',resources=options+timer)
                catalog=Catalog(Path(folder))
                d=preset(brush,'normal.kpp',catalog,{'pattern.png':png.getvalue()},_default_input_policy=DEFAULT_NATIVE_INPUT_POLICY)['descriptor']
                self.assertEqual(d['version'],195 if timed else 273)
                self.assertTrue(tangent_wash136_scope(d))
                self.assertTrue(d['behavior']['erase'])
                self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken')
                self.assertEqual(d['texture']['application']['mode'],'subtract')
                self.assertNotEqual(d['texture']['id'],d['texture']['eraseId'])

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
