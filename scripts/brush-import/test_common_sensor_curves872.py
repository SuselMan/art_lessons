"""Common response precedence at import and in the portable Hatching descriptor."""
import base64
import json
from pathlib import Path
import tempfile
import unittest

from brush_contract import Catalog
from convert import portable_bundle
from curve_transfer import native_transfer
from krita_import import convert_krita, sensor_controls
from test_krita import kpp


class CommonSensorCurves(unittest.TestCase):
    def test_last_sensor_proposes_identity_for_the_entire_group(self):
        definition = ('<params id="sensorslist"><ChildSensor id="pressure">'
                      '<curve>0,1;1,0;</curve></ChildSensor><ChildSensor id="speed"/></params>')
        for option in ('Texture/Strength/', 'SmudgeRate', 'Rate', 'Ratio', 'Curves opacity'):
            with self.subTest(option=option):
                params = {option + 'Sensor': definition}
                controls = sensor_controls(params, option, [])
                self.assertEqual([c['curve'] for c in controls], [[[0,0],[1,1]]] * 2)
                params[option + 'UseSameCurve'] = 'false'
                controls = sensor_controls(params, option, [])
                self.assertEqual([c['curve'] for c in controls], [native_transfer("0,1;1,0;"), [[0,0],[1,1]]])

    def test_duplicate_sensor_uses_last_value_and_proposes_common_curve(self):
        definition = ('<params id="sensorslist">' + '<ChildSensor id="pressure"/>' * 40 +
                      '<ChildSensor id="speed"/><ChildSensor id="pressure">'
                      '<curve>0,1;1,0;</curve></ChildSensor></params>')
        params = {'SizeSensor': definition}
        controls = sensor_controls(params, 'Size', [])
        self.assertEqual([c['control'] for c in controls], ['speed', 'pressure'])
        self.assertEqual([c['curve'] for c in controls], [native_transfer('0,1;1,0;')] * 2)

    def test_malformed_sensor_coordinates_restore_identity_but_singular_knots_fail(self):
        for curve in ('0,0;.5;1,1;', '0,0;not-a-number,.5;1,1;', '0,0;0.5_0,.2;1,1;',
                      '0,0;０.５,.2;1,1;'):
            with self.subTest(curve=curve):
                params = {'SizeSensor': f'<params id="pressure"><curve>{curve}</curve></params>'}
                self.assertEqual(sensor_controls(params, 'Size', [])[0]['curve'], [[0,0],[1,1]])
        params = {'SizeSensor': '<params id="pressure"><curve>0,0;0,1;</curve></params>'}
        with self.assertRaises(ValueError):
            sensor_controls(params, 'Size', [])

    def test_legacy_custom_curve_keeps_constructor_pressure_active(self):
        params = {
            'SizeSensor': '<params id="speed"/>',
            'CustomSize': 'true',
            'CurveSize': '0,1;1,0;',
        }
        for same_curve in ('true', 'false'):
            with self.subTest(same_curve=same_curve):
                params['SizeUseSameCurve'] = same_curve
                controls = sensor_controls(params, 'Size', [])
                self.assertEqual([c['control'] for c in controls], ['pressure', 'speed'])
                self.assertEqual([c['curve'] for c in controls], [native_transfer('0,1;1,0;')] * 2)
        params['SizeSensor'] = '<params id="speed"><curve>0,1;1,0;</curve></params>'
        self.assertEqual([c['control'] for c in sensor_controls(params, 'Size', [])], ['speed'])

    def test_empty_list_loads_pressure_with_legacy_curve_and_roundtrips(self):
        settings = ('<param name="PaintOpAction">1</param><param name="PressureThickness">true</param>'
                    '<param name="ThicknessSensor"><![CDATA[<params id="sensorslist"/>]]></param>'
                    '<param name="CustomThickness">yes</param><param name="CurveThickness">0,1;1,0;</param>')
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = root / 'brush.kpp'
            path.write_bytes(kpp(engine='hatchingbrush', resources=settings))
            catalog = Catalog(root / 'out')
            convert_krita(path, catalog)
            self.assertEqual(catalog.skipped, [])
            controls = catalog.brushes[0]['descriptor']['hatching']['dynamics']['thickness']
            self.assertEqual([(c['control'], c['curve']) for c in controls], [('pressure', native_transfer('0,1;1,0;'))])
            assets = {key: base64.b64encode((catalog.output / a['file']).read_bytes()).decode()
                      for key, a in catalog.assets.items()}
            path = root / 'portable.json'
            path.write_text(json.dumps({'library': catalog.write(), 'assets': assets}))
            restored = Catalog(root / 'restored')
            portable_bundle(path, restored)
            self.assertEqual(restored.brushes, catalog.brushes)
