"""Authored witnesses for disabled-by-default primary source input admission."""
import copy
import json
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile
import convert
from krita_import import convert_krita
from stroke_input import validate_policy
from test_krita_size_strength import authored
BUILDUP_MASK_872='#872 line 138: Krita never paints the masking brush in Build-up, so this historical Build-up dual scope is unreachable'

PARAMS={'PressureRotation':'true','RotationUseCurve':'true','RotationSensor':'<params id="drawingangle"/>'}
POLICY={'version':1,'initialDirection':'cursorHistory'}

class StrokeInputTests(unittest.TestCase):
    def brush(self, params=None, **flags):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'Arbitrary authored name.kpp';path.write_bytes(authored(PARAMS if params is None else params))
            catalog=convert.Catalog(Path(tmp)/'out');convert_krita(path,catalog,**flags)
            self.assertEqual(catalog.skipped,[]);return catalog.brushes[0]
    def test_legacy_drawingangle_curve_precedence(self):
        curved='0,0;0.5,0.1;1,1;'
        identity=self.brush({**PARAMS,'CustomRotation':'true','CurveRotation':'0,0;1,1;'})
        composition=identity['descriptor']['behavior']['rotation']['composition']
        self.assertEqual(composition['absolute']['curve'],[[0,0],[1,1]])
        self.assertEqual([c['control'] for c in composition['scaling']],['pressure'])
        absent=self.brush({**PARAMS,'CurveRotation':curved})
        disabled=self.brush({**PARAMS,'CustomRotation':'false','CurveRotation':curved})
        self.assertEqual(absent['descriptor']['behavior']['rotation']['follow'],1)
        self.assertEqual(disabled['descriptor']['behavior']['rotation']['follow'],1)
        for same in ('true','false'):
            active=self.brush({**PARAMS,'CustomRotation':'true','CurveRotation':curved,'RotationUseSameCurve':same})
            self.assertIn('absolute',active['descriptor']['behavior']['rotation']['composition'])
        override=self.brush({**PARAMS,'CustomRotation':'true','CurveRotation':curved,'RotationcommonCurve':'0,0;1,1;'})
        self.assertEqual(override['descriptor']['behavior']['rotation']['composition']['absolute']['curve'],[[0,0],[1,1]])
        empty=self.brush({**PARAMS,'CustomRotation':'true','CurveRotation':curved,'RotationcommonCurve':''})
        self.assertEqual(empty['descriptor']['behavior']['rotation']['composition']['absolute']['curve'],[[0,0],[1,1]])
        for key in ('CustomRotation','RotationUseSameCurve'):
            params={**PARAMS,'CurveRotation':curved}
            self.assertEqual(self.brush({**params,key:'yes'})['descriptor']['behavior'],
                             self.brush({**params,key:'true'})['descriptor']['behavior'])

    def test_single_rotation_empty_and_legacy_curve_matrix(self):
        curved='0,0;0.5,0.1;1,1;'
        scenarios=(
            ({'CustomRotation':'true','CurveRotation':curved},'curved'),
            ({'CustomRotation':'false','CurveRotation':curved},'identity'),
            ({'CustomRotation':'true','CurveRotation':curved,'RotationcommonCurve':''},'identity'),
            ({'CustomRotation':'true','CurveRotation':curved,'RotationcommonCurve':'0,0;1,1;'},'identity'),
            ({'CustomRotation':'true','CurveRotation':curved,'RotationSensor':'<params id="SENSOR"><curve/></params>'},'identity'),
            ({'CustomRotation':'true','CurveRotation':curved,'RotationUseSameCurve':'false','RotationSensor':'<params id="SENSOR"><curve/></params>'},'identity'),
        )
        for sensor in ('fuzzy','drawingangle'):
            for patch,expected in scenarios:
                with self.subTest(sensor=sensor,patch=patch):
                    params={**PARAMS,'RotationSensor':f'<params id="{sensor}"/>',**patch}
                    params['RotationSensor']=params['RotationSensor'].replace('SENSOR',sensor)
                    desc=self.brush(params)['descriptor'];behavior=desc['behavior']
                    legacy=patch.get('CustomRotation')=='true' and '<curve' not in params['RotationSensor']
                    if legacy:
                        composition=behavior['rotation']['composition']
                        self.assertEqual([c['control'] for c in composition['scaling']],['pressure'])
                        curve=composition['absolute']['curve'] if sensor=='drawingangle' else composition['additive'][0]['curve']
                    elif sensor=='drawingangle':
                        self.assertEqual(behavior['rotation']['follow'],1)
                        curve=[[0,0],[1,1]]
                    else:
                        additive=behavior['rotation']['composition']['additive']
                        self.assertEqual([control['control'] for control in additive],['random'])
                        curve=additive[0]['curve']
                    self.assertEqual(curve!=[[0,0],[1,1]],expected=='curved')

    def test_empty_common_curve_overrides_legacy_for_shared_controls(self):
        from krita_import import sensor_controls
        identity=[[0,0],[1,1]]
        for option,sensor in (('Rotation','ascension'),('Size','pressure'),('Opacity','pressure'),('Flow','pressure'),('Scatter','pressure')):
            base={option+'Sensor':f'<params id="{sensor}"/>','Custom'+option:'true','Curve'+option:'0,1;1,0;',option+'UseSameCurve':'true'}
            for common,same,expected_identity in ((None,'true',False),('','true',True),('0,0;1,1;','true',True),('','false',False)):
                with self.subTest(option=option,common=common,same=same):
                    params={**base,option+'UseSameCurve':same}
                    if common is not None:params[option+'commonCurve']=common
                    controls=sensor_controls(params,option,[],allow_time=True)
                    self.assertEqual(len(controls),2 if sensor=='ascension' else 1)
                    self.assertTrue(all((control['curve']==identity)==expected_identity for control in controls))
        rotation={**PARAMS,'RotationSensor':'<params id="ascension"/>','CustomRotation':'true','CurveRotation':'0,1;1,0;','RotationcommonCurve':''}
        composition=self.brush(rotation)['descriptor']['behavior']['rotation']['composition']
        self.assertEqual(composition['additive'][0]['curve'],identity)
        self.assertEqual(composition['scaling'][0]['curve'],identity)

    def test_shared_curve_flags_follow_qt_conversion(self):
        from krita_import import sensor_controls
        identity = [[0, 0], [1, 1]]
        for option, sensor in (('Rotation', 'ascension'), ('Size', 'pressure'), ('Rate', 'pressure')):
            base = {
                option+'Sensor': f'<params id="{sensor}"/>',
                'Custom'+option: 'no',
                'Curve'+option: '0,1;1,0;',
                option+'commonCurve': '0,0;1,1;',
            }
            def controls(**flags):
                return sensor_controls({**base, **flags}, option, [], allow_time=True)
            with self.subTest(option=option):
                self.assertEqual(controls(**{option+'UseSameCurve': 'yes'})[0]['curve'], identity)
                curve = controls(**{option+'UseSameCurve': ''})[0]['curve']
                self.assertEqual(curve['kind'], 'uniform')
                self.assertTrue(curve['preserveInputSign'])
                self.assertEqual(len(curve['samples']), 256)
                for index, value in enumerate(curve['samples']):
                    self.assertAlmostEqual(value, 1 - index / 255, places=12)
                self.assertEqual(controls(**{option+'UseSameCurve': '0', 'Custom'+option: 'FALSE'})[0]['curve'], identity)
                self.assertEqual(controls(**{option+'UseCurve': 'FaLsE'}), [])
                self.assertEqual(controls(**{option+'UseCurve': ' false '})[0]['curve'], identity)

    def test_noncanonical_ascension_flag_matches_canonical(self):
        # KPP flags are QVariant booleans (af5908ed2): CustomRotation 'yes' is true.
        def descriptor(custom):
            params={**PARAMS,'RotationSensor':'<params id="ascension"/>','CustomRotation':custom,'CurveRotation':'0,1;1,0;'}
            with tempfile.TemporaryDirectory() as tmp:
                path=Path(tmp)/'one.kpp';path.write_bytes(authored(params));catalog=convert.Catalog(Path(tmp)/'out');convert_krita(path,catalog)
                self.assertEqual(catalog.skipped,[]);d=copy.deepcopy(catalog.brushes[0]['descriptor']);d.pop('id');return d
        custom=descriptor('true')
        self.assertEqual(descriptor('yes'),custom);self.assertNotEqual(descriptor('false'),custom)

    def test_default_off_and_identity(self):
        old=self.brush();self.assertEqual(old,self.brush(stroke_input=False));new=self.brush(stroke_input=True)
        self.assertEqual(new['descriptor']['behavior']['strokeInput'],POLICY)
        self.assertEqual(new['descriptor']['version'],34);self.assertNotEqual(old['descriptor']['id'],new['descriptor']['id'])
        before=copy.deepcopy(old['descriptor']);after=copy.deepcopy(new['descriptor'])
        for d in (before,after):d.pop('id');d.pop('version')
        after['behavior'].pop('strokeInput');self.assertEqual(before,after)
    def test_checked_usecurve_identity_and_locked_gates(self):
        patches=[{'PressureRotation':'false'},{'RotationUseCurve':'false'},
          {'RotationSensor':'<params id="drawingangle" lockedAngleMode="1"/>'},
          {'RotationSensor':'<params id="drawingangle"><curve>0,.2;1,1;</curve></params>'},
          {'RotationSensor':'<params id="sensorslist"><ChildSensor id="drawingangle"/><ChildSensor id="pressure"/></params>'}]
        for patch in patches:
            with self.subTest(patch=patch):
                p={**PARAMS,**patch};self.assertEqual(self.brush(p),self.brush(p,stroke_input=True))
    def test_fan_steps_default_and_offset_preserved(self):
        for step in (None,5,10,30,90):
            attr='' if step is None else f' fanCornersStep="{step}"'
            p={**PARAMS,'RotationSensor':f'<params id="drawingangle" fanCornersEnabled="1" angleOffset="91"{attr}/>'}
            d=self.brush(p,stroke_input=True)['descriptor']
            self.assertEqual(d['behavior']['strokeInput']['fanCorners'],{'stepDegrees':30 if step is None else step})
            self.assertEqual(d['tip']['angle'],self.brush(p)['descriptor']['tip']['angle'])
    def test_disabled_rotation_curve_keeps_fan_and_fixed_angle(self):
        params={**PARAMS,'RotationUseCurve':'false'}
        baseline=self.brush(params)['descriptor']
        sensor='<params id="drawingangle" fanCornersEnabled="1" fanCornersStep="20" angleOffset="91"/>'
        result=self.brush({**params,'RotationSensor':sensor})['descriptor']
        self.assertEqual(result['tip']['angle'],baseline['tip']['angle'])
        self.assertEqual(result['behavior']['rotation'],{'follow':0,'random':'none'})
        self.assertEqual(result['behavior']['strokeInput'],{**POLICY,'fanCorners':{'stepDegrees':20}})
        locked=sensor.replace('/>',' lockedAngleMode="1"/>')
        self.assertNotIn('strokeInput',self.brush({**params,'RotationSensor':locked})['descriptor']['behavior'])
        invalid=sensor.replace('Step="20"','Step="0"')
        diagnostic=self.brush({**params,'RotationSensor':invalid})
        self.assertNotIn('strokeInput',diagnostic['descriptor']['behavior'])
        self.assertTrue(any(note['feature']=='strokeInput' and note['status']=='unsupported' for note in diagnostic['compatibility']))

    def test_invalid_active_fan_not_clamped_and_stale_ignored(self):
        for step in ('0','-1','91','30.5','oops'):
            p={**PARAMS,'RotationSensor':f'<params id="drawingangle" fanCornersEnabled="1" fanCornersStep="{step}"/>'}
            b=self.brush(p,stroke_input=True);self.assertNotIn('strokeInput',b['descriptor']['behavior'])
            self.assertTrue(any(n['feature']=='strokeInput' and n['status']=='unsupported' for n in b['compatibility']))
            self.assertEqual(b['descriptor'],self.brush(p)['descriptor'])
            p['RotationSensor']=p['RotationSensor'].replace('fanCornersEnabled="1"','fanCornersEnabled="0"')
            self.assertEqual(self.brush(p,stroke_input=True)['descriptor']['behavior']['strokeInput'],POLICY)
    def test_use_same_curve_and_existing_lowering_both_required(self):
        p={**PARAMS,'RotationUseSameCurve':'false','RotationcommonCurve':'0,.2;1,1;'}
        b=self.brush(p,stroke_input=True);self.assertEqual(b['descriptor']['behavior']['strokeInput'],POLICY)
        p.update(RotationcommonCurve='0,0;1,1;',RotationSensor='<params id="drawingangle"><curve>0,.2;1,1;</curve></params>')
        curved=self.brush(p,stroke_input=True)['descriptor']
        self.assertEqual(curved['version'],61)
        self.assertEqual(curved['behavior']['strokeInput'],POLICY)
        self.assertIn('absolute',curved['behavior']['rotation']['composition'])
    @unittest.skip(BUILDUP_MASK_872)
    def test_checked_pair120_and_malformed_child_keeps_unsupported_gap(self):
        for childsensor in ('<params id="drawingangle"/>',):
            p={**PARAMS,'PaintOpAction':'2','MaskingBrush/Enabled':'true','MaskingBrush/Preset/brush_definition':'<Brush type="auto_brush"><MaskGenerator type="circle" diameter="30" ratio="1"/></Brush>','MaskingBrush/Preset/PressureRotation':'true','MaskingBrush/Preset/RotationSensor':childsensor}
            b=self.brush(p,stroke_input=True);self.assertEqual(b['descriptor']['behavior']['strokeInput'],POLICY)
            if childsensor=='<params id="drawingangle"/>':
                self.assertEqual(b['descriptor']['version'],120)
                self.assertEqual(b['descriptor']['behavior']['dual']['brush']['behavior']['strokeInput'],POLICY)
                self.assertTrue(any(n['feature']=='masking.strokeInput'and n['status']=='supported'for n in b['compatibility']))
            p['MaskingBrush/Enabled']='false';b=self.brush(p,stroke_input=True)
            self.assertFalse(any(n['feature']=='masking.strokeInput' for n in b['compatibility']))
    @unittest.skip(BUILDUP_MASK_872)
    def test_invalid_child_fan_is_reported_for_file_and_bundle(self):
        child={'PaintOpAction':'2','MaskingBrush/Enabled':'true','MaskingBrush/Preset/brush_definition':'<Brush type="auto_brush"><MaskGenerator type="circle" diameter="30" ratio="1"/></Brush>','MaskingBrush/Preset/PressureRotation':'true'}
        bad={**PARAMS,**child,'MaskingBrush/Preset/RotationSensor':'<params id="drawingangle" fanCornersEnabled="1" fanCornersStep="91"/>'}
        good={**PARAMS,**child,'MaskingBrush/Preset/RotationSensor':'<params id="drawingangle"/>'}
        for opts in ({},{'timed_input':False}):
            with self.subTest(opts=opts), tempfile.TemporaryDirectory() as tmp:
                root=Path(tmp); path=root/'bad.kpp'; path.write_bytes(authored(bad))
                catalog=convert.Catalog(root/'single');convert_krita(path,catalog,stroke_input=True,**opts)
                self.assertEqual(catalog.brushes,[])
                self.assertEqual(catalog.skipped,[{'name':'bad','reasons':['Invalid DrawingAngle fan step']}])
                path=root/'pair.bundle'
                with ZipFile(path,'w') as archive:
                    archive.writestr('bad.kpp',authored(bad));archive.writestr('good.kpp',authored(good))
                catalog=convert.Catalog(root/'bundle');convert_krita(path,catalog,stroke_input=True,**opts)
                self.assertEqual(catalog.skipped,[{'name':'bad','reasons':['Invalid DrawingAngle fan step']}])
                self.assertEqual(len(catalog.brushes),1)
                self.assertEqual(catalog.brushes[0]['descriptor']['behavior']['dual']['brush']['behavior']['strokeInput'],POLICY)
    def test_portable_primary_valid_and_invalid_atomic(self):
        brush=self.brush(stroke_input=True)
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);path=root/'bundle.grafetto-brushes.json'
            envelope={'library':{'schemaVersion':1,'brushes':[brush],'assets':[],'skipped':[]},'assets':{}}
            path.write_text(json.dumps(envelope));convert.portable_bundle(path,convert.Catalog(root/'valid'))
            mutations=[lambda d:d['behavior']['strokeInput'].update(version=True),lambda d:d['behavior']['strokeInput'].update(extra=1),lambda d:d['behavior']['strokeInput'].update(initialDirection='unknown')]
            for step in (0,91,5.5,True):mutations.append(lambda d,step=step:d['behavior']['strokeInput'].update(fanCorners={'stepDegrees':step}))
            mutations.append(lambda d:d['behavior'].update(dual={'brush':copy.deepcopy(d),'blendMode':'multiply','sampling':'independent'}))
            for i,mutate in enumerate(mutations):
                bad=copy.deepcopy(envelope);mutate(bad['library']['brushes'][0]['descriptor']);path.write_text(json.dumps(bad));catalog=convert.Catalog(root/str(i))
                with self.assertRaises(ValueError):convert.portable_bundle(path,catalog)
                self.assertEqual(catalog.brushes,[]);self.assertEqual(list(catalog.output.iterdir()),[])
            with self.assertRaises(ValueError):validate_policy(brush['descriptor'],depth=1)
    def test_independent_sequential_and_input_flags_compose(self):
        from test_sequential_xy import PARAMS as XY_PARAMS, POLICY as XY_POLICY
        p={**XY_PARAMS,**PARAMS}
        source=self.brush(p)
        self.assertNotIn('strokeInput',source['descriptor']['behavior'])
        self.assertNotIn('sequentialRandom',source['descriptor']['behavior'])
        both=self.brush(p,stroke_input=True,sequential_xy=True)['descriptor']
        self.assertEqual(both['version'],34)
        self.assertEqual(both['behavior']['strokeInput'],POLICY)
        self.assertEqual(both['behavior']['sequentialRandom'],XY_POLICY)
        self.assertNotIn('sequentialRandom',self.brush(p,stroke_input=True)['descriptor']['behavior'])
        self.assertNotIn('strokeInput',self.brush(p,sequential_xy=True)['descriptor']['behavior'])

    def test_opt_in_boolean_only(self):
        for flag in (1,None,'false'):
            with self.assertRaises(ValueError):convert_krita(Path('/not-read.kpp'),None,stroke_input=flag)

if __name__=='__main__':unittest.main()
