from pathlib import Path
import tempfile,unittest,struct
from test_krita import kpp
from brush_contract import Catalog
from krita_import import preset
class BristleTests(unittest.TestCase):
    def test_procedural_source_preserves_density_and_is_deterministic(self):
        from bristle_procedural import standard_circle
        import xml.etree.ElementTree as ET
        def source(density, randomness='0', angle='0'):
            return ET.fromstring('<Brush type="auto_brush" density="'+density+'" randomness="'+randomness+'" angle="'+angle+'"><MaskGenerator id="default" type="circle" ratio="1" hfade=".6" vfade=".6" spikes="4" antialiasEdges="1"/></Brush>')
        full=standard_circle(source('1'),25)
        sparse=standard_circle(source('.36','.2'),25)
        self.assertEqual(sparse.tobytes(),standard_circle(source('.36','.2'),25).tobytes())
        self.assertLess(sum(value>0 for value in sparse.tobytes()),sum(value>0 for value in full.tobytes()))
        self.assertEqual(max(standard_circle(source('0'),25).tobytes()),0)
        rotated=standard_circle(source('1',angle='.7853981633974483'),25)
        self.assertGreater(rotated.width,full.width)
        self.assertGreater(sum(rotated.tobytes()),0)
        square=source('1');square.find('MaskGenerator').set('type','rect');square.find('MaskGenerator').set('spikes','2')
        rectangle=standard_circle(square,25);self.assertGreater(sum(rectangle.tobytes()),sum(full.tobytes()))
        square.find('MaskGenerator').set('ratio','.4')
        horizontal=standard_circle(square,25);square.set('angle','1.5707963267948966');vertical=standard_circle(square,25)
        self.assertGreater(horizontal.getpixel((20,12)),horizontal.getpixel((12,20)))
        self.assertGreater(vertical.getpixel((12,20)),vertical.getpixel((20,12)))

    def test_procedural_bristle_converts_to_fixed_hairs(self):
        definition='<Brush type="auto_brush" density=".36" randomness="0" angle="0"><MaskGenerator id="default" type="circle" ratio="1" hfade=".6" vfade=".6" diameter="25" spikes="4" antialiasEdges="1"/></Brush>'
        data=kpp(engine='hairybrush',definition=definition,resources='<param name="HairyBristle/density">14</param><param name="HairyBristle/antialias">true</param><param name="HairyBristle/useCompositing">false</param><param name="PaintOpAction">2</param>')
        with tempfile.TemporaryDirectory() as tmp:
            result=preset(data,'test.kpp',Catalog(Path(tmp)),{})
        self.assertEqual(result['descriptor']['version'],135)
        self.assertGreater(len(result['descriptor']['bristle']['hairs']),0)
        self.assertTrue(any(n['feature']=='bristleProceduralSource' for n in result['compatibility']))

    def test_rotated_source_preserves_hair_positions_and_jitter_scale(self):
        definition='<Brush type="auto_brush" density="1" randomness="0" angle=".7853981633974483"><MaskGenerator id="default" type="rect" ratio=".8" hfade=".7" vfade=".7" diameter="25" spikes="2" antialiasEdges="0"/></Brush>'
        data=kpp(engine='hairybrush',definition=definition,resources='<param name="HairyBristle/density">100</param><param name="HairyBristle/scale">5</param><param name="HairyBristle/random">2</param>')
        with tempfile.TemporaryDirectory() as tmp:
            result=preset(data,'rotated.kpp',Catalog(Path(tmp)),{})
        hair=result['descriptor']['bristle']
        self.assertGreater(hair['scale'],5)
        self.assertAlmostEqual(hair['scale']*hair['random'],10)
        self.assertNotIn('initialization',hair)
        self.assertTrue(all(-.5<=x<=.5 and -.5<=y<=.5 for x,y,_ in hair['hairs']))

    def test_rotated_soak_preserves_raw_source_pixel_coordinates(self):
        definition='<Brush type="auto_brush" density="1" randomness="0" angle="1.58825"><MaskGenerator id="default" type="circle" ratio=".43" hfade=".5" vfade=".5" diameter="57" spikes="2" antialiasEdges="0"/></Brush>'
        options='<param name="HairyBristle/density">32</param><param name="HairyBristle/scale">-10</param><param name="HairyInk/enabled">true</param><param name="HairyInk/soak">true</param><param name="HairyInk/inkAmount">4</param><param name="PressureRotation">true</param><param name="RotationSensor">&lt;params id="ascension"/&gt;</param>'
        data=kpp(engine='hairybrush',definition=definition,resources=options)
        with tempfile.TemporaryDirectory() as tmp:
            result=preset(data,'soak.kpp',Catalog(Path(tmp)),{})
        d=result['descriptor'];h=d['bristle'];self.assertEqual(d['version'],205)
        self.assertGreater(h['soak']['initialSide'],57)
        self.assertEqual(h['scale'],-10)
        self.assertAlmostEqual(h['maskExpansion'],h['soak']['initialSide']/57)
        self.assertTrue(all(abs(v*h['soak']['initialSide']-round(v*h['soak']['initialSide']))<1e-9 for x,y,_ in h['hairs'] for v in (x,y)))
        from bristle_soak139 import bristle_soak139_scope
        self.assertTrue(bristle_soak139_scope(d))
        from convert import validate_portable_profile
        import copy
        validate_portable_profile(d);old=copy.deepcopy(d);old['version']=139
        with self.assertRaises(ValueError):validate_portable_profile(old)

    def convert(self,extra='',aa=True,brush_version='2'):
        version='' if brush_version is None else ' BrushVersion="'+brush_version+'"'
        definition='<Brush type="gbr_brush" filename="hair.gbr" scale="1" ColorAsMask="1"'+version+'/>'
        data=kpp(engine='hairybrush',definition=definition,resources='<param name="HairyBristle/antialias">'+str(aa).lower()+'</param>'+extra)
        # GIMP grayscale brush, white represents coverage in the importer.
        name=b'hair\0';header=struct.pack('>7I',28+len(name),2,4,4,1,0x47494d50,25)
        with tempfile.TemporaryDirectory() as d:return preset(data,'test.kpp',Catalog(Path(d)),{'hair.gbr':header+name+bytes([255]*16)})
    def test_population_is_fixed_and_bounded(self):
        a=self.convert();b=self.convert();self.assertEqual(a['descriptor'],b['descriptor']);self.assertEqual(a['descriptor']['version'],143);self.assertEqual(len(a['descriptor']['bristle']['hairs']),16)
    def test_legacy_predefined_size_changes_bristle_initialization(self):
        # Both native loading stages double predefined scale for version 1 or a missing version.
        # The full-coverage 4x4 GBR therefore initializes an 16x16 grid.
        for version,side in (('2',4),('1',16),(None,16)):
            with self.subTest(version=version):
                result=self.convert(brush_version=version)
                self.assertEqual(result['sourceDefaults']['sizePx'],side)
                self.assertEqual(len(result['descriptor']['bristle']['hairs']),side*side)
                soak=self.convert('<param name="HairyInk/enabled">true</param><param name="HairyInk/soak">true</param><param name="HairyInk/inkAmount">4</param>',brush_version=version)
                self.assertEqual(soak['descriptor']['bristle']['soak']['initialSide'],side)
    def test_soak_is_explicit_new139_not_reinterpreted_old72(self):
        d=self.convert('<param name="HairyInk/enabled">true</param><param name="HairyInk/soak">true</param><param name="HairyInk/inkAmount">4</param>')['descriptor']
        self.assertEqual(d['version'],140);self.assertEqual(d['bristle']['soak'],{'sourcePolicy':'canonical-begin-v1','initialSide':4,'resizePolicy':'mask-population-v1'})
        old=self.convert('<param name="HairyInk/enabled">true</param><param name="HairyInk/inkAmount">4</param>')['descriptor']
        self.assertEqual(old['version'],72);self.assertNotIn('soak',old['bristle'])
    def test_signed_scale_reaches_ink_and_noink_profiles(self):
        from convert import validate_portable_profile
        for scale in (-10,-.78,0,10):
            for options in ('','<param name="HairyInk/enabled">true</param>','<param name="HairyInk/enabled">true</param><param name="HairyInk/soak">true</param>'):
                with self.subTest(scale=scale,options=options):
                    d=self.convert(options+f'<param name="HairyBristle/scale">{scale}</param>')['descriptor']
                    self.assertEqual(d['bristle']['scale'],scale)
                    validate_portable_profile(d)

    def test_density_is_checked(self):
        with self.assertRaisesRegex(ValueError,'density'):self.convert('<param name="HairyBristle/density">101</param>')
    def test_zero_density_is_an_empty_fixed_population(self):
        d=self.convert('<param name="HairyBristle/density">0</param>')['descriptor']
        self.assertEqual(d['bristle']['hairs'],[])
        self.assertNotIn('initialization',d['bristle'])
        from convert import validate_portable_profile
        validate_portable_profile(d)
        with self.assertRaisesRegex(ValueError,'Empty Bristle'):
            self.convert('<param name="HairyBristle/density">0</param><param name="HairyInk/enabled">true</param>')

    def test_low_density_retains_native_seventh_opaque_pixel(self):
        from convert import validate_portable_profile
        extra = '<param name="HairyBristle/density">0.01</param>'
        first = self.convert(extra)['descriptor']
        self.assertEqual(first['bristle']['hairs'], [[0, -.25, 1]])
        self.assertEqual(self.convert(extra)['descriptor'], first)
        validate_portable_profile(first)

    def test_signed_bristle_random_is_preserved_in_ink_and_noink(self):
        for ink in (False,True):
            extra='<param name="HairyBristle/random">-3</param>'
            if ink:extra+='<param name="HairyInk/enabled">true</param><param name="HairyInk/inkAmount">4</param>'
            with self.subTest(ink=ink):
                descriptor=self.convert(extra)['descriptor']
                self.assertEqual(descriptor['bristle']['random'],-3)
                import convert
                convert.validate_portable_profile(descriptor)
        with self.assertRaisesRegex(ValueError,'random'):
            self.convert('<param name="HairyBristle/random">-101</param>')

    def test_aliased_alpha_winner_is_admitted_separately_from_legacy(self):
        b=self.convert('<param name="HairyBristle/useCompositing">false</param>',aa=False)['descriptor']
        self.assertEqual(b['version'],143);self.assertFalse(b['bristle']['antialias']);self.assertFalse(b['bristle']['compositing'])

    def test_opacity_depletion_and_native_weight_units(self):
        d=self.convert('<param name="HairyInk/enabled">true</param><param name="HairyInk/inkAmount">4</param><param name="HairyInk/pressureWeights">25</param><param name="HairyInk/inkDepletionWeight">70</param>')['descriptor']
        self.assertEqual(d['version'],72);self.assertEqual(d['bristle']['version'],2)
        ink=d['bristle']['ink'];self.assertEqual(len(ink['depletion']),4)
        self.assertEqual(ink['pressureWeight'],.25);self.assertEqual(ink['inkDepletionWeight'],70)
        self.assertTrue(ink['useOpacity']);self.assertFalse(ink['useSaturation'])
    def test_disabled_out_of_range_weights_normalize_but_enabled_reject(self):
        base='<param name="HairyInk/enabled">true</param><param name="HairyInk/inkAmount">4</param>'
        for key,output in [('pressureWeights','pressureWeight'),('bristleLengthWeights','bristleLengthWeight'),('bristleInkAmountWeight','bristleInkAmountWeight'),('inkDepletionWeight','inkDepletionWeight')]:
            for value in ('-1','101'):
                param=f'<param name="HairyInk/{key}">{value}</param>'
                with self.subTest(key=key,value=value):
                    row=self.convert(base+'<param name="HairyInk/useWeights">false</param>'+param)
                    self.assertFalse(row['descriptor']['bristle']['ink']['useWeights'])
                    self.assertEqual(row['descriptor']['bristle']['ink'][output],50 if output=='inkDepletionWeight' else .5)
                    self.assertTrue(any(n['feature']=='nativeIgnored.bristleWeights' for n in row['compatibility']))
                    with self.assertRaisesRegex(ValueError,'Bristle ink setting outside bounded range'):
                        self.convert(base+'<param name="HairyInk/useWeights">true</param>'+param)

    def test_active_weights_use_native_integer_fields(self):
        base='<param name="HairyInk/enabled">true</param><param name="HairyInk/inkAmount">4</param><param name="HairyInk/useWeights">true</param>'
        for value,expected in [('0',0),('50',0),('99',0),('100',1)]:
            options=''.join(f'<param name="HairyInk/{key}">{value}</param>' for key in ('pressureWeights','bristleLengthWeights','bristleInkAmountWeight','inkDepletionWeight'))
            with self.subTest(value=value):
                ink=self.convert(base+options)['descriptor']['bristle']['ink']
                self.assertEqual([ink[k] for k in ('pressureWeight','bristleLengthWeight','bristleInkAmountWeight')],[expected]*3)
                self.assertEqual(ink['inkDepletionWeight'],int(value))
        with self.assertRaisesRegex(ValueError,'Noncanonical active Bristle integer weight'):
            self.convert(base+'<param name="HairyInk/pressureWeights">50.5</param>')

    def test_invalid_amount_remains_explicit(self):
        for key,value in [('inkAmount','1'),('inkAmount','65537')]:
            with self.assertRaises(ValueError):self.convert('<param name="HairyInk/enabled">true</param><param name="HairyInk/'+key+'">'+value+'</param>')

    def test_saturation_uses_trusted_compiler_and_revision93(self):
        from unittest.mock import patch
        lookup={'version':1,'encoding':'bristle-saturation-functional-v1-le','asset':'asset:'+'a'*64,'profileSha256':'b'*64,'byteLength':80}
        with patch('captured_bristle.install_bristle',return_value=(lookup,{}))as compile:
            result=self.convert('<param name="HairyInk/enabled">true</param><param name="HairyInk/useSaturation">true</param><param name="HairyInk/inkAmount">4</param>')
        d=result['descriptor'];self.assertEqual(d['version'],93);self.assertEqual(d['bristle']['saturationLookup'],lookup)
        self.assertTrue(d['bristle']['ink']['useSaturation']);compile.assert_called_once()
        self.assertEqual(compile.call_args.args[0],d['bristle']['ink'])
        self.assertTrue(any(n['feature']=='bristleSaturation' for n in result['compatibility']))
