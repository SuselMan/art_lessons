"""Missing native random options must survive as independent response inputs."""
from pathlib import Path
import copy
import io
import tempfile
import unittest
import convert
from PIL import Image,PngImagePlugin
from krita_import import convert_krita, preset
from test_krita import kpp

class RandomOptionTests(unittest.TestCase):
    def test_pixel_color_source_is_reported_only_when_used(self):
        kinds={'gradient':('gradient','gradient290'),'total_random':('totalRandom','totalRandom290'),'pattern':('pattern','pattern290'),'lockedpattern':('lockedPattern','lockedPattern290')}
        for source,(kind,feature) in kinds.items():
            with self.subTest(source=source):
                result=self.brush({'ColorSource/Type':source});d=result['descriptor']
                self.assertEqual(d['version'],290)
                self.assertEqual(d['behavior']['colorSource'],{'version':1,'kind':kind})
                self.assertFalse(any(n['feature']=='colorSource' for n in result['compatibility']))
                self.assertTrue(any(n['feature']==feature and n['status']=='approximate' for n in result['compatibility']))
                outside=self.brush({'ColorSource/Type':source,'CompositeOp':'multiply'})
                self.assertNotIn('colorSource',outside['descriptor']['behavior'])
                notes=[n for n in outside['compatibility'] if n['feature']=='colorSource']
                self.assertEqual(len(notes),1);self.assertEqual(notes[0]['status'],'unsupported');self.assertIn(source,notes[0]['detail'])
                self.assertTrue(any('colorSource:' in w for w in outside['warnings']))
        for params in ({},{'ColorSource/Type':'plain'},{'ColorSource/Type':'unknown'}):
            self.assertFalse(any(n['feature']=='colorSource' for n in self.brush(params)['compatibility']))

    def test_gradient_color_source_keeps_constant_and_dynamic_mix_position(self):
        mixed=self.brush({'ColorSource/Type':'gradient','PressureMix':'true','MixUseCurve':'true','MixValue':'0.5','MixSensor':'<params id="pressure"/>'})
        source=mixed['descriptor']['behavior']['colorSource']
        self.assertEqual((source['kind'],source['mix']['value']),('gradient',0.5))
        self.assertFalse(any(n['feature']=='activeDynamics' and 'PressureMix' in n['detail'] for n in mixed['compatibility']))
        speed=self.brush({'ColorSource/Type':'gradient','PressureMix':'true','MixUseCurve':'true','MixSensor':'<params id="speed"/>'})
        self.assertEqual(speed['descriptor']['behavior']['colorSource']['mix']['dynamic']['control'],'speed')
        constant=self.brush({'ColorSource/Type':'gradient','PressureMix':'true','MixUseCurve':'false','MixValue':'0.25'})
        self.assertEqual(constant['descriptor']['behavior']['colorSource']['mix'],{'value':0.25})

    def test_uniform_random_color_source_is_retained_in_closed_root_pixel290(self):
        result=self.brush({'ColorSource/Type':'uniform_random'});d=result['descriptor']
        self.assertEqual(d['version'],290)
        self.assertEqual(d['behavior']['colorSource'],{'version':1,'kind':'uniformRandom'})
        self.assertFalse(any(n['feature']=='colorSource' for n in result['compatibility']))
        self.assertTrue(any(n['feature']=='uniformRandom290' and n['status']=='approximate' for n in result['compatibility']))
        outside=self.brush({'ColorSource/Type':'uniform_random','CompositeOp':'multiply'})
        self.assertNotEqual(outside['descriptor']['version'],290)
        self.assertNotIn('colorSource',outside['descriptor']['behavior'])
        self.assertTrue(any(n['feature']=='colorSource' and n['status']=='unsupported' for n in outside['compatibility']))
        self.assertTrue(any(w.startswith('colorSource:') for w in outside['warnings']))

    def test_image_stamp_ignores_selected_color_source(self):
        image=Image.new('RGBA',(2,2),(40,80,160,255));raw=io.BytesIO();image.save(raw,format='PNG')
        definition='<Brush type="png_brush" filename="tip.png" brushApplication="1"/>'
        data=kpp(definition,resources='<param name="ColorSource/Type">gradient</param>')
        with tempfile.TemporaryDirectory() as tmp:
            result=preset(data,'stamp.kpp',convert.Catalog(Path(tmp)),{'tip.png':raw.getvalue()})
            self.assertFalse(any(n['feature']=='colorSource' for n in result['compatibility']))

    def test_gradient_tip_color_source_depends_on_source_class_and_canvas_gradient(self):
        image=Image.new('RGBA',(2,2),(40,80,160,255));raw=io.BytesIO();image.save(raw,format='PNG')
        definition='<Brush type="png_brush" filename="tip.png" brushApplication="3"/>'
        for source in ('gradient','uniform_random','total_random','pattern','lockedpattern'):
            with self.subTest(source=source),tempfile.TemporaryDirectory() as tmp:
                data=kpp(definition,resources='<param name="ColorSource/Type">'+source+'</param>')
                result=preset(data,'gradient.kpp',convert.Catalog(Path(tmp)),{'tip.png':raw.getvalue()})
                behavior=result['descriptor']['behavior']
                if source in ('gradient','uniform_random'):
                    note=next(n for n in result['compatibility'] if n['feature']=='colorSource')
                    self.assertIn('red fallback',note['detail'])
                    self.assertNotIn('colorSource',behavior)
                else:
                    self.assertEqual(result['descriptor']['version'],290)
                    self.assertEqual(behavior['colorSource']['kind'],{
                        'total_random':'totalRandom','pattern':'pattern','lockedpattern':'lockedPattern',
                    }[source])
                    self.assertIn('gradient',result['descriptor']['tip']['color'])
                    self.assertTrue(any(n['feature']=='gradientPixelColorSource' for n in result['compatibility']))

    def test_static_lightness_map_retains_uniform_and_pixel_color_sources(self):
        image=Image.new('RGBA',(2,2),(40,80,160,255));raw=io.BytesIO();image.save(raw,format='PNG')
        definition='<Brush type="png_brush" filename="tip.png" brushApplication="2"/>'
        for source, kind in (('uniform_random','uniformRandom'),('pattern','pattern')):
            with self.subTest(source=source),tempfile.TemporaryDirectory() as tmp:
                data=kpp(definition,resources='<param name="ColorSource/Type">'+source+'</param>')
                result=preset(data,'lightness.kpp',convert.Catalog(Path(tmp)),{'tip.png':raw.getvalue()})
                descriptor=result['descriptor']
                self.assertEqual(descriptor['version'],290)
                self.assertEqual(descriptor['tip']['material']['kind'],'lightness')
                self.assertEqual(descriptor['behavior']['colorSource']['kind'],kind)

    def brush(self,params):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'Generic.kpp'
            text=''.join('<param name="'+k+'"><![CDATA['+v+']]></param>' for k,v in params.items())
            definition='<Brush type="auto_brush"><MaskGenerator type="circle" ratio=".7"/></Brush>'
            meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset','<Preset name="Unrelated" paintopid="paintbrush"><param name="brush_definition"><![CDATA['+definition+']]></param>'+text+'</Preset>')
            Image.new('RGB',(2,2)).save(p,format='PNG',pnginfo=meta)
            catalog=convert.Catalog(Path(tmp)/'out');convert_krita(p,catalog)
            self.assertEqual(catalog.skipped,[]);return catalog.brushes[0]

    def test_darken_combines_pressure_and_fuzzy(self):
        result=self.brush({'PressureDarken':'true','DarkenValue':'1','DarkenUseCurve':'true','DarkenSensor':'<params id="sensorslist"><ChildSensor id="fuzzy"/><ChildSensor id="pressure"/></params>'})
        descriptor=result['descriptor'];control=descriptor['behavior']['dynamics']['brightness']
        self.assertEqual(control['combine']['policy'],'native-darken-v1')
        self.assertEqual(control['combine']['scaling'][0]['control'],'pressure')
        self.assertEqual(control['combine']['additive'][0]['control'],'random')
        self.assertFalse(any(n['status']=='unsupported' for n in result['compatibility']))
        convert.validate_portable_profile(descriptor)
        forged=copy.deepcopy(descriptor);dynamics=forged['behavior']['dynamics'];dynamics['size']=dynamics.pop('brightness')
        with self.assertRaisesRegex(ValueError,'Native darken'):convert.validate_portable_profile(forged)

    def test_darken_keeps_krita_sensor_composition(self):
        def darken(sensor,value='.5'):
            result=self.brush({'PressureDarken':'true','DarkenValue':value,'DarkenUseCurve':'true','DarkenSensor':sensor})
            self.assertFalse(any(n['status']=='unsupported' for n in result['compatibility']))
            convert.validate_portable_profile(result['descriptor']);return result['descriptor']['behavior']['dynamics']['brightness']
        c=darken('<params id="sensorslist"><ChildSensor id="pressure"/><ChildSensor id="fade" length="100"/></params>')['combine']
        self.assertEqual((c['policy'],c['constant'],[x['control'] for x in c['scaling']]),('native-darken-v1',.5,['pressure','dabProgress']))
        c=darken('<params id="sensorslist"><ChildSensor id="drawingangle" angleOffset="30"/></params>',value='1')['combine']
        self.assertEqual((c['policy'],c['absolute']['angleOffset']),('native-darken-v1',30))
        c=darken('<params id="fuzzy"/>')['combine'];self.assertEqual([x['control'] for x in c['additive']],['random'])
        self.assertEqual(darken('<params id="pressure"/>')['strength'],-.5)

    def test_pressure_and_fuzzy_responses_are_not_collapsed_into_pressure(self):
        sensor='<params id="sensorslist"><ChildSensor id="fuzzy"><curve>0,.2;1,1;</curve></ChildSensor><ChildSensor id="pressure"><curve>0,.2;1,1;</curve></ChildSensor></params>'
        b=self.brush({'PressureSize':'true','SizeUseCurve':'true','SizeSensor':sensor,'SizeUseSameCurve':'false'})['descriptor']
        self.assertAlmostEqual(b['sizeByPressure']['samples'][0],.2)
        c=b['behavior']['modulations']['size'];self.assertEqual(len(c),1)
        self.assertEqual(b['behavior']['spacing']['mode'],'diameter')
        self.assertEqual(c[0]['control'],'random');self.assertAlmostEqual(c[0]['curve']['samples'][0],.2)

    def test_nonproduct_mode_does_not_discard_single_pressure_plus_additive_fuzzy(self):
        sensor='<params id="sensorslist"><ChildSensor id="fuzzy"/><ChildSensor id="pressure"><curve>0,0;1,1;</curve></ChildSensor></params>'
        for mode in ['0','1','2','3','4']:
            b=self.brush({'PressureSize':'true','SizeUseCurve':'true','SizeSensor':sensor,'SizeUseSameCurve':'false','SizecurveMode':mode})['descriptor']
            self.assertEqual(b['sizeByPressure'],[[0,0],[1,1]])
            self.assertEqual(b['behavior']['modulations']['size'][0]['control'],'random')

    def test_ratio_preserves_local_y_and_independent_random_curve(self):
        b=self.brush({'PressureRatio':'true','RatioValue':'.6','RatioSensor':'<params id="fuzzy"><curve>0,0;1,1;</curve></params>'})['descriptor']
        controls=b['behavior']['modulations']['roundness']
        self.assertEqual(controls[0]['control'],'random');self.assertEqual(controls[1]['curve'],[[0,.6],[1,.6]])

    def test_hsv_strength_keeps_native_neutral_domain(self):
        for option,target in [('h','hue'),('s','saturation'),('v','value')]:
            params={'Pressure'+option:'true',option+'Value':'1',option+'Sensor':'<params id="fuzzy"><curve>0,.48;1,.61;</curve></params>'}
            b=self.brush(params);c=b['descriptor']['behavior']['colorAdjustment'][target]
            self.assertEqual(c['control'],'random');self.assertAlmostEqual(c['curve']['samples'][0],.48)
            params[option+'Value']='.7';b=self.brush(params)
            if option=='h':
                adjusted=b['descriptor']['behavior']['colorAdjustment'][target]['curve']['samples']
                self.assertAlmostEqual(adjusted[0],.5+.7*(.48-.5))
                self.assertAlmostEqual(adjusted[-1],.5+.7*(.61-.5))
            else:
                adjusted=b['descriptor']['behavior']['colorAdjustment'][target]['curve']['samples']
                self.assertAlmostEqual(adjusted[0],.15+.49*.48)
                self.assertAlmostEqual(adjusted[-1],.15+.49*.61)

    def test_hue_fuzzy_strength_scales_offset_from_neutral(self):
        result=self.brush({'Pressureh':'true','hValue':'.22','hUseCurve':'true','hUseSameCurve':'false','hSensor':'<params id="fuzzy"><curve>0,.497816;1,.591495;</curve></params>'})
        control=result['descriptor']['behavior']['colorAdjustment']['hue']
        self.assertEqual(control['control'],'random')
        self.assertAlmostEqual(control['curve']['samples'][0],.5+.22*(.497816-.5))
        self.assertAlmostEqual(control['curve']['samples'][-1],.5+.22*(.591495-.5))
        self.assertFalse(any(n['status']=='unsupported' and 'Pressureh' in n['detail'] for n in result['compatibility']))
        convert.validate_portable_profile(result['descriptor'])

    def test_pixel_hue_pressure_strength_scales_about_neutral(self):
        result=self.brush({'Pressureh':'true','hValue':'.5','hUseCurve':'true','hUseSameCurve':'false','hSensor':'<params id="pressure"><curve>0,0;1,1;</curve></params>'})
        control=result['descriptor']['behavior']['colorAdjustment']['hue']
        self.assertEqual(control['control'],'pressure')
        curve=control['curve'];self.assertEqual(curve,[[0,.25],[1,.75]])
        self.assertFalse(any(n['status']=='unsupported' and 'Pressureh' in n['detail'] for n in result['compatibility']))
        convert.validate_portable_profile(result['descriptor'])

    def test_pixel_hue_speed_and_distance_keep_nonunit_strength(self):
        for sensor in ('speed','distance'):
            with self.subTest(sensor=sensor):
                result=self.brush({'Pressureh':'true','hValue':'.5','hUseCurve':'true','hUseSameCurve':'false','hSensor':'<params id="'+sensor+'"><curve>0,0;1,1;</curve></params>'})
                control=result['descriptor']['behavior']['colorAdjustment']['hue']
                self.assertEqual(control['control'],sensor)
                self.assertEqual(control['curve'],[[0,.25],[1,.75]])
                self.assertFalse(any(n['status']=='unsupported' and 'Pressureh' in n['detail'] for n in result['compatibility']))
                convert.validate_portable_profile(result['descriptor'])

    def test_pixel_hsv_keeps_krita_sensor_composition(self):
        listed=lambda *ids:'<params id="sensorslist">'+''.join('<ChildSensor id="'+i+'"/>' for i in ids)+'</params>'
        result=self.brush({'Pressures':'true','sValue':'.6','sUseCurve':'true','sSensor':listed('pressure','fade','fuzzy')})
        group=result['descriptor']['behavior']['colorAdjustment']['saturation']['combine']
        self.assertEqual((group['policy'],group['constant']),('native-hsv-strength-v1',.6))
        self.assertEqual([c['control'] for c in group['scaling']],['pressure','dabProgress'])
        self.assertEqual([c['control'] for c in group['additive']],['random'])
        convert.validate_portable_profile(result['descriptor'])
        hue=self.brush({'Pressureh':'true','hValue':'.5','hUseCurve':'true','hSensor':'<params id="drawingangle" angleOffset="30"/>'})
        group=hue['descriptor']['behavior']['colorAdjustment']['hue']['combine']
        self.assertEqual((group['policy'],group['constant'],group['absolute']['angleOffset']),('native-hue-v1',.5,30))
        convert.validate_portable_profile(hue['descriptor'])
        for option,sensor in (('v','ascension'),('h','perspective')):
            target={'h':'hue','v':'value'}[option]
            result=self.brush({'Pressure'+option:'true',option+'Value':'.5',option+'UseCurve':'true',option+'Sensor':'<params id="'+sensor+'"/>'})
            self.assertIn(target,result['descriptor']['behavior']['colorAdjustment'])
            convert.validate_portable_profile(result['descriptor'])
        pressure_in=self.brush({'Pressurev':'true','vValue':'.5','vUseCurve':'true','vSensor':'<params id="pressurein"/>'})
        self.assertEqual(pressure_in['descriptor']['version'],231)
        self.assertEqual(pressure_in['descriptor']['behavior']['colorAdjustment']['value']['combine']['scaling'][0]['control'],'pressureIn')
        convert.validate_portable_profile(pressure_in['descriptor'])
        pen=self.brush({'Pressureh':'true','hValue':'.5','hUseCurve':'true','hSensor':listed('pressure','rotation')})
        group=pen['descriptor']['behavior']['colorAdjustment']['hue']['combine']
        self.assertEqual(pen['descriptor']['version'],188)
        self.assertEqual(([c['control'] for c in group['scaling']],[c['control'] for c in group['additive']]),(['pressure'],['barrelRotation']))
        convert.validate_portable_profile(pen['descriptor'])

    def test_saturation_speed_preserves_strength_and_input(self):
        result=self.brush({'Pressures':'true','sValue':'.42','sSensor':'<params id="speed"/>','sUseCurve':'true'})
        control=result['descriptor']['behavior']['colorAdjustment']['saturation']
        self.assertEqual(control['control'],'speed')
        self.assertAlmostEqual(control['curve'][0][1],.29)
        self.assertAlmostEqual(control['curve'][-1][1],.29+.42*.42)
        self.assertFalse(any(n['feature']=='activeDynamics' and 'Pressures' in n['detail'] for n in result['compatibility']))

    def test_combined_value_strength_keeps_neutral_offset_and_restricted_role(self):
        sensor='<params id="sensorslist"><ChildSensor id="fuzzy"/><ChildSensor id="distance" length="1200" periodic="1"/></params>'
        result=self.brush({'Pressurev':'true','vValue':'.2','vSensor':sensor,'vUseCurve':'true','vUseSameCurve':'false'})
        control=result['descriptor']['behavior']['colorAdjustment']['value']
        self.assertEqual(control['combine']['policy'],'native-hsv-strength-v1');self.assertEqual(control['combine']['constant'],.2)
        self.assertFalse(any(n['status']=='unsupported' for n in result['compatibility']))
        convert.validate_portable_profile(result['descriptor'])
        forged=copy.deepcopy(result['descriptor']);adjustment=forged['behavior']['colorAdjustment'];adjustment['hue']=adjustment.pop('value')
        with self.assertRaisesRegex(ValueError,'Native HSV strength'):convert.validate_portable_profile(forged)

    def test_pixel_size_perspective_retains_native_no_assistant_default(self):
        sensor='<params id="sensorslist"><ChildSensor id="fuzzy"/><ChildSensor id="perspective"><curve>0,.2;1,.8;</curve></ChildSensor></params>'
        result=self.brush({'PressureSize':'true','SizeUseCurve':'true','SizeUseSameCurve':'false','SizeSensor':sensor})
        controls=result['descriptor']['behavior']['modulations']['size']
        self.assertEqual([c['control'] for c in controls],['random','perspective'])
        self.assertAlmostEqual(controls[1]['curve']['samples'][-1],.8)
        self.assertFalse(any(n['status']=='unsupported' for n in result['compatibility']))
    def test_hue_stroke_random_and_saturation_sensor_combination(self):
        params={'Pressureh':'true','hValue':'1','hSensor':'<params id="fuzzystroke"/>',
                'Pressures':'true','sValue':'1','sSensor':'<params id="sensorslist"><ChildSensor id="fuzzy"/><ChildSensor id="fuzzystroke"/></params>'}
        brush=self.brush(params)
        color=brush['descriptor']['behavior']['colorAdjustment']
        self.assertEqual(color['hue']['randomSource']['key'],'hFuzzyStroke')
        self.assertEqual([v['control'] for v in color['saturation']['combine']['additive']],['random','strokeRandom'])
        convert.validate_portable_dynamics([color['hue'],color['saturation']])
        self.assertFalse(any(n['status']=='unsupported' for n in brush['compatibility']))
        params['hSensor']='<params id="sensorslist"><ChildSensor id="pressure"/><ChildSensor id="fuzzy"/></params>'
        result=self.brush(params)
        hue=result['descriptor']['behavior']['colorAdjustment']['hue']
        self.assertEqual(hue['combine']['policy'],'native-hue-v1')
        self.assertFalse(any(n['status']=='unsupported' and 'Pressureh' in n['detail'] for n in result['compatibility']))
        convert.validate_portable_dynamics([hue])
        convert.validate_portable_profile(result['descriptor'])
        params['hSensor']='<params id="sensorslist"><ChildSensor id="fuzzystroke"/><ChildSensor id="distance" length="400" periodic="1"/></params>'
        distance=self.brush(params)['descriptor']['behavior']['colorAdjustment']['hue']
        self.assertEqual(distance['combine']['scaling'][0]['control'],'distance')
        forged=copy.deepcopy(result['descriptor']);adjustment=forged['behavior']['colorAdjustment']
        adjustment['saturation']=adjustment.pop('hue')
        with self.assertRaisesRegex(ValueError,'Native hue policy'):convert.validate_portable_profile(forged)
    def test_canonical_airbrush_key_overrides_legacy_alias(self):
        for params,expected in [({'PaintOpSettings/isAirbrushing':'true'},True),({'AirbrushOption/isAirbrushing':'true'},False),({'PaintOpSettings/isAirbrushing':'false','AirbrushOption/isAirbrushing':'true'},False)]:
            b=self.brush(params)
            self.assertEqual('timing' in b['descriptor']['behavior'],expected)



    def test_source_spacing_keeps_plain_pressure_geometry_without_fuzzy(self):
        d=self.brush({'PressureSize':'true','SizeUseCurve':'true','SizeSensor':'<params id="pressure"><curve>0,0;1,1;</curve></params>'})['descriptor']
        self.assertEqual(d['behavior']['spacing'],{'mode':'diameter','coefficient':.1})
        self.assertEqual(d['sizeByPressure'],[[0,0],[1,1]])

    def test_native_accumulation_includes_varying_pigment_wash(self):
        for params in [{},{'PaintOpAction':'1'}]:
            self.assertEqual(self.brush(params)['descriptor']['behavior']['rendering']['accumulation'],'directOver')
        self.assertEqual(self.brush({'PaintOpAction':'2'})['descriptor']['behavior']['rendering']['accumulation'],'alphaDarken')
        varied=self.brush({'PaintOpAction':'2','Pressureh':'true','hUseCurve':'true','hValue':'1','hSensor':'<params id="fuzzy"/>'})
        self.assertEqual(varied['descriptor']['behavior']['rendering']['accumulation'],'alphaDarken')
        self.assertFalse(any(x['feature']=='washAccumulation' for x in varied['compatibility']))

