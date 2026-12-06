"""Small authored KPP settings: no native artwork or native execution."""
from pathlib import Path
import tempfile
import unittest
import convert
from krita_import import convert_krita
from test_krita import kpp

class DullingImportTests(unittest.TestCase):
    def test_legacy_radius_strength_is_normalized_before_compound_sensor_clamp(self):
        sensor='<params id="sensorslist"><ChildSensor id="pressure"/><ChildSensor id="declination"/></params>'
        extra={'SmudgeRadiusValue':'1','SmudgeRadiusVersion':'1','SmudgeRadiusUseCurve':'true','SmudgeRadiuscurveMode':'1','SmudgeRadiusSensor':sensor}
        for modern in ('false','true'):
            with self.subTest(modern=modern):
                extra['SmudgeRateUseNewEngine']=modern
                bound=1 if modern=='true' else 3
                sampling=self.brush(extra)['descriptor']['mixer']['sampling']
                self.assertEqual(sampling['radius'],.01)
                combine=sampling['radiusDynamics'][0]['combine'];self.assertEqual(combine['mode'],'sum');self.assertAlmostEqual(combine['constant'],.01/bound)
                self.assertEqual([c['control'] for c in combine['scaling']],['pressure','kritaDeclination'])
                extra['SmudgeRadiusValue']='20'
                sampling=self.brush(extra)['descriptor']['mixer']['sampling'];self.assertEqual(sampling['radius'],.2)
                self.assertAlmostEqual(sampling['radiusDynamics'][0]['combine']['constant'],.2/bound)
                extra['SmudgeRadiusValue']='1'
    def test_radius_above_one_preserves_legacy_option_units(self):
        sensor = '<params id="sensorslist"><ChildSensor id="pressure"/><ChildSensor id="declination"/></params>'
        for version, value in (('1', '200'), ('2', '2')):
            with self.subTest(version=version):
                sampling = self.brush({
                    'SmudgeRadiusVersion': version, 'SmudgeRadiusValue': value,
                    'SmudgeRadiusUseCurve': 'true', 'SmudgeRadiuscurveMode': '1',
                    'SmudgeRadiusSensor': sensor,
                })['descriptor']['mixer']['sampling']
                self.assertEqual(sampling['radius'], 2)
                self.assertAlmostEqual(sampling['radiusDynamics'][0]['combine']['constant'], 2/3)

    def brush(self,extra,expect_rejected=False):
        params={'SmudgeRateMode':'1','PressureColorRate':'false','ColorRateValue':'.5','PressureSmudgeRadius':'true','SmudgeRadiusUseCurve':'false','SmudgeRadiusValue':'.41',**extra}
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'mean.kpp';path.write_bytes(kpp(engine='colorsmudge',resources=''.join('<param name="'+k+'"><![CDATA['+v+']]></param>' for k,v in params.items())))
            c=convert.Catalog(Path(tmp)/'out');convert_krita(path,c)
            if expect_rejected:
                self.assertEqual(c.brushes,[]);self.assertEqual(c.assets,{});self.assertIn('radius outside bounded native range',str(c.skipped));return
            self.assertEqual(c.skipped,[]);return c.brushes[0]
    def test_legacy_percent_migration_and_pure_guards(self):
        b=self.brush({});m=b['descriptor']['mixer']
        self.assertEqual(m['source'],'previousCanvas');self.assertEqual(m['sampling']['mode'],'adaptiveMean');self.assertAlmostEqual(m['sampling']['radius'],.0041)
        self.assertEqual((m['load'],m['initialLoad']),(0,0))
        self.assertTrue(any('1024-tap' in n['detail'] and '512px' in n['detail'] for n in b['compatibility']))
        self.assertEqual(self.brush({'SmudgeRadiusValue':'.5'})['descriptor']['mixer']['sampling']['radius'],.005)
    def test_new_radius_version_disabled_and_bounded(self):
        self.assertEqual(self.brush({'SmudgeRadiusVersion':'2'})['descriptor']['mixer']['sampling']['radius'],.41)
        self.assertEqual(self.brush({'PressureSmudgeRadius':'false'})['descriptor']['mixer']['sampling']['radius'],0)
        self.assertEqual(self.brush({'SmudgeRadiusVersion':'2','SmudgeRadiusValue':'3'})['descriptor']['mixer']['sampling']['radius'],3)
        self.brush({'SmudgeRadiusVersion':'2','SmudgeRadiusValue':'9'},expect_rejected=True)
    def test_foreground_newengine_and_dynamic_radius_honest_limits(self):
        foreground=self.brush({'PressureColorRate':'true'})['descriptor']['mixer']
        self.assertEqual(foreground['source'],'previousCanvas');self.assertAlmostEqual(foreground['foreground']['rate'],.1)
        self.assertEqual(self.brush({'SmudgeRateUseNewEngine':'true'})['descriptor']['mixer']['algorithm'],'krita-mask')
        b=self.brush({'SmudgeRadiusUseCurve':'true','SmudgeRadiusSensor':'<params id="pressure"><curve>0,0;1,1;</curve></params>'})
        self.assertEqual(b['descriptor']['mixer']['sampling']['radiusDynamics'][0]['control'],'pressure')
    def test_spatial_mode_does_not_accidentally_gain_mean(self):
        m=self.brush({'SmudgeRateMode':'0'})['descriptor']['mixer']
        self.assertEqual(m['source'],'previousCanvas');self.assertNotIn('sampling',m)

if __name__=='__main__':unittest.main()
