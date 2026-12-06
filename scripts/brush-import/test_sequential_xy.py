"""Opt-in readiness only: no catalog activation or engine parity assertions."""
import copy
import json
from pathlib import Path
import tempfile
import unittest
import convert
from krita_import import convert_krita
from sequential_xy import compatible,validate_policy
from test_krita_size_strength import authored

POLICY={'version':1,'kind':'qt5Taus88','policy':'scatterXY'}
PARAMS={'brush_definition':'<Brush type="auto_brush" density="1" randomness="0"><MaskGenerator id="gauss" type="circle" diameter="60" ratio="1" spikes="2" hfade="1" vfade="1" antialiasEdges="0"/></Brush>',
        'PressureScatter':'true','ScatterUseCurve':'false','ScatterValue':'.3','Scattering/AxisX':'true','Scattering/AxisY':'true'}

class SequentialXYTests(unittest.TestCase):
    def brush(self,params=None,*,opt_in=False):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'Authored.kpp';p.write_bytes(authored(params or PARAMS));c=convert.Catalog(Path(tmp)/'out')
            convert_krita(p,c,sequential_xy=opt_in);self.assertEqual(c.skipped,[]);return c.brushes[0]
    def test_default_is_immutable_and_opt_in_changes_only_identity_version_and_policy(self):
        old=self.brush();explicit_off=self.brush(opt_in=False);new=self.brush(opt_in=True)
        self.assertEqual(old,explicit_off);self.assertTrue(compatible(old['descriptor']))
        self.assertEqual(new['descriptor']['version'],33)
        self.assertEqual(new['descriptor']['behavior']['sequentialRandom'],POLICY)
        self.assertNotEqual(old['descriptor']['id'],new['descriptor']['id'])
        normalized=copy.deepcopy(new);normalized['descriptor'].pop('id');normalized['descriptor'].pop('version');normalized['descriptor']['behavior'].pop('sequentialRandom')
        original=copy.deepcopy(old);original['descriptor'].pop('id');original['descriptor'].pop('version')
        self.assertEqual(normalized,original)
    def test_root_pixel_fuzzy_opacity_and_flow_share_the_request_stream(self):
        params = {
            'brush_definition': PARAMS['brush_definition'],
            'PaintOpAction': '1',
            'PressureOpacity': 'true', 'OpacityUseCurve': 'true', 'OpacitySensor': '<params id="fuzzy"/>',
            'PressureFlow': 'true', 'FlowUseCurve': 'true', 'FlowSensor': '<params id="fuzzy"/>',
        }
        descriptor = self.brush(params)['descriptor']
        self.assertEqual(descriptor['behavior']['sequentialRandom'], {**POLICY, 'policy': 'opacityFlow'})
        validate_policy(descriptor)
        with_scatter = self.brush({**params, **PARAMS})['descriptor']
        self.assertEqual(with_scatter['behavior']['sequentialRandom'], {**POLICY, 'policy': 'opacityFlow'})
        validate_policy(with_scatter)
        for axis in ('X', 'Y'):
            single_axis = self.brush({**params, **PARAMS, 'Scattering/Axis' + axis: 'false'})['descriptor']
            self.assertEqual(single_axis['behavior']['sequentialRandom'], {**POLICY, 'policy': 'opacityFlow'})
            self.assertEqual(single_axis['behavior']['strokeInput'], {'version':1, 'initialDirection':'cursorHistory'})
            validate_policy(single_axis)

    def test_root_pixel_fuzzy_retains_spacing_refresh_policy(self):
        descriptor = self.brush({
            'brush_definition': PARAMS['brush_definition'],
            'PaintOpAction': '1',
            'PressureOpacity': 'true', 'OpacityUseCurve': 'true', 'OpacitySensor': '<params id="fuzzy"/>',
            'PaintOpSettings/updateSpacingBetweenDabs': 'true',
        })['descriptor']
        self.assertEqual(descriptor['behavior']['sequentialRandom'], {
            **POLICY, 'policy': 'opacityFlow', 'updateSpacingBetweenDabs': True,
        })
        validate_policy(descriptor)

    def test_root_pixel_fuzzy_combines_with_pressure_and_fuzzy_stroke(self):
        descriptor = self.brush({
            'brush_definition': PARAMS['brush_definition'],
            'PaintOpAction': '1',
            'PressureOpacity': 'true', 'OpacityUseCurve': 'true',
            'OpacitySensor': '<params id="sensorslist"><ChildSensor id="pressure"/><ChildSensor id="fuzzy"/><ChildSensor id="fuzzystroke"/></params>',
            'PressureFlow': 'true', 'FlowUseCurve': 'true', 'FlowSensor': '<params id="pressure"/>',
        })['descriptor']
        behavior = descriptor['behavior']
        self.assertEqual(behavior['sequentialRandom'], {**POLICY, 'policy': 'opacityFlow'})
        validate_policy(descriptor)
        expression = behavior['modulations']['opacity'][0]['combine']
        self.assertEqual([leaf['control'] for leaf in expression['scaling']], ['pressure'])
        self.assertEqual([leaf['control'] for leaf in expression['additive']], ['random', 'strokeRandom'])

    def test_fuzzy_opacity_can_follow_deterministic_or_fuzzy_size(self):
        params = {
            'brush_definition': PARAMS['brush_definition'],
            'PaintOpAction': '1',
            'PressureOpacity': 'true', 'OpacityUseCurve': 'true', 'OpacitySensor': '<params id="fuzzy"/>',
            'PressureSize': 'true', 'SizeUseCurve': 'true', 'SizeSensor': '<params id="perspective"/>',
        }
        descriptor = self.brush(params)['descriptor']
        behavior = descriptor['behavior']
        self.assertEqual(behavior['modulations']['size'][0]['control'], 'perspective')
        self.assertEqual(behavior['sequentialRandom'], {**POLICY, 'policy': 'opacityFlow'})
        validate_policy(descriptor)
        fuzzy_size = self.brush({**params, 'SizeSensor': '<params id="fuzzy"/>'})['descriptor']
        self.assertEqual(fuzzy_size['behavior']['sequentialRandom'], {**POLICY, 'policy': 'opacityFlow'})
        validate_policy(fuzzy_size)

    def test_single_fuzzy_rotation_uses_the_ordered_request_stream(self):
        params = dict(PARAMS, PressureScatter='false', PressureRotation='true',
                      RotationUseCurve='true', RotationValue='0.5',
                      RotationSensor='<params id="fuzzy"><curve>0,0;.5,.2;1,1;</curve></params>')
        behavior = self.brush(params)['descriptor']['behavior']
        self.assertEqual(behavior['sequentialRandom'], {**POLICY, 'policy': 'opacityFlow'})
        self.assertNotIn('dynamics', behavior)
        rotation = behavior['rotation']['composition']
        self.assertEqual(rotation['strength'], .5)
        self.assertEqual(rotation['additive'][0]['control'], 'random')
        self.assertLess(rotation['additive'][0]['curve']['samples'][128], .3)

    def test_fuzzy_rotation_preserves_pressure_in_with_ordered_requests(self):
        params = {
            'brush_definition': PARAMS['brush_definition'],
            'PressureRotation': 'true', 'RotationUseCurve': 'true',
            'RotationSensor': '<params id="sensorslist"><ChildSensor id="fuzzy"/><ChildSensor id="pressurein"/></params>',
        }
        descriptor = self.brush(params)['descriptor']
        behavior = descriptor['behavior']
        self.assertEqual(behavior['sequentialRandom'], {**POLICY, 'policy': 'opacityFlow'})
        self.assertEqual(behavior['rotation']['composition']['scaling'][0]['control'], 'pressureIn')
        validate_policy(descriptor)

    def test_fuzzy_rotation_and_compound_ratio_use_request_stream_before_scatter(self):
        descriptor = self.brush({
            **PARAMS,
            'PressureRotation': 'true', 'RotationUseCurve': 'true',
            'RotationSensor': '<params id="fuzzy"/>',
            'PressureRatio': 'true', 'RatioUseCurve': 'true',
            'RatioSensor': '<params id="sensorslist"><ChildSensor id="pressure"/><ChildSensor id="fuzzy"/></params>',
        })['descriptor']
        behavior = descriptor['behavior']
        self.assertEqual(behavior['sequentialRandom'], {**POLICY, 'policy': 'opacityFlow'})
        self.assertEqual(behavior['rotation']['composition']['additive'][0]['control'], 'random')
        roundness = behavior['modulations']['roundness']
        self.assertEqual([control['control'] for control in roundness], ['pressure', 'random', 'off'])
        self.assertEqual(roundness[2]['curve'], [[0, 1], [1, 1]])
        validate_policy(descriptor)

    def test_standard_fuzzy_softness_uses_request_stream(self):
        for shape, antialias in [('circle', '0'), ('circle', '1'), ('rect', '1')]:
            with self.subTest(shape=shape, antialias=antialias):
                definition = (PARAMS['brush_definition'].replace('id="gauss"', 'id="default"')
                              .replace('type="circle"', f'type="{shape}"')
                              .replace('antialiasEdges="0"', f'antialiasEdges="{antialias}"'))
                descriptor = self.brush({
                    'brush_definition': definition,
                    'PressureSoftness': 'true', 'SoftnessUseCurve': 'true', 'SoftnessValue': '.8',
                    'SoftnessSensor': '<params id="fuzzy"/>',
                })['descriptor']
                behavior = descriptor['behavior']
                profile = descriptor['tip']['profile']
                self.assertEqual(profile['kind'], 'standard')
                self.assertEqual(profile['shape'], 'ellipse' if shape == 'circle' else 'rectangle')
                self.assertEqual(profile['antialias'], antialias == '1')
                self.assertEqual(behavior['softness'], .8)
                self.assertEqual(behavior['sequentialRandom'], {**POLICY, 'policy': 'opacityFlow'})
                validate_policy(descriptor)

    def test_curve_generator_fuzzy_softness_uses_request_stream(self):
        for shape, profile in [('circle', 'radialCurveSoftness'), ('rect', 'curveRectangleSoftness')]:
            with self.subTest(shape=shape):
                definition = (PARAMS['brush_definition'].replace('id="gauss"', 'id="soft"')
                              .replace('type="circle"', f'type="{shape}"')
                              .replace('diameter="60"', 'diameter="60" softness_curve="0,1;0.4,0.8;1,0"'))
                descriptor = self.brush({
                    'brush_definition': definition,
                    'PressureSoftness': 'true', 'SoftnessUseCurve': 'true',
                    'SoftnessSensor': '<params id="fuzzy"/>',
                })['descriptor']
                self.assertEqual(descriptor['tip']['profile']['kind'], profile)
                self.assertEqual(descriptor['behavior']['sequentialRandom'], {**POLICY, 'policy': 'opacityFlow'})
                validate_policy(descriptor)

    def test_gaussian_fuzzy_softness_advances_stream_without_mask_response(self):
        for shape, antialias, profile in (
                ('circle', '0', 'gaussian'), ('circle', '1', 'gaussian'),
                ('rect', '0', 'gaussian2D'), ('rect', '1', 'gaussian2D')):
            with self.subTest(shape=shape, antialias=antialias):
                definition = (PARAMS['brush_definition'].replace('type="circle"', f'type="{shape}"')
                              .replace('antialiasEdges="0"', f'antialiasEdges="{antialias}"'))
                descriptor = self.brush({
                    'brush_definition': definition,
                    'PressureSoftness': 'true', 'SoftnessUseCurve': 'true',
                    'SoftnessSensor': '<params id="fuzzy"/>',
                    'PressureSpacing': 'true', 'SpacingUseCurve': 'true',
                    'SpacingSensor': '<params id="fuzzy"/>',
                })['descriptor']
                behavior = descriptor['behavior']
                self.assertEqual(descriptor['tip']['profile']['kind'], profile)
                self.assertEqual(descriptor['tip']['profile']['antialias'], antialias == '1')
                self.assertNotIn('softness', behavior)
                self.assertEqual(behavior['modulations']['softness'][0]['control'], 'random')
                self.assertEqual(behavior['sequentialRandom'], {**POLICY, 'policy': 'opacityFlow'})
                validate_policy(descriptor)

    def test_fuzzy_spacing_uses_request_stream_with_and_without_updates(self):
        params = {
            'brush_definition': PARAMS['brush_definition'],
            'PressureSpacing': 'true', 'SpacingUseCurve': 'true',
            'SpacingSensor': '<params id="fuzzy"/>',
        }
        descriptor = self.brush(params)['descriptor']
        self.assertEqual(descriptor['behavior']['sequentialRandom'], {**POLICY, 'policy': 'opacityFlow'})
        validate_policy(descriptor)
        updates = self.brush({**params, 'PaintOpSettings/updateSpacingBetweenDabs': 'true'})
        self.assertEqual(updates['descriptor']['behavior']['sequentialRandom'],
                         {**POLICY, 'policy': 'opacityFlow', 'updateSpacingBetweenDabs': True})
        validate_policy(updates['descriptor'])

    def test_ineligible_presets_stay_unchanged_even_with_explicit_opt_in(self):
        for patch in [{'Scattering/AxisY':'false'}, {'Scattering/AxisX':'false'}, {'PressureScatter':'false'},
                      {'brush_definition':PARAMS['brush_definition'].replace('antialiasEdges="0"','antialiasEdges="1"')},
                      {'brush_definition':PARAMS['brush_definition'].replace('ratio="1"','ratio=".5"')},
                      {'PressureRotation':'true','RotationSensor':'<params id="fuzzy"/>'}]:
            params={**PARAMS,**patch};self.assertEqual(self.brush(params),self.brush(params,opt_in=True))
    def test_native_dual_components_retain_opt_in_axis_policies(self):
        p={**PARAMS,'PaintOpAction':'2','MaskingBrush/Enabled':'true'}
        p.update({'MaskingBrush/Preset/'+key:value for key,value in PARAMS.items()})
        old=self.brush(p);new=self.brush(p,opt_in=True)
        before=old['descriptor'];after=new['descriptor'];self.assertEqual(after['version'],190)
        for d in (before,before['behavior']['dual']['brush']):self.assertNotIn('sequentialRandom',d['behavior'])
        for d in (after,after['behavior']['dual']['brush']):self.assertEqual(d['behavior']['sequentialRandom'],{'version':1,'kind':'qt5Taus88','policy':'scatterAxes'})
        original=copy.deepcopy(old);current=copy.deepcopy(new)
        for record in (original,current):
            root=record['descriptor'];child=root['behavior']['dual']['brush']
            for d in (root,child):d.pop('id');d['behavior'].pop('sequentialRandom',None)
        self.assertEqual(original,current)
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);path=root/'bundle.grafetto-brushes.json'
            path.write_text(json.dumps({'library':{'schemaVersion':1,'brushes':[new],'assets':[],'skipped':[]},'assets':{}}))
            out=convert.Catalog(root/'out');convert.portable_bundle(path,out);self.assertEqual(out.brushes,[new])
    def test_consumer_family_gates_reject_each_other_random_or_effect_path(self):
        source=self.brush()['descriptor']
        mutations=[lambda d:d.update(model='mixer'),lambda d:d.update(texture={}),lambda d:d.update(wet={}),lambda d:d.update(paperInteraction=.1),
                   lambda d:d['behavior'].update(erase=True),lambda d:d['behavior'].update(falloff=0),
                   lambda d:d['behavior'].update(grain={}),lambda d:d['behavior'].update(colorAdjustment={}),lambda d:d['behavior'].update(edgeBleed={}),
                   lambda d:d['tip'].update(animation={}),lambda d:d['tip'].update(alphaThreshold={}),lambda d:d['tip']['profile'].update(antialias=True),
                   lambda d:d['scatter'].update(count=2),lambda d:d['scatter'].update(sizeJitter=.1),lambda d:d['scatter'].update(angleJitter=.1),
                   lambda d:d['behavior']['scatter'].update(countJitter=.1),lambda d:d['behavior']['scatter'].update(roundnessJitter=.1),
                   lambda d:d['behavior'].update(rotation={'random':'stroke'}),lambda d:d['behavior'].update(rotation={'random':'none','composition':{}}),
                   lambda d:d['behavior'].update(dynamics={'size':{'control':'pressure','jitter':0}}),
                   lambda d:d['behavior'].update(modulations={'scatter':[{'control':'random','jitter':0}]}),
                   lambda d:d['behavior'].update(modulations={'flow':[{'control':'strokeRandom','jitter':0}]}),
                   lambda d:d['behavior']['spacing'].update(dynamics=[{'control':'speed','jitter':0}])]
        for mutate in mutations:
            d=copy.deepcopy(source);mutate(d);self.assertFalse(compatible(d));d['behavior']['sequentialRandom']=POLICY
            with self.assertRaises(ValueError):validate_policy(d)
    def test_nonrandom_supported_sensor_targets_and_pressure_spacing_remain_eligible(self):
        d=self.brush()['descriptor'];d['behavior'].update(modulations={'scatter':[{'control':'pressure','minimum':0,'jitter':0}]})
        d['behavior']['spacing']['dynamics']=[{'control':'pressure','minimum':0,'jitter':0}]
        self.assertTrue(compatible(d))
    def test_portable_policy_is_strict_and_atomic_and_no_independent_child_policy(self):
        brush=self.brush(opt_in=True)
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);path=root/'bundle.grafetto-brushes.json'
            envelope={'library':{'schemaVersion':1,'brushes':[brush],'assets':[],'skipped':[]},'assets':{}}
            path.write_text(json.dumps(envelope));convert.portable_bundle(path,convert.Catalog(root/'valid'))
            for i,patch in enumerate([{'version':True},{'version':2},{'kind':'other'},{'policy':'other'},{'extra':1}]):
                bad=copy.deepcopy(envelope);bad['library']['brushes'][0]['descriptor']['behavior']['sequentialRandom'].update(patch)
                path.write_text(json.dumps(bad));catalog=convert.Catalog(root/str(i))
                with self.assertRaises(ValueError):convert.portable_bundle(path,catalog)
                self.assertEqual(list(catalog.output.iterdir()),[])
            with self.assertRaises(ValueError):validate_policy(brush['descriptor'],depth=1)
    def test_opt_in_requires_explicit_boolean(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(ValueError):convert_krita(Path(tmp)/'missing.kpp',convert.Catalog(Path(tmp)/'out'),sequential_xy='false')

if __name__=='__main__':unittest.main()