class DabProgressTests(unittest.TestCase):
    def test_fade_is_dab_progress_with_own_curve_and_pressure_product(self):
        from krita_import import sensor_controls
        notes=[]
        params={'OpacityUseSameCurve':'false','OpacitySensor':'<params id="sensorslist"><ChildSensor id="fade" length="169" periodic="0"><curve>0,0;.5,.25;1,1;</curve></ChildSensor><ChildSensor id="pressure"/></params>'}
        c=sensor_controls(params,'Opacity',notes)
        self.assertEqual([x['control'] for x in c],['dabProgress','pressure'])
        self.assertEqual((c[0]['period'],c[0]['periodic']),(169,False))
        self.assertAlmostEqual(c[0]['curve']['samples'][0],0)
        self.assertLess(c[0]['curve']['samples'][128],.3)
        for raw in ['0','-1','1.5','nan','2147483648']:
            notes=[];self.assertEqual(sensor_controls({'FlowSensor':f'<params id="fade" length="{raw}"/>'},'Flow',notes),[])
            self.assertTrue(any(x['status']=='unsupported' for x in notes))
        for length in (1000001, 2147483647):
            control=sensor_controls({'FlowSensor':f'<params id="fade" length="{length}"/>'},'Flow',[])[0]
            self.assertEqual(control['period'],length)
        c=sensor_controls({'FlowSensor':'<params id="fade" periodic="1"/>'},'Flow',[])[0]
        self.assertEqual((c['period'],c['periodic']),(1000,True))

    def test_portable_progress_and_random_controls_keep_recursive_contract(self):
        from convert import validate_portable_dynamics
        for c in [{'control':'dabProgress','period':169,'periodic':False}, {'control':'strokeRandom','randomStream':4294967295}, {'control':'random'}]:
            validate_portable_dynamics([dict(c,minimum=0,jitter=0)])
        for c in [{'control':'dabProgress','period':0,'periodic':False},{'control':'strokeRandom','randomStream':-1},{'control':'pressure','period':1,'periodic':False},{'control':'random','randomStream':0},{'control':'dabProgress','period':True,'periodic':False}]:
            with self.assertRaises(ValueError): validate_portable_dynamics([dict(c,minimum=0,jitter=0)])

