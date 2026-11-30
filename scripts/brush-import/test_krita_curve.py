from pathlib import Path
import tempfile,unittest
from test_krita import kpp
from brush_contract import Catalog
from krita_import import preset
class CurveTests(unittest.TestCase):
    def convert(self,extra=''):
        data=kpp(engine='curvebrush',resources='<param name="Curve/lineWidth">4</param><param name="Curve/smoothing">true</param>'+extra)
        with tempfile.TemporaryDirectory()as d:return preset(data,'test.kpp',Catalog(Path(d)),{})
    def test_curve_family_dynamics_do_not_raise_pixel_warning(self):
        extra='<param name="PressureLine width">true</param><param name="Line widthSensor"><![CDATA[<params id="pressure"/>]]></param><param name="PressureCurves opacity">true</param><param name="Curves opacitySensor"><![CDATA[<params id="pressure"/>]]></param>'
        brush=self.convert(extra);self.assertIn('width',brush['descriptor']['curveTrace']['dynamics']);self.assertIn('opacity',brush['descriptor']['curveTrace']['dynamics'])
        self.assertFalse(any(n['status']=='unsupported' and n['feature']=='activeDynamics' for n in brush['compatibility']))
    def test_configuration_and_size_default(self):
        a=self.convert();self.assertEqual(a['descriptor']['version'],53);self.assertEqual(a['descriptor']['curveTrace']['history'],12);self.assertEqual(a['sourceDefaults']['sizePx'],4);self.assertEqual(a['descriptor']['sizeByPressure'],[[0,1],[1,1]])
    def test_active_sensor_import(self):
        a=self.convert('<param name="PressureLine width">true</param><param name="Line widthUseCurve">false</param><param name="Line widthValue">0.5</param>');self.assertEqual(a['descriptor']['curveTrace']['dynamics']['width'][0]['curve'],[[0,.5],[1,.5]])
    def test_missing_curves_opacity_defaults_to_zero(self):
        history='<param name="Curve/strokeHistorySize">3</param><param name="Curve/makeConnection">true</param>'
        for extra,opacity in [('',0),('<param name="Curve/curvesOpacity">0</param>',0),('<param name="Curve/curvesOpacity">0.7</param>',.7)]:
            with self.subTest(extra=extra):
                trace=self.convert(history+extra)['descriptor']['curveTrace']
                self.assertEqual(trace['opacity'],opacity);self.assertTrue(trace['connect'])
    def test_public_missing_history_fails_closed(self):
        from krita_import import DEFAULT_NATIVE_INPUT_POLICY,preset
        data=kpp(engine='curvebrush',resources='<param name="Curve/lineWidth">4</param>',implicit_curve_history=True)
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError,'missing strokeHistorySize'):
                preset(data,'missing.kpp',Catalog(Path(tmp)),{},_default_input_policy=DEFAULT_NATIVE_INPUT_POLICY)

    def test_history_and_timer_are_bounded(self):
        with self.assertRaisesRegex(ValueError,'[hH]istory'):self.convert('<param name="Curve/strokeHistorySize">0</param>')
        for size in (1,128,129,300):
            with self.subTest(size=size):
                d=self.convert(f'<param name="Curve/strokeHistorySize">{size}</param>')['descriptor']
                self.assertEqual(d['curveTrace']['history'],size)
        with self.assertRaisesRegex(ValueError,'[hH]istory'):self.convert('<param name="Curve/strokeHistorySize">301</param>')
        with self.assertRaisesRegex(ValueError,'timed'):self.convert('<param name="PaintOpSettings/isAirbrushing">true</param><param name="PressureRate">true</param>')
