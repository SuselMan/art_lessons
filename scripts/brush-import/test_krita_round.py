"""Authored settings only; round-marker is never selected by preset name."""
import base64
import copy
import io
import json
from pathlib import Path
import tempfile
import unittest
import xml.etree.ElementTree as ET
from PIL import Image, PngImagePlugin
import convert
from krita_import import convert_krita


def authored(params=None, name='Independent marker'):
    values={'CompositeOp':'normal','diameter':'40','spacing':'.1','useAutoSpacing':'false',
            'autoSpacingCoeff':'1','FlowValue':'1','OpacityValue':'1',
            'PressureSize':'false','PressureSpacing':'false','SizeValue':'1',
            'SizeUseCurve':'true','SizeSensor':'<params id="pressure"/>',
            'SizeUseSameCurve':'true','SizecurveMode':'0','Spacing/Isotropic':'false',
            'SpacingValue':'1','SpacingUseCurve':'true','SpacingUseSameCurve':'true',
            'SpacingSensor':'<params id="pressure"/>','SpacingcurveMode':'0',
            'PaintOpSettings/updateSpacingBetweenDabs':'false','paintop':'roundmarker',
            'EraserMode':'false', **(params or {})}
    body=''.join('<param name="'+key+'"><![CDATA['+value+']]></param>' for key,value in values.items() if value is not None)
    xml='<Preset name="'+name+'" paintopid="roundmarker">'+body+'</Preset>'
    meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',xml)
    result=io.BytesIO();Image.new('L',(2,2)).save(result,format='PNG',pnginfo=meta)
    return result.getvalue()