class PixelDarken230Tests(RandomOptionTests):
    def test_public_pressure_darken_strength(self):
        for strength in ('0.5','1'):
            record=self.brush({'PressureDarken':'true','DarkenValue':strength,'DarkenUseCurve':'true','DarkenSensor':'<params id="pressure"/>'})
            d=record['descriptor'];self.assertEqual(d['version'],230)
            self.assertEqual(d['behavior']['dynamics']['brightness']['strength'],-float(strength))
            self.assertFalse(any(n['status']=='unsupported' for n in record['compatibility']))
            self.assertTrue(any(w.startswith('darken230:') for w in record['warnings']))

    def test_public_static_darken_ignores_sensor(self):
        record=self.brush({'PressureDarken':'true','DarkenValue':'0.5','DarkenUseCurve':'false','DarkenSensor':'<params id="pressure"/>'})
        d=record['descriptor'];self.assertEqual(d['version'],230)
        c=d['behavior']['dynamics']['brightness'];self.assertEqual((c['control'],c['strength']),('off',-.5))
        self.assertFalse(any(n['status']=='unsupported' for n in record['compatibility']))

class PixelPerspective872Tests(RandomOptionTests):
    def test_public_flow_and_size_like_accept_perspective_curve(self):
        for option in ('Flow','Ratio','Spacing','Softness','Sharpness'):
            with self.subTest(option=option):
                record=self.brush({'Pressure'+option:'true',option+'UseCurve':'true',option+'Sensor':'<params id="perspective"><curve>0,0;1,0.4;</curve></params>'})
                self.assertFalse(any(n['status']=='unsupported' and option in n['feature'] and 'perspective' in n['detail'] for n in record['compatibility']))

    def test_public_rotation_and_mirror_retain_perspective_curve(self):
        sensor='<params id="perspective"><curve>0,0;1,0.8;</curve></params>'
        for option in ('Rotation','Mirror'):
            with self.subTest(option=option):
                record=self.brush({'Pressure'+option:'true',option+'UseCurve':'true',option+'Sensor':sensor,'HorizontalMirrorEnabled':'true'})
                self.assertFalse(any(n['status']=='unsupported' for n in record['compatibility']))
                behavior=record['descriptor']['behavior']
                controls=behavior['rotation']['composition']['scaling'] if option=='Rotation' else behavior['mirror']['dynamics']
                self.assertEqual(controls[0]['control'],'perspective')

