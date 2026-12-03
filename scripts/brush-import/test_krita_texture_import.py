"""Authored native-grid textures, independently known expected asset bytes."""
import base64,io,json
from pathlib import Path
import tempfile
import unittest
from PIL import Image
import convert
from krita_import import convert_krita
from test_krita import kpp


class TextureImportTests(unittest.TestCase):
    def imported(self, tmp, extra=None, size=(3,2),engine='paintbrush',rejected=False,without_texture=False):
        image=Image.new('L',size);image.putdata(([0,64,128,192,255,32]*((image.width*image.height+5)//6))[:image.width*image.height])
        data=io.BytesIO();image.save(data,format='PNG')
        params={'Texture/Pattern/Enabled':'true','Texture/Pattern/PatternFileName':'authored.png','Texture/Strength/UseCurve':'false',**(extra or {})}
        text=''.join('<param name="'+key+'"><![CDATA['+value+']]></param>' for key,value in params.items())
        path=Path(tmp)/'Texture.kpp';path.write_bytes(kpp(resources=text,engine=engine))
        c=convert.Catalog(Path(tmp)/'out');convert_krita(path,c,{'authored.png':data.getvalue()})
        if rejected:
            self.assertEqual(c.brushes,[])
            self.assertEqual(c.skipped,[{'name':'Texture','reasons':['Modern texture103 requires root static MASK previousCanvas normal Color Smudge']}])
            return None
        self.assertEqual(c.skipped,[])
        brush, = c.brushes
        if without_texture:
            self.assertNotIn('texture', brush['descriptor'])
            return brush
        texture=brush['descriptor']['texture']
        asset=c.assets[texture['id']];raw=(c.output/asset['file']).read_bytes()
        return brush,texture,asset,raw

    def test_native_rectangle_top_left_padding_does_not_square_warp(self):
        with tempfile.TemporaryDirectory() as tmp:
            b,t,a,raw=self.imported(tmp)
            self.assertEqual(t['patternSize'],{'width':3,'height':2});self.assertEqual(t['periodPx'],3)
            self.assertEqual(t['application'],{'mode':'multiply','soft':False});self.assertEqual(a['size'],4)
            self.assertEqual(raw,bytes([0,64,128,0,192,255,32,0]+[0]*8))
            self.assertNotIn('grainDepth',b['descriptor']['behavior'].get('modulations',{}))

    def test_preprocess_and_fixed_random_offsets(self):
        with tempfile.TemporaryDirectory() as tmp:
            b,t,a,raw=self.imported(tmp,{'Texture/Pattern/Invert':'true','Texture/Pattern/TexturingMode':'1','Texture/Pattern/UseSoftTexturing':'true','Texture/Pattern/OffsetX':'-7','Texture/Pattern/OffsetY':'9','Texture/Pattern/isRandomOffsetX':'true'})
            self.assertEqual(raw[:4],bytes([255,191,127,0]))
            self.assertEqual(t['application'],{'mode':'subtract','soft':True})
            self.assertEqual(t['offset'],{'x':-7,'y':9,'randomX':True,'randomY':False})

    def test_rounded_scale_keeps_aspect_ratio_through_qt(self):
        with tempfile.TemporaryDirectory() as tmp:
            b,t,a,raw=self.imported(tmp,{'Texture/Pattern/Scale':'1.5'})
            self.assertEqual(t['patternSize'],{'width':4,'height':3});self.assertEqual(t['periodPx'],4)

    def test_noninteger_mode_uses_native_multiply_default(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, texture, _, _ = self.imported(tmp, {'Texture/Pattern/TexturingMode':'1.0'})
            self.assertEqual(texture['application']['mode'],'multiply')

    def test_strength_sensor_native_slash_keys(self):
        with tempfile.TemporaryDirectory() as tmp:
            b,t,a,raw=self.imported(tmp,{'PressureTexture/Strength/':'true','Texture/Strength/UseCurve':'true','Texture/Strength/Sensor':'<params id="pressure"><curve>0,0;0.5,0.2;1,1;</curve></params>'})
            controls=b['descriptor']['behavior']['modulations']['grainDepth']
            self.assertEqual(controls[0]['control'],'pressure');self.assertEqual(len(controls[0]['curve']['samples']),256)
            self.assertLess(controls[0]['curve']['samples'][128],.3)
            self.assertFalse(any(n['feature']=='activeDynamics' and 'PressureTexture/Strength/' in n['detail'] for n in b['compatibility']))

    def test_perspective_strength_retains_no_assistant_curve(self):
        for mode in ('0','1'):
            with self.subTest(mode=mode),tempfile.TemporaryDirectory() as tmp:
                b,t,_,_=self.imported(tmp,{'Texture/Pattern/TexturingMode':mode,'PressureTexture/Strength/':'true','Texture/Strength/Value':'.5','Texture/Strength/UseCurve':'true','Texture/Strength/Sensor':'<params id="perspective"><curve>0,0;1,.4;</curve></params>'})
                control=b['descriptor']['behavior']['modulations']['grainDepth'][0]
                self.assertEqual(control['control'],'perspective');self.assertAlmostEqual(control['curve']['samples'][-1],.4)
                self.assertAlmostEqual(t['strength'],.5)
                self.assertFalse(any(n['status']=='unsupported' and 'Texture/Strength/' in n['feature'] for n in b['compatibility']))
                convert.validate_portable_profile(b['descriptor'])

    def test_pressure_in_strength_keeps_gesture_maximum_control(self):
        # KisTextureOption strength is mode-independent; only the blend op changes.
        modes={'0':'multiply','1':'subtract','4':'darken','5':'overlay','6':'colorDodge','7':'colorBurn','8':'linearDodge','9':'linearBurn','10':'hardMixPhotoshop','11':'hardMixSofterPhotoshop'}
        for mode in modes:
            with self.subTest(mode=mode),tempfile.TemporaryDirectory() as tmp:
                b,t,_,_=self.imported(tmp,{'Texture/Pattern/TexturingMode':mode,'PressureTexture/Strength/':'true','Texture/Strength/Value':'.5','Texture/Strength/UseCurve':'true','Texture/Strength/Sensor':'<params id="pressurein"><curve>0,0;1,1;</curve></params>'})
                d=b['descriptor'];self.assertEqual(d['version'],231)
                self.assertEqual(d['behavior']['modulations']['grainDepth'][0]['control'],'pressureIn')
                self.assertEqual(t['application']['mode'],modes[mode])
                convert.validate_portable_profile(d)
                self.assertFalse(any(n['status']=='unsupported' and 'Texture/Strength/' in n['feature'] for n in b['compatibility']))

    def test_unchecked_strength_ignores_stale_curve_and_constant(self):
        # Rock/Spread-Pattern/Water-Pattern keep an identity pressure curve in
        # XML while their native Strength checkbox is off. Hard subtract must
        # remain max(0,a-t), not max(0,a-t-(1-pressure)). Missing checkbox is off.
        for checked in (None,'false','true'):
            with self.subTest(checked=checked),tempfile.TemporaryDirectory() as tmp:
                extra={'Texture/Pattern/TexturingMode':'1','Texture/Strength/Value':'0.2',
                       'Texture/Strength/UseCurve':'true','Texture/Strength/Sensor':'<params id="pressure"><curve>0,0;1,1;</curve></params>'}
                if checked is not None: extra['PressureTexture/Strength/']=checked
                b,t,a,raw=self.imported(tmp,extra)
                controls=b['descriptor']['behavior'].get('modulations',{}).get('grainDepth')
                self.assertEqual(t['strength'],.2 if checked=='true' else 1)
                self.assertEqual(bool(controls),checked=='true')

    def test_checked_constant_strength_does_not_require_curve(self):
        with tempfile.TemporaryDirectory() as tmp:
            b,t,a,raw=self.imported(tmp,{'PressureTexture/Strength/':'true','Texture/Strength/Value':'0.2','Texture/Strength/UseCurve':'false'})
            self.assertEqual(t['strength'],.2)
            self.assertNotIn('grainDepth',b['descriptor']['behavior'].get('modulations',{}))

    def test_unknown_application_leaves_dab_unchanged(self):
        with tempfile.TemporaryDirectory() as tmp:
            # Pinned Krita enum 12 is HEIGHT; 16 is the first unknown mode.
            brush = self.imported(tmp, {'Texture/Pattern/TexturingMode': '16'}, without_texture=True)
            self.assertTrue(any(note['feature'] == 'textureApplication' and note['status'] == 'supported'
                                for note in brush['compatibility']))

    def test_unhandled_texture_strength_remains_reported(self):
        with tempfile.TemporaryDirectory() as tmp:
            brush = self.imported(tmp, {'Texture/Pattern/TexturingMode': '16', 'PressureTexture/Strength/': 'true'},
                                  without_texture=True)
            self.assertTrue(any(note['feature'] == 'activeDynamics' and 'PressureTexture/Strength/' in note['detail']
                                for note in brush['compatibility']))

    def test_resolution_cap_keeps_world_period(self):
        with tempfile.TemporaryDirectory() as tmp:
            b,t,a,raw=self.imported(tmp,{'Texture/Pattern/Scale':'2'},size=(1500,2))
            self.assertEqual(t['periodPx'],3000);self.assertEqual(t['patternSize'],{'width':2048,'height':3})
            self.assertTrue(any(n['feature']=='textureResolution' and n['status']=='unsupported' for n in b['compatibility']))

    def test_extended_modes_are_versioned_for_pixel_and_legacy_smudge(self):
        for code,mode in [(4,'darken'),(5,'overlay'),(8,'linearDodge'),(9,'linearBurn')]:
            for soft in ['false','true']:
                with tempfile.TemporaryDirectory() as tmp:
                    b,t,_,_=self.imported(tmp,{'Texture/Pattern/TexturingMode':str(code),'Texture/Pattern/UseSoftTexturing':soft})
                    self.assertEqual(t['application'],{'mode':mode,'soft':soft=='true'})
                    self.assertGreaterEqual(b['descriptor']['version'],75)
                    self.assertFalse(any(n['feature']=='textureApplication'and n['status']=='unsupported'for n in b['compatibility']))
            with tempfile.TemporaryDirectory() as tmp:
                root=Path(tmp);b,t,asset,raw=self.imported(tmp,{'Texture/Pattern/TexturingMode':str(code)},engine='colorsmudge');d=b['descriptor']
                self.assertEqual(d['version'],191);self.assertEqual(t['application'],{'mode':mode,'soft':False});self.assertEqual(d['mixer']['source'],'previousCanvas');self.assertNotIn('algorithm',d['mixer'])
                lib={'schemaVersion':1,'brushes':[b],'assets':[asset],'skipped':[]};env={'library':lib,'assets':{asset['id']:base64.b64encode(raw).decode()}};path=root/'brush.json';path.write_text(json.dumps(env));out=convert.Catalog(root/'portable');convert.portable_bundle(path,out);self.assertEqual(out.brushes,[b]);self.assertEqual(list(out.assets.values()),[asset])

    def test_erase_invert_is_baked_before_neutral_remap(self):
        with tempfile.TemporaryDirectory() as tmp:
            b,t,a,normal=self.imported(tmp,{'Texture/Pattern/AutoInvertOnErase':'true','Texture/Pattern/NeutralPoint':'.2'})
            erase=(Path(tmp)/'out'/(t['eraseId'][6:]+'.bin')).read_bytes()
            self.assertEqual(normal[2],176);self.assertEqual(erase[2],175)
            self.assertNotEqual(erase[2],255-normal[2]);self.assertGreaterEqual(b['descriptor']['version'],77)
            self.assertEqual(t['patternSize'],{'width':3,'height':2});self.assertEqual(len(erase),len(normal))
            self.assertFalse(any(n['feature']=='textureEraseInvert'and n['status']=='unsupported'for n in b['compatibility']))


if __name__=='__main__':unittest.main()
