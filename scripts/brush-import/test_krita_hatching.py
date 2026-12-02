from pathlib import Path
import tempfile,unittest,io,json,copy
from PIL import Image,PngImagePlugin
from test_krita import kpp
from brush_contract import Catalog
from krita_import import preset
class HatchingTests(unittest.TestCase):
    def test_qt_numeric_string_noncanonical_fails_closed(self):
        import base64
        for key in ('angle','separation','thickness','origin_x','origin_y'):
            for text in ('1_0','bogus','0x10','١٢','１２','1٢','𝟙𝟚'):
                for typed in (False,True):
                    attrs=' type="bytearray"' if typed else ''
                    value=base64.b64encode(text.encode()).decode() if typed else text
                    with self.subTest(key=key,text=text,typed=typed):
                        extra=f'<param name="Hatching/{key}"{attrs}>{value}</param>'
                        d=self.convert(extra)['descriptor']['hatching']
                        actual=d['origin'][0 if key=='origin_x' else 1] if key.startswith('origin_') else d[key]
                        self.assertEqual(actual,0)
            for typed in (False,True):
                attrs=' type="bytearray"' if typed else ''
                value=base64.b64encode(b'1e309').decode() if typed else '1e309'
                with self.subTest(key=key,typed=typed), self.assertRaisesRegex(ValueError,'Hatching nonfinite numeric'):
                    self.convert(f'<param name="Hatching/{key}"{attrs}>{value}</param>')
        for value,expected in ((' 1.5 ',1.5),('1e2',100),('',0)):
            with self.subTest(value=value):
                result=self.convert(f'<param name="Hatching/angle">{value}</param>')
                self.assertEqual(result['descriptor']['hatching']['angle'],expected)
    def test_noise_uses_versioned_hatching_scope(self):
        definition='<Brush type="auto_brush" density=".44" randomness="1"><MaskGenerator id="default" type="circle" ratio="1" hfade=".5" vfade=".5" diameter="25" spikes="2" antialiasEdges="0"/></Brush>'
        data=kpp(engine='hatchingbrush',definition=definition)
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);catalog=Catalog(root/'source');result=preset(data,'noise.kpp',catalog,{})
            descriptor=result['descriptor'];self.assertEqual(descriptor['version'],204)
            self.assertEqual(descriptor['tip']['autoNoise'],{'version':1,'density':.44,'randomness':1})
            from convert import validate_portable_profile,portable_bundle
            validate_portable_profile(descriptor);catalog.brushes.append(result)
            bad=copy.deepcopy(descriptor);bad['version']=47
            with self.assertRaisesRegex(ValueError,'revision204'):validate_portable_profile(bad)
            path=root/'portable.json';path.write_text(json.dumps({'library':catalog.write(),'assets':{}}))
            out=Catalog(root/'roundtrip');portable_bundle(path,out);self.assertEqual(out.brushes,[result])
    def convert(self,extra='',*,implicit_hatching_separation=False):
        data=kpp(engine='hatchingbrush',resources=extra,implicit_hatching_separation=implicit_hatching_separation)
        with tempfile.TemporaryDirectory()as d:return preset(data,'test.kpp',Catalog(Path(d)),{})
    def test_painting_mode(self):
        for action in ('', '<param name="PaintOpAction">1</param>'):
            with self.subTest(action=action):
                result=self.convert(action)
                self.assertEqual(result['descriptor']['behavior']['rendering']['accumulation'],'directOver')
        self.assertEqual(self.convert('<param name="PaintOpAction">2</param>')['descriptor']['behavior']['rendering']['accumulation'],'alphaDarken')
        for value in ('\u0661x','9'*129):
            with self.subTest(value=value):
                self.assertEqual(self.convert('<param name="PaintOpAction">'+value+'</param>')['descriptor']['behavior']['rendering']['accumulation'],'alphaDarken')
    def test_text_icc_metadata_does_not_abort_bundle(self):
        source=Image.open(io.BytesIO(kpp(engine='hatchingbrush')))
        metadata=PngImagePlugin.PngInfo()
        metadata.add_text('version','5.0')
        metadata.add_text('preset',source.info['preset'])
        metadata.add_text('icc_profile','legacy text, not an ICC profile')
        output=io.BytesIO();source.save(output,format='PNG',pnginfo=metadata)
        with tempfile.TemporaryDirectory() as d:
            result=preset(output.getvalue(),'test.kpp',Catalog(Path(d)),{})
        self.assertIn('hatching',result['descriptor'])
    def test_world_configuration(self):
        a=self.convert('<param name="Hatching/bool_nocrosshatching">false</param><param name="Hatching/bool_moirepattern">true</param><param name="Hatching/origin_x">12</param>');self.assertEqual(a['descriptor']['version'],47);self.assertEqual(a['descriptor']['hatching']['style'],'moire');self.assertEqual(a['descriptor']['hatching']['origin'],[12,0])
    def test_missing_origin_axes_default_independently_to_zero(self):
        for extra,expected in [('',[0,0]),('<param name="Hatching/origin_x">12</param>',[12,0]),('<param name="Hatching/origin_y">-7</param>',[0,-7]),('<param name="Hatching/origin_x">12</param><param name="Hatching/origin_y">-7</param>',[12,-7])]:
            with self.subTest(extra=extra):self.assertEqual(self.convert(extra)['descriptor']['hatching']['origin'],expected)
    def test_invalid_intervals_leave_checked_separation_unchanged(self):
        for value in (None,'0','1','-1','8'):
            with self.subTest(value=value):
                interval='' if value is None else '<param name="Hatching/separationintervals">'+value+'</param>'
                row=self.convert('<param name="Hatching/separation">6</param><param name="PressureSeparation">true</param>'+interval)
                self.assertIn('separation',row['descriptor']['hatching']['dynamics'])
                self.assertEqual(row['descriptor']['hatching']['intervals'],1)
                self.assertTrue(any(n['feature']=='hatchingSeparationFallback' for n in row['compatibility']))
        missing=self.convert('<param name="PressureSeparation">true</param>',implicit_hatching_separation=True)
        self.assertEqual(missing['descriptor']['hatching']['separation'],0)
        fuzzy=self.convert('<param name="Hatching/separation">6</param><param name="PressureSeparation">true</param><param name="SeparationSensor"><![CDATA[<params id="fuzzy"/>]]></param>')['descriptor']['hatching']
        self.assertEqual(fuzzy['intervals'],1)
        self.assertEqual(fuzzy['dynamics']['separation'][0]['control'],'random')
        explicit=self.convert('<param name="PressureSeparation">true</param><param name="Hatching/separationintervals">2</param>')['descriptor']['hatching']
        self.assertEqual(explicit['intervals'],2);self.assertIn('separation',explicit['dynamics'])
        for value in ('','garbage','2.0','2e0'):
            with self.subTest(value=value):
                row=self.convert('<param name="PressureSeparation">true</param><param name="Hatching/separationintervals">'+value+'</param>')
                self.assertEqual(row['descriptor']['hatching']['intervals'],1)
        for value in (' 2 ','+2','02'):
            with self.subTest(value=value):
                d=self.convert('<param name="PressureSeparation">true</param><param name="Hatching/separationintervals">'+value+'</param>')['descriptor']['hatching']
                self.assertEqual(d['intervals'],2)
        disabled=self.convert('<param name="PressureSeparation">false</param>')['descriptor']['hatching']
        self.assertEqual(disabled['intervals'],2);self.assertNotIn('separation',disabled.get('dynamics',{}))
        blank=self.convert('<param name="PressureSeparation">false</param><param name="Hatching/separationintervals"></param>')['descriptor']['hatching']
        self.assertEqual(blank['intervals'],2);self.assertNotIn('separation',blank.get('dynamics',{}))

    def test_noncanonical_separation_flags_follow_qvariant(self):
        # QVariant::toBool (af5908ed2): only '', '0' and 'false' are false.
        def hatching(flag):
            d=self.convert('<param name="Hatching/separation">6</param><param name="PressureSeparation">'+flag+'</param>')['descriptor'];d.pop('id');return d
        for flag,canonical in (('yes','true'),('2','true'),(' true ','true'),('no','true'),('',  'false'),('FALSE','false')):
            with self.subTest(flag=flag):
                self.assertEqual(hatching(flag),hatching(canonical))
        for flag in ('true','1'):
            with self.subTest(flag=flag):
                d=self.convert('<param name="Hatching/separation">6</param><param name="PressureSeparation">'+flag+'</param>')['descriptor']['hatching']
                self.assertIn('separation',d['dynamics'])
        for flag in ('false','0'):
            with self.subTest(flag=flag):
                d=self.convert('<param name="PressureSeparation">'+flag+'</param>')['descriptor']['hatching']
                self.assertNotIn('separation',d.get('dynamics',{}))
    def test_unchecked_separation_ignores_inactive_intervals(self):
        for value in ('0','1','8','-1','nonsense','NaN','2.5'):
            with self.subTest(value=value):
                d=self.convert('<param name="PressureSeparation">false</param><param name="Hatching/separationintervals">'+value+'</param>')['descriptor']['hatching']
                self.assertEqual(d['intervals'],2);self.assertNotIn('separation',d.get('dynamics',{}))
        d=self.convert('<param name="PressureSeparation">false</param><param name="Hatching/separationintervals">5</param>')['descriptor']['hatching']
        self.assertEqual(d['intervals'],5)

    def test_checked_cross_control_keeps_presence(self):
        a=self.convert('<param name="PressureCrosshatching">true</param><param name="CrosshatchingUseCurve">false</param>');self.assertIn('cross',a['descriptor']['hatching']['dynamics']);self.assertFalse(any(n['status']=='unsupported' and 'PressureCrosshatching' in n['detail'] for n in a['compatibility']))
    def test_opaque_background_and_invalid_geometry_rejected(self):
        d=self.convert('<param name="Hatching/bool_opaquebackground">true</param>')['descriptor']
        self.assertTrue(d['hatching']['opaqueBackground']);self.assertEqual(d['version'],67)
        with self.assertRaisesRegex(ValueError,'separation'):self.convert('<param name="Hatching/separation">-1</param>')