class PixelPressureIn231Tests(RandomOptionTests):
    def test_public_pressurein_for_size_opacity_and_flow(self):
        for option in ('Size','Opacity','Flow'):
            with self.subTest(option=option):
                record=self.brush({'Pressure'+option:'true',option+'UseCurve':'true',option+'Sensor':'<params id="pressurein"><curve>0,0;1,1;</curve></params>'})
                d=record['descriptor'];self.assertEqual(d['version'],231)
                self.assertEqual(d['behavior']['modulations'][option.lower()][0]['control'],'pressureIn')
                self.assertFalse(any(n['status']=='unsupported' for n in record['compatibility']))

    def test_public_pressurein_combines_with_current_pressure(self):
        for mode, name in enumerate(('product', 'sum', 'max', 'min', 'difference')):
            with self.subTest(mode=name):
                record = self.brush({
                    'PressureSize': 'true', 'SizeUseCurve': 'true', 'SizeValue': '0.5',
                    'SizeSensor': '<params id="sensorslist"><ChildSensor id="pressurein"/><ChildSensor id="pressure"/></params>',
                    'SizecurveMode': str(mode),
                })
                descriptor = record['descriptor']
                self.assertEqual(descriptor['version'], 231)
                group = descriptor['behavior']['modulations']['size'][0]['combine']
                self.assertEqual((group['mode'], group['constant']), (name, 0.5))
                self.assertEqual({leaf['control'] for leaf in group['scaling']}, {'pressureIn', 'pressure'})
                self.assertFalse(any(note['status'] == 'unsupported' for note in record['compatibility']))