class RoundMarkerTests(unittest.TestCase):
    def read(self, params=None, fail=False):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'Authored.kpp';path.write_bytes(authored(params))
            catalog=convert.Catalog(Path(tmp)/'out');convert_krita(path,catalog)
            if fail:
                self.assertEqual(catalog.brushes,[]);self.assertTrue(catalog.skipped)
                return catalog.skipped[0]['reasons'][0]
            self.assertEqual(catalog.skipped,[]);self.assertEqual(catalog.assets,{})
            return catalog.brushes[0]

    def test_inactive_curves_and_lod_metadata_do_not_reject_marker(self):
        brush=self.read({'SizecommonCurve':'0,0;1,1;','SpacingcommonCurve':'0,0;1,1;','lodUserAllowed':'true'})
        self.assertEqual(brush['descriptor']['tip']['profile']['kind'],'circleBand')
        fuzzy=self.read({'SizecommonCurve':'0,0;1,1;','PressureSize':'true','SizeSensor':'<params id="fuzzy"/>'})['descriptor']
        self.assertEqual(fuzzy['tip']['profile']['sizeDynamics'][0]['control'],'random')
    def test_pressure_size_is_retained_with_constant_and_sensor_curve(self):
        brush=self.read({'PressureSize':'true','SizeValue':'.5','SizeUseCurve':'true',
                         'SizeUseSameCurve':'false','SizeSensor':'<params id="pressure"><curve>0,.2;1,1;</curve></params>'})
        curve=brush['descriptor']['sizeByPressure']['samples']
        self.assertAlmostEqual(curve[0],.1);self.assertAlmostEqual(curve[-1],.5)
        convert.validate_portable_profile(brush['descriptor'])
        fixed=self.read({'PressureSize':'true','SizeValue':'.4','SizeUseCurve':'false'})
        self.assertEqual(fixed['descriptor']['sizeByPressure'],[[0,.4],[1,.4]])
        combined=self.read({'PressureSize':'true','SizecurveMode':'1','SizeSensor':'<params id="sensorslist"><ChildSensor id="pressure"/><ChildSensor id="time"/></params>'})['descriptor']
        expr=combined['tip']['profile']['sizeDynamics'][0]['combine']
        self.assertEqual(expr['mode'],'sum')
        self.assertEqual([leaf['control'] for leaf in expr['scaling']],['pressure','time'])
    def test_marker_author_captures_tilt_size_and_spacing(self):
        for timed in (False,True):
            params={'PressureSize':'true','SizeSensor':'<params id="xtilt"/>',
                    'PressureSpacing':'true','SpacingSensor':'<params id="declination"/>',
                    'FlowValue':'.2','PressureOpacity':'yes','OpacitySensor':'not xml'}
            if timed:params.update({'PaintOpSettings/isAirbrushing':'true','PaintOpSettings/rate':'20'})
            d=self.read(params)['descriptor']
            self.assertEqual(d['version'],195 if timed else 258)
            self.assertEqual(d['tip']['profile']['sizeDynamics'][0]['control'],'kritaXTiltDegrees')
            self.assertEqual(d['behavior']['spacing']['dynamics'][0]['control'],'kritaDeclination')
            if timed:
                from stationary195 import validate_portable195
                validate_portable195(d,{},convert.validate_portable_profile,convert.validate_portable_dynamics,raw_assets={})
            else:convert.validate_portable_profile(d)

    def test_marker_distance_and_fade_keep_their_own_periods(self):
        d=self.read({'PressureSize':'true','SizeSensor':'<params id="fade" length="5" periodic="1"/>',
                     'PressureSpacing':'true','SpacingSensor':'<params id="distance" length="30"/>'})['descriptor']
        self.assertEqual(d['version'],258)
        fade=d['tip']['profile']['sizeDynamics'][0]
        self.assertEqual((fade['control'],fade['period'],fade['periodic']),('dabProgress',5,True))
        distance=d['behavior']['spacing']['dynamics'][0]
        self.assertEqual((distance['control'],distance['period'],distance['periodic']),('distance',30,False))
        convert.validate_portable_profile(d)

    def test_neutral_saved_canvas_state_is_accepted(self):
        self.read({'runtimeCanvasMirroredX':'false','runtimeCanvasMirroredY':'false','runtimeCanvasRotation':'0'})
        self.assertEqual(self.read({'runtimeCanvasMirroredX':'true'})['descriptor']['tip']['profile']['kind'],'circleBand')
        for axis in ('runtimeCanvasMirroredX','runtimeCanvasMirroredY'):
            for value in ('yes','no',' true '):
                with self.subTest(axis=axis,value=value):
                    self.assertEqual(self.read({axis:value})['descriptor']['tip']['profile']['kind'],'circleBand')
            for value in ('no','false'):
                with self.subTest(axis=axis,typed=value),tempfile.TemporaryDirectory() as tmp:
                    source=Image.open(io.BytesIO(authored({axis:value})))
                    root=ET.fromstring(source.info['preset']);node=next(n for n in root.findall('param') if n.get('name')==axis)
                    node.set('type','bytearray');node.text=base64.b64encode(value.encode()).decode()
                    meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',ET.tostring(root,encoding='unicode'));out=io.BytesIO();source.save(out,format='PNG',pnginfo=meta)
                    path=Path(tmp)/'typed.kpp';path.write_bytes(out.getvalue());catalog=convert.Catalog(Path(tmp)/'out');convert_krita(path,catalog)
                    self.assertFalse(catalog.skipped)
        self.assertEqual(self.read({'runtimeCanvasRotation':'10'})['descriptor']['tip']['profile']['kind'],'circleBand')

    def test_active_spacing_refresh_fails_closed(self):
        for value in ('true','yes','no'):
            with self.subTest(value=value):
                self.assertIn('spacing refresh',self.read({'PaintOpSettings/updateSpacingBetweenDabs':value},fail=True))
        self.read({'PaintOpSettings/updateSpacingBetweenDabs':'false'})
        with tempfile.TemporaryDirectory() as tmp:
            source=Image.open(io.BytesIO(authored({'PaintOpSettings/updateSpacingBetweenDabs':'no'})))
            root=ET.fromstring(source.info['preset']);node=next(n for n in root.findall('param') if n.get('name')=='PaintOpSettings/updateSpacingBetweenDabs')
            node.set('type','bytearray');node.text=base64.b64encode(b'no').decode()
            meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',ET.tostring(root,encoding='unicode'));out=io.BytesIO();source.save(out,format='PNG',pnginfo=meta)
            path=Path(tmp)/'typed.kpp';path.write_bytes(out.getvalue());catalog=convert.Catalog(Path(tmp)/'out');convert_krita(path,catalog)
            self.assertTrue(catalog.skipped)
            self.assertIn('spacing refresh',catalog.skipped[0]['reasons'][0])

    def test_transient_saved_eraser_and_brush_settings_are_ignored(self):
        base=self.read()['descriptor']
        changed=self.read({'SavedBrushOpacity':'.3','SavedBrushSize':'99','SavedEraserOpacity':'.2','SavedEraserSize':'11'})['descriptor']
        base.pop('id');changed.pop('id');self.assertEqual(base,changed)

    def test_copied_flow_option_does_not_change_marker_descriptor(self):
        base=self.read()['descriptor']
        changed=self.read({'PressureFlow':'yes','FlowValue':'1','FlowUseCurve':'true',
                           'FlowSensor':'not valid XML'})['descriptor']
        base.pop('id');changed.pop('id');self.assertEqual(base,changed)

    def test_basic_fields_version_identity_and_no_thumbnail_mask(self):
        brush=self.read();d=brush['descriptor']
        self.assertEqual(d['version'],258)
        self.assertEqual(d['tip']['profile'],{'kind':'circleBand','antialias':True})
        self.assertEqual((d['tip']['kind'],d['tip']['aspect'],d['model']),('procedural',1,'stamp'))
        self.assertEqual(d['behavior']['rendering']['accumulation'],'maxAlpha')
        self.assertEqual(d['behavior']['spacing'],{'mode':'diameter','coefficient':.1,'isotropic':True})
        self.assertEqual(brush['sourceDefaults'],{'sizePx':40,'opacity':1,'flow':1})
        self.assertNotIn('mask',d['tip']);convert.validate_portable_profile(d)
        self.assertEqual(d['id'],self.read()['descriptor']['id'])
        self.assertNotEqual(d['id'],self.read({'OpacityValue':'.4'})['descriptor']['id'])
        old=copy.deepcopy(d);old['version']=28
        from brush_contract import finalize_identity
        finalize_identity(old,authored())
        self.assertNotEqual(d['id'],old['id'])
        self.assertTrue(any(note['feature']=='roundMarkerSmallSize' for note in brush['compatibility']))

    def test_native_defaults_and_global_opacity_are_not_baked_into_coverage_twice(self):
        brush=self.read({'diameter':None,'spacing':None,'OpacityValue':'.35'})
        d=brush['descriptor']
        self.assertEqual(brush['sourceDefaults'],{'sizePx':30,'opacity':.35,'flow':1})
        self.assertEqual(d['opacity'],.35)
        self.assertEqual(d['opacityByPressure'],[[0,1],[1,1]])
        self.assertEqual(d['flowByPressure'],[[0,1],[1,1]])
        self.assertEqual(d['behavior']['spacing']['coefficient'],.02)

    def test_auto_and_zero_spacing_and_unchecked_stale_size(self):
        self.assertEqual(self.read({'useAutoSpacing':'true','autoSpacingCoeff':'.8'})['descriptor']['behavior']['spacing']['mode'],'kritaAuto')
        zero=self.read({'useAutoSpacing':'true','autoSpacingCoeff':'0'})['descriptor']['behavior']['spacing']
        self.assertEqual((zero['mode'],zero['coefficient']),('diameter',0))
        tiny=self.read({'useAutoSpacing':'true','autoSpacingCoeff':'.0001'})['descriptor']['behavior']['spacing']
        self.assertEqual((tiny['mode'],tiny['coefficient']),('kritaAuto',.0001))
        stale=self.read({'SizeValue':'.2','SizeSensor':'not XML','SpacingValue':'.3'})['descriptor']
        self.assertEqual(stale['sizeByPressure'],[[0,1],[1,1]])
        self.assertEqual(stale['behavior']['spacing']['coefficient'],.1)

    def test_auto_spacing_uses_qt_boolean_conversion(self):
        for value,expected in [('yes',True),('no',True),(' false ',True),('FALSE',False),('0',False),('',False)]:
            with self.subTest(value=value):
                spacing=self.read({'useAutoSpacing':value,'autoSpacingCoeff':'.8'})['descriptor']['behavior']['spacing']
                self.assertEqual(spacing['mode'],'kritaAuto' if expected else 'diameter')
        for value,expected in [('no',True),('false',False)]:
            with self.subTest(typed=value),tempfile.TemporaryDirectory() as tmp:
                source=Image.open(io.BytesIO(authored({'useAutoSpacing':value,'autoSpacingCoeff':'.8'})))
                root=ET.fromstring(source.info['preset']);node=next(n for n in root.findall('param') if n.get('name')=='useAutoSpacing')
                node.set('type','bytearray');node.text=base64.b64encode(value.encode()).decode()
                meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',ET.tostring(root,encoding='unicode'));out=io.BytesIO();source.save(out,format='PNG',pnginfo=meta)
                path=Path(tmp)/'typed.kpp';path.write_bytes(out.getvalue());catalog=convert.Catalog(Path(tmp)/'out');convert_krita(path,catalog)
                self.assertEqual(catalog.skipped,[]);self.assertEqual(catalog.brushes[0]['descriptor']['behavior']['spacing']['mode'],'kritaAuto' if expected else 'diameter')

    def test_eraser_flag_uses_qt_boolean_for_strings_and_bytearrays(self):
        for value,expected in (('yes',True),('no',True),(' TRUE ',True),('2',True),('',False),('false',False),('0',False)):
            for typed in (False,True):
                with self.subTest(value=value,typed=typed),tempfile.TemporaryDirectory() as tmp:
                    source=Image.open(io.BytesIO(authored({'EraserMode':value})));root=ET.fromstring(source.info['preset'])
                    if typed:
                        node=next(n for n in root.findall('param') if n.get('name')=='EraserMode');node.set('type','bytearray');node.text=base64.b64encode(value.encode()).decode()
                    meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',ET.tostring(root,encoding='unicode'));out=io.BytesIO();source.save(out,format='PNG',pnginfo=meta)
                    path=Path(tmp)/'typed.kpp';path.write_bytes(out.getvalue());catalog=convert.Catalog(Path(tmp)/'out');convert_krita(path,catalog)
                    self.assertEqual(catalog.skipped,[]);self.assertEqual(catalog.brushes[0]['descriptor']['behavior'].get('erase',False),expected)

    def test_canonical_eraser_keeps_max_alpha_and_portable_scope(self):
        from convert import validate_portable_profile
        self.assertIn('compositing',self.read({'Krita/erase':'yes'},fail=True))
        for flag in ('true','1'):
            with self.subTest(flag=flag):
                row=self.read({'EraserMode':flag,'OpacityValue':'.4'});d=row['descriptor']
                self.assertTrue(d['behavior']['erase']);self.assertEqual(d['behavior']['rendering']['accumulation'],'maxAlpha')
                self.assertEqual(d['tip']['profile']['kind'],'circleBand');self.assertEqual(row['sourceDefaults']['opacity'],.4)
                self.assertTrue(any(n['feature']=='roundMarkerEraser' and n['status']=='approximate' for n in row['compatibility']))
                validate_portable_profile(d)

    def test_eraser_with_host_timer_is_refresh_only(self):
        from convert import validate_portable_profile,validate_portable_dynamics
        from stationary195 import validate_portable195
        for settings in ({'EraserMode':'true'}, {'EraserMode':'false','CompositeOp':'erase'}):
            with self.subTest(settings=settings):
                row=self.read({**settings,'PaintOpSettings/isAirbrushing':'true','PaintOpSettings/rate':'5'});d=row['descriptor']
                self.assertEqual(d['version'],195);self.assertTrue(d['behavior']['erase'])
                self.assertEqual(d['behavior']['timing']['hostRate'],5)
                self.assertEqual(d['behavior']['rendering']['accumulation'],'maxAlpha')
                validate_portable195(d,{},validate_portable_profile,validate_portable_dynamics,raw_assets={})

    def test_erase_composite_without_eraser_flag_retains_marker_coverage(self):
        baseline=self.read({'EraserMode':'true'})['descriptor']
        for flag in ('false','0',''):
            with self.subTest(flag=flag):
                row=self.read({'EraserMode':flag,'CompositeOp':'erase'});actual=dict(row['descriptor']);expected=dict(baseline)
                actual.pop('id');expected.pop('id');self.assertEqual(actual,expected)
                self.assertTrue(actual['behavior']['erase'])
        self.assertIn('compositing',self.read({'EraserMode':'false','CompositeOp':'destination-out'},fail=True))
        with tempfile.TemporaryDirectory() as tmp:
            source=Image.open(io.BytesIO(authored({'EraserMode':'false','CompositeOp':'erase'})));root=ET.fromstring(source.info['preset'])
            node=next(n for n in root.findall('param') if n.get('name')=='CompositeOp');node.set('type','bytearray');node.text=base64.b64encode(b'erase').decode()
            meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',ET.tostring(root,encoding='unicode'));out=io.BytesIO();source.save(out,format='PNG',pnginfo=meta)
            path=Path(tmp)/'typed.kpp';path.write_bytes(out.getvalue());catalog=convert.Catalog(Path(tmp)/'out');convert_krita(path,catalog)
            self.assertEqual(catalog.skipped,[]);self.assertTrue(catalog.brushes[0]['descriptor']['behavior']['erase'])

    def test_native_u8_composites_use_the_final_marker_coverage(self):
        for raw,mode in [('grain_merge','grainMerge'),('grain_extract','grainExtract'),('negation','negation'),('copy','copy')]:
            descriptor=self.read({'CompositeOp':raw})['descriptor']
            self.assertEqual(descriptor['markerComposite'],mode)
            self.assertEqual(descriptor['behavior']['rendering']['accumulation'],'maxAlpha')
            convert.validate_portable_profile(descriptor)
            from stationary195 import validate_portable195
            timed=self.read({'CompositeOp':raw,'PaintOpSettings/isAirbrushing':'true'})['descriptor']
            self.assertEqual((timed['version'],timed['markerComposite']),(195,mode))
            validate_portable195(timed,{},convert.validate_portable_profile,convert.validate_portable_dynamics,raw_assets={})

    def test_final_marker_composites_use_shared_rgb_registry(self):
        for raw,mode in [('interpolation 2x','interpolation2x'),('modulo_shift','modulo_shift'),
                         ('color_hsl','hslColor'),('allanon','allanon'),('behind','behind'),
                         ('greater','greater'),('dissolve','dissolve'),('soft_light','softLightPhotoshop')]:
            with self.subTest(raw=raw):
                d=self.read({'CompositeOp':raw})['descriptor']
                self.assertEqual((d['version'],d['markerComposite'],d['behavior']['rendering']['blendMode']),(258,mode,'normal'))
                convert.validate_portable_profile(d)
        for raw,mode in [('inverse_subtract','linearBurn'),('equivalence','difference'),('soft_light_svg','softLight')]:
            self.assertEqual(self.read({'CompositeOp':raw})['descriptor']['behavior']['rendering']['blendMode'],mode)

    def test_eraser_overrides_stored_composite(self):
        baseline=self.read({'EraserMode':'true'})['descriptor']
        for mode in ('multiply','copy','unknown-mode'):
            with self.subTest(mode=mode):
                row=self.read({'EraserMode':'true','CompositeOp':mode});actual=dict(row['descriptor']);expected=dict(baseline)
                actual.pop('id');expected.pop('id');self.assertEqual(actual,expected)
                self.assertTrue(actual['behavior']['erase'])
                if mode=='multiply':
                    rendering=self.read({'CompositeOp':mode})['descriptor']['behavior']['rendering']
                    self.assertEqual((rendering['blendMode'],rendering['accumulation']),('multiply','maxAlpha'))
                elif mode=='copy':
                    self.assertEqual(self.read({'CompositeOp':mode})['descriptor']['markerComposite'],'copy')
                else:
                    self.assertIn('compositing',self.read({'EraserMode':'false','CompositeOp':mode},fail=True))

    def test_size_checked_and_curve_flags_use_qt_boolean(self):
        for checked in ('yes','no'):
            for curve in ('yes','no'):
                with self.subTest(checked=checked,curve=curve):
                    d=self.read({'PressureSize':checked,'SizeUseCurve':curve,'SizeUseSameCurve':'no','SizeValue':'.5','SizeSensor':'<params id="pressure"><curve>0,0;1,1;</curve></params>'})['descriptor']
                    self.assertEqual(d['sizeByPressure'],[[0,0],[1,.5]])
        with tempfile.TemporaryDirectory() as tmp:
            source=Image.open(io.BytesIO(authored({'SizeValue':'.5','SizeSensor':'<params id="pressure"><curve>0,0;1,1;</curve></params>'})))
            root=ET.fromstring(source.info['preset'])
            for node in root.findall('param'):
                if node.get('name') in ('PressureSize','SizeUseCurve','SizeUseSameCurve'):
                    node.set('type','bytearray');node.text=base64.b64encode(b'no').decode()
            meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',ET.tostring(root,encoding='unicode'));out=io.BytesIO();source.save(out,format='PNG',pnginfo=meta)
            path=Path(tmp)/'typed.kpp';path.write_bytes(out.getvalue());catalog=convert.Catalog(Path(tmp)/'out');convert_krita(path,catalog)
            self.assertEqual(catalog.skipped,[]);curve=catalog.brushes[0]['descriptor']['sizeByPressure'];self.assertEqual(curve,[[0,0],[1,.5]])

    def test_spacing_pressure_and_constant_use_existing_spacing_profile(self):
        for auto in ('false','true'):
            with self.subTest(auto=auto):
                options={'PressureSpacing':'no','SpacingUseCurve':'yes','SpacingUseSameCurve':'no','SpacingValue':'.5','SpacingSensor':'<params id="pressure"><curve>0,0;1,1;</curve></params>','useAutoSpacing':auto,'autoSpacingCoeff':'.8'}
                row=self.read(options);profile=row['descriptor']['behavior']['spacing']
                self.assertEqual(profile['mode'],'kritaAuto' if auto=='true' else 'diameter')
                self.assertAlmostEqual(profile['coefficient'],.4 if auto=='true' else .05)
                self.assertEqual(profile['dynamics'][0]['control'],'pressure')
                self.assertTrue(any(n['feature']=='roundMarkerSpacing' for n in row['compatibility']))
                fixed=self.read({**options,'SpacingUseCurve':'false'})['descriptor']['behavior']['spacing']
                self.assertNotIn('dynamics',fixed);self.assertAlmostEqual(fixed['coefficient'],profile['coefficient'])
        for checked in ('true','no'):
            with self.subTest(typed_sensor=checked),tempfile.TemporaryDirectory() as tmp:
                source=Image.open(io.BytesIO(authored({'PressureSpacing':checked,'SpacingSensor':'<params id="pressure"/>'})))
                root=ET.fromstring(source.info['preset']);node=next(n for n in root.findall('param') if n.get('name')=='SpacingSensor');node.set('type','bytearray');node.text=base64.b64encode((node.text or '').encode()).decode()
                meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',ET.tostring(root,encoding='unicode'));out=io.BytesIO();source.save(out,format='PNG',pnginfo=meta)
                path=Path(tmp)/'typed.kpp';path.write_bytes(out.getvalue());catalog=convert.Catalog(Path(tmp)/'out');convert_krita(path,catalog)
                self.assertEqual(catalog.skipped,[]);self.assertEqual(catalog.brushes[0]['descriptor']['behavior']['spacing']['dynamics'][0]['control'],'pressure')

    def test_unused_opacity_sensor_does_not_change_marker_or_global_opacity(self):
        baseline=self.read({'OpacityValue':'.4'})
        for flag in ('true','yes','false'):
            with self.subTest(flag=flag):
                row=self.read({'OpacityValue':'.4','PressureOpacity':flag,'OpacityUseCurve':'true','OpacitySensor':'not xml'})
                before=dict(baseline['descriptor']);after=dict(row['descriptor']);before.pop('id');after.pop('id')
                self.assertEqual(after,before);self.assertEqual(row['sourceDefaults']['opacity'],.4)
                self.assertTrue(any(n['feature']=='nativeIgnored.roundMarkerOpacity' and n['status']=='approximate' for n in row['compatibility']))

    def test_unused_rotation_sensor_does_not_change_circle_or_spacing(self):
        baseline=self.read()
        for flag in ('true','yes','false'):
            with self.subTest(flag=flag):
                row=self.read({'PressureRotation':flag,'RotationUseCurve':'true','RotationSensor':'not xml','RotationValue':'.5'})
                before=dict(baseline['descriptor']);after=dict(row['descriptor']);before.pop('id');after.pop('id')
                self.assertEqual(after,before)
                self.assertTrue(any(n['feature']=='nativeIgnored.roundMarkerRotation' and n['status']=='approximate' for n in row['compatibility']))

    def test_unused_brush_mirror_does_not_change_marker(self):
        baseline=self.read()
        for flag in ('true','yes','false'):
            with self.subTest(flag=flag):
                row=self.read({'PressureMirror':flag,'HorizontalMirrorEnabled':'true','VerticalMirrorEnabled':'true','MirrorUseCurve':'true','MirrorSensor':'not xml'})
                before=dict(baseline['descriptor']);after=dict(row['descriptor']);before.pop('id');after.pop('id')
                self.assertEqual(after,before)
                self.assertTrue(any(n['feature']=='nativeIgnored.roundMarkerBrushMirror' and n['status']=='approximate' for n in row['compatibility']))
        self.assertEqual(self.read({'PressureMirror':'true','runtimeCanvasMirroredX':'true'})['descriptor']['tip']['profile']['kind'],'circleBand')

    def test_unused_scatter_does_not_move_round_marker(self):
        baseline=self.read()
        for flag in ('true','yes','false'):
            with self.subTest(flag=flag):
                row=self.read({'PressureScatter':flag,'Scattering/AxisX':'true','Scattering/AxisY':'true','ScatterUseCurve':'true','ScatterSensor':'not xml','ScatterValue':'3'})
                before=dict(baseline['descriptor']);after=dict(row['descriptor']);before.pop('id');after.pop('id')
                self.assertEqual(after,before)
                self.assertTrue(any(n['feature']=='nativeIgnored.roundMarkerScatter' and n['status']=='approximate' for n in row['compatibility']))
        self.assertEqual(self.read({'PressureScatter':'true','runtimeCanvasMirroredX':'true'})['descriptor']['tip']['profile']['kind'],'circleBand')

    def test_unused_scatter_with_refresh_only_timer(self):
        from convert import validate_portable_profile,validate_portable_dynamics
        from stationary195 import validate_portable195
        for erase in ('false','true'):
            with self.subTest(erase=erase):
                base={'EraserMode':erase,'PaintOpSettings/isAirbrushing':'true','PaintOpSettings/rate':'5'}
                reference=self.read(base);row=self.read({**base,'PressureScatter':'yes','ScatterUseCurve':'true','ScatterSensor':'not xml','ScatterValue':'3'})
                before=dict(reference['descriptor']);after=dict(row['descriptor']);before.pop('id');after.pop('id')
                self.assertEqual(after,before);self.assertEqual(after['version'],195)
                self.assertEqual(after['behavior'].get('erase',False),erase=='true')
                self.assertTrue(any(n['feature']=='nativeIgnored.roundMarkerScatter' for n in row['compatibility']))
                validate_portable195(row['descriptor'],{},validate_portable_profile,validate_portable_dynamics,raw_assets={})

    def test_unused_geometry_options_with_refresh_only_timer(self):
        from convert import validate_portable_profile,validate_portable_dynamics
        from stationary195 import validate_portable195
        base={'PaintOpSettings/isAirbrushing':'true','PaintOpSettings/rate':'5'}
        reference=self.read(base)
        for option in ('Rotation','Mirror','Ratio','Softness','Sharpness'):
            with self.subTest(option=option):
                row=self.read({**base,'Pressure'+option:'yes',option+'UseCurve':'true',option+'Sensor':'not xml',option+'Value':'.5'})
                before=dict(reference['descriptor']);after=dict(row['descriptor']);before.pop('id');after.pop('id')
                self.assertEqual(after,before);self.assertEqual(after['version'],195)
                validate_portable195(row['descriptor'],{},validate_portable_profile,validate_portable_dynamics,raw_assets={})
        self.assertEqual(self.read({**base,'PressureMirror':'true','runtimeCanvasMirroredX':'true'})['descriptor']['tip']['profile']['kind'],'circleBand')

    def test_unused_tip_options_preserve_circle_and_spacing(self):
        baseline=self.read()
        for option in ('Ratio','Softness','Sharpness'):
            for flag in ('true','yes','false'):
                with self.subTest(option=option,flag=flag):
                    row=self.read({'Pressure'+option:flag,option+'UseCurve':'true',option+'Sensor':'not xml',option+'Value':'.5'})
                    before=dict(baseline['descriptor']);after=dict(row['descriptor']);before.pop('id');after.pop('id')
                    self.assertEqual(after,before)
                    self.assertTrue(any(n['feature']=='nativeIgnored.roundMarkerTipOptions' and n['status']=='approximate' for n in row['compatibility']))
        self.assertEqual(self.read({'PressureRatio':'true','runtimeCanvasMirroredX':'true'})['descriptor']['tip']['profile']['kind'],'circleBand')

    def test_unused_texture_settings_do_not_change_circle_or_load_pattern(self):
        baseline=self.read()
        for flag in ('true','yes','false'):
            with self.subTest(flag=flag):
                row=self.read({'Texture/Pattern/Enabled':flag,'Texture/Pattern/PatternFileName':'missing-pattern.pat','PressureTexture/Strength/':'true','Texture/Strength/Sensor':'not xml'})
                before=dict(baseline['descriptor']);after=dict(row['descriptor']);before.pop('id');after.pop('id')
                self.assertEqual(after,before)
                self.assertTrue(any(n['feature']=='nativeIgnored.roundMarkerTexture' and n['status']=='approximate' for n in row['compatibility']))
        self.assertEqual(self.read({'Texture/Pattern/Enabled':'true','runtimeCanvasMirroredX':'true'})['descriptor']['tip']['profile']['kind'],'circleBand')
        for key in ('Texture/Pattern/FutureOption','Texture/Strength/FutureOption'):
            with self.subTest(key=key):self.assertIn(key,self.read({key:'true'},fail=True))

    def test_unused_hsv_options_do_not_change_marker(self):
        baseline=self.read()
        for option in ('h','s','v'):
            for flag in ('true','yes','false'):
                with self.subTest(option=option,flag=flag):
                    row=self.read({'Pressure'+option:flag,option+'UseCurve':'true',option+'Sensor':'not xml',option+'Value':'.5'})
                    before=dict(baseline['descriptor']);after=dict(row['descriptor']);before.pop('id');after.pop('id')
                    self.assertEqual(after,before)
                    self.assertTrue(any(n['feature']=='nativeIgnored.roundMarkerHSV' and n['status']=='approximate' for n in row['compatibility']))
        self.assertIn('hFuture',self.read({'hFuture':'true'},fail=True))
        self.assertEqual(self.read({'Pressureh':'true','runtimeCanvasMirroredX':'true'})['descriptor']['tip']['profile']['kind'],'circleBand')

    def test_unused_darken_option_does_not_change_marker(self):
        baseline=self.read()
        for flag in ('true','yes','false'):
            with self.subTest(flag=flag):
                row=self.read({'PressureDarken':flag,'DarkenUseCurve':'true','DarkenSensor':'not xml','DarkenValue':'.5'})
                before=dict(baseline['descriptor']);after=dict(row['descriptor']);before.pop('id');after.pop('id')
                self.assertEqual(after,before)
                self.assertTrue(any(n['feature']=='nativeIgnored.roundMarkerDarken' and n['status']=='approximate' for n in row['compatibility']))
        self.assertIn('DarkenFuture',self.read({'DarkenFuture':'true'},fail=True))
        self.assertEqual(self.read({'PressureDarken':'true','runtimeCanvasMirroredX':'true'})['descriptor']['tip']['profile']['kind'],'circleBand')

    def test_unused_texture_with_refresh_only_timer(self):
        from convert import validate_portable_profile,validate_portable_dynamics
        from stationary195 import validate_portable195
        for erase in ('false','true'):
            with self.subTest(erase=erase):
                base={'EraserMode':erase,'PaintOpSettings/isAirbrushing':'true','PaintOpSettings/rate':'5'}
                reference=self.read(base);row=self.read({**base,'Texture/Pattern/Enabled':'yes','Texture/Pattern/PatternFileName':'missing.pat','PressureTexture/Strength/':'yes','Texture/Strength/Sensor':'not xml'})
                before=dict(reference['descriptor']);after=dict(row['descriptor']);before.pop('id');after.pop('id')
                self.assertEqual(after,before);self.assertEqual(after['version'],195)
                self.assertTrue(any(n['feature']=='nativeIgnored.roundMarkerTexture' for n in row['compatibility']))
                validate_portable195(row['descriptor'],{},validate_portable_profile,validate_portable_dynamics,raw_assets={})
        self.assertIn('Texture/Pattern/Future',self.read({'PaintOpSettings/isAirbrushing':'true','Texture/Pattern/Future':'true'},fail=True))

    def test_unused_hsv_and_darken_with_refresh_only_timer(self):
        from convert import validate_portable_profile,validate_portable_dynamics
        from stationary195 import validate_portable195
        base={'PaintOpSettings/isAirbrushing':'true','PaintOpSettings/rate':'5'}
        reference=self.read(base)
        for option in ('h','s','v','Darken'):
            with self.subTest(option=option):
                row=self.read({**base,'Pressure'+option:'yes',option+'UseCurve':'true',option+'Sensor':'not xml',option+'Value':'.5'})
                before=dict(reference['descriptor']);after=dict(row['descriptor']);before.pop('id');after.pop('id')
                self.assertEqual(after,before);self.assertEqual(after['version'],195)
                feature='nativeIgnored.roundMarkerDarken' if option=='Darken' else 'nativeIgnored.roundMarkerHSV'
                self.assertTrue(any(n['feature']==feature for n in row['compatibility']))
                validate_portable195(row['descriptor'],{},validate_portable_profile,validate_portable_dynamics,raw_assets={})
        self.assertIn('hFuture',self.read({**base,'hFuture':'true'},fail=True))

    def test_marker_request_input_contracts(self):
        row=self.read({'PressureSize':'true','SizeSensor':'<params id="drawingangle" lockedAngleMode="-2" angleOffset="90"/>',
                       'PressureSpacing':'true','SpacingSensor':'<params id="speed"/>'})['descriptor']
        self.assertEqual(row['version'],258)
        self.assertEqual(row['behavior']['strokeInput'],{'version':1,'initialDirection':'cursorHistory'})
        self.assertEqual(row['behavior']['speedInput']['maximum'],30)
        absolute=row['tip']['profile']['sizeDynamics'][0]['combine']['absolute']
        self.assertTrue(absolute['locked'])
        self.assertEqual(absolute['angleOffset'],90)
        row=self.read({'PressureSize':'true','SizeSensor':'<params id="pressurein"/>',
                       'PressureSpacing':'true','SpacingSensor':'<params id="rotation"/>'})['descriptor']
        self.assertEqual(row['tip']['profile']['sizeDynamics'][0]['control'],'pressureIn')
        self.assertEqual(row['behavior']['spacing']['dynamics'][0]['combine']['additive'][0]['control'],'barrelRotation')

    def test_active_unsupported_settings_and_nonfinite_values_fail_explicitly(self):
        for params,key in [({'PressureSize':'true','SizeSensor':'<params id="unknown"/>'},'Size sensors'),({'PressureSpacing':'true','SpacingSensor':'<params id="unknown"/>'},'Spacing sensors'),
                           ({'MaskingBrush/Enabled':'true'},'MaskingBrush/Enabled'),
                           ({'CompositeOp':'not-a-composite'},'compositing'),
                           ({'diameter':'NaN'},'diameter'),({'spacing':'Infinity'},'spacing'),
                           ({'OpacityValue':'1.1'},'OpacityValue'),({'diameter':'0'},'diameter')]:
            with self.subTest(params=params):self.assertIn(key,self.read(params,True))

    def test_portable_profile_gate_and_atomic_rejection(self):
        brush=self.read();descriptor=brush['descriptor']
        mutations=[lambda d:d['tip']['profile'].update(antialias=False),lambda d:d['tip']['profile'].update(extra=1),
                   lambda d:d.update(model='mixer'),lambda d:d.update(flow=.5),lambda d:d.update(flow=True),
                   lambda d:d.update(paperInteraction=.1),lambda d:d['tip'].update(aspect=2),
                   lambda d:d.update(texture={'id':'cloud'}),lambda d:d['behavior'].update(dual={}),
                   lambda d:d['behavior'].update(taper={}),lambda d:d['behavior'].update(dynamics={'opacity':{}}),
                   lambda d:d['behavior'].update(modulations={'roundness':[]}),
                   lambda d:d['behavior'].update(rotation={'projection':True}),
                   lambda d:d['opacityByPressure'].__setitem__(1,[1,.5]),
                   lambda d:d['tip'].pop('profile'),lambda d:d['behavior']['rendering'].pop('accumulation')]
        for mutate in mutations:
            with self.subTest(mutate=mutate),tempfile.TemporaryDirectory() as tmp:
                bad=copy.deepcopy(brush);mutate(bad['descriptor'])
                with self.assertRaises(ValueError):convert.validate_portable_profile(bad['descriptor'])
                path=Path(tmp)/'test.grafetto-brushes.json'
                path.write_text(json.dumps({'library':{'schemaVersion':1,'brushes':[brush,bad],'assets':[],'skipped':[]},'assets':{}}))
                catalog=convert.Catalog(Path(tmp)/'out')
                with self.assertRaises(ValueError):convert.portable_bundle(path,catalog)
                self.assertEqual(catalog.brushes,[]);self.assertEqual(list(catalog.output.iterdir()),[])
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'test.grafetto-brushes.json'
            path.write_text(json.dumps({'library':{'schemaVersion':1,'brushes':[brush],'assets':[],'skipped':[]},'assets':{}}))
            catalog=convert.Catalog(Path(tmp)/'out');convert.portable_bundle(path,catalog)
            self.assertEqual(catalog.brushes,[brush])


if __name__=='__main__':unittest.main()