class PixelDarkenBitmap230Tests(unittest.TestCase):
    def test_public_bitmap_alpha_mask_keeps_pressure_darken(self):
        img=Image.new('L',(4,4),128);buf=io.BytesIO();img.save(buf,format='PNG')
        definition='<Brush type="png_brush" filename="mask.png" brushApplication="0"/>'
        data=kpp(definition,resources='<param name="PressureDarken">true</param><param name="DarkenValue">0.5</param><param name="DarkenUseCurve">true</param><param name="DarkenSensor"><![CDATA[<params id="pressure"/>]]></param>')
        with tempfile.TemporaryDirectory() as tmp:
            record=preset(data,'bitmap.kpp',convert.Catalog(Path(tmp)),{'mask.png':buf.getvalue()});d=record['descriptor']
            self.assertEqual(d['version'],230);self.assertEqual(d['tip']['kind'],'bitmap');self.assertIn('mask',d['tip'])
            self.assertEqual(d['behavior']['dynamics']['brightness']['strength'],-.5)

class PixelPressureInBitmap231Tests(unittest.TestCase):
    def test_public_bitmap_pressurein_is_retained(self):
        img=Image.new('L',(4,4),128);buf=io.BytesIO();img.save(buf,format='PNG')
        definition='<Brush type="png_brush" filename="mask.png" brushApplication="0"/>'
        data=kpp(definition,resources='<param name="PressureOpacity">true</param><param name="OpacityUseCurve">true</param><param name="OpacitySensor"><![CDATA[<params id="pressurein"/>]]></param>')
        with tempfile.TemporaryDirectory() as tmp:
            record=preset(data,'bitmap.kpp',convert.Catalog(Path(tmp)),{'mask.png':buf.getvalue()});d=record['descriptor']
            self.assertEqual(d['version'],231);self.assertEqual(d['tip']['kind'],'bitmap');self.assertIn('mask',d['tip'])
            self.assertEqual(d['behavior']['modulations']['opacity'][0]['control'],'pressureIn')

class PixelDarkenSpeed230Tests(RandomOptionTests):
    def test_public_speed_darken_retains_strength(self):
        record=self.brush({'PressureDarken':'true','DarkenValue':'0.5','DarkenUseCurve':'true','DarkenSensor':'<params id="speed"/>'})
        d=record['descriptor'];self.assertEqual(d['version'],230)
        c=d['behavior']['dynamics']['brightness'];self.assertEqual((c['control'],c['strength']),('speed',-.5))
        self.assertFalse(any(n['status']=='unsupported' for n in record['compatibility']))

class PixelDarkenDistance230Tests(RandomOptionTests):
    def test_public_distance_darken_retains_period(self):
        record=self.brush({'PressureDarken':'true','DarkenValue':'0.5','DarkenUseCurve':'true','DarkenSensor':'<params id="distance" length="30" periodic="0"/>'})
        d=record['descriptor'];self.assertEqual(d['version'],230)
        c=d['behavior']['dynamics']['brightness'];self.assertEqual((c['control'],c['strength'],c['period']),('distance',-.5,30))
        self.assertFalse(any(n['status']=='unsupported' for n in record['compatibility']))
