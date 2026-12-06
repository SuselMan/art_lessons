"""Adapted Krita paintops read pen rotation, tangential pressure, PressureIn and
Perspective from the same KisPaintInformation as Pixel (#872)."""
import base64
import json
import tempfile
import unittest
from pathlib import Path
from brush_contract import Catalog
from convert import portable_bundle
from krita_import import convert_krita
from test_krita import kpp

SENSORS = ('rotation', 'tangentialpressure', 'pressurein', 'perspective')
CONTROLS = {'rotation': 'barrelRotation', 'tangentialpressure': 'tangentialPressure',
            'pressurein': 'pressureIn', 'perspective': 'perspective'}
CASES = [
    ('duplicate', 'Size'), ('duplicate', 'Rotation'), ('duplicate', 'Mirror'),
    ('tangentnormal', 'Size'), ('tangentnormal', 'Scatter'), ('tangentnormal', 'Spacing'),
    ('hairybrush', 'Size'), ('deformbrush', 'Size'), ('spraybrush', 'Size'), ('sketchbrush', 'Size'),
    ('filter', 'Size'), ('filter', 'Mirror'),
    ('curvebrush', 'Line width'), ('curvebrush', 'Curves opacity'),
    ('hatchingbrush', 'Angle'), ('hatchingbrush', 'Thickness'),
]


def sensor(option, sid):
    p = f'<params id="{sid}"><curve>0,0;1,1;</curve></params>'
    return (f'<param name="Pressure{option}">true</param><param name="{option}UseCurve">true</param>'
            f'<param name="{option}Sensor"><![CDATA[{p}]]></param>')


def convert(tmp, engine, option, sid, name):
    extra = '<param name="HorizontalMirrorEnabled">true</param>' if option == 'Mirror' else ''
    kw = {}
    if engine == 'filter':
        extra += '<param name="Filter/id">desaturate</param><filterconfig></filterconfig>'
        kw['mode'] = 'copy'
    path = Path(tmp) / (name + '.kpp')
    path.write_bytes(kpp(engine=engine, resources=extra + sensor(option, sid), default_size_sensor=False, **kw))
    catalog = Catalog(Path(tmp) / ('out-' + name))
    convert_krita(path, catalog)
    return catalog


class AdapterSensors872(unittest.TestCase):
    def test_adapted_engines_keep_pen_pressurein_and_perspective(self):
        with tempfile.TemporaryDirectory() as tmp:
            for i, (engine, option) in enumerate(CASES):
                for sid in SENSORS:
                    with self.subTest(engine=engine, option=option, sensor=sid):
                        catalog = convert(tmp, engine, option, sid, f'{i}-{sid}')
                        self.assertEqual(catalog.skipped, [])
                        brush = catalog.brushes[0]
                        self.assertEqual([n['feature'] for n in brush['compatibility'] if n['status'] == 'unsupported'], [])
                        text = json.dumps(brush['descriptor'])
                        want = 'pressure' if engine == 'curvebrush' and sid == 'pressurein' else CONTROLS[sid]
                        self.assertIn(f'"control": "{want}"', text)
                        lib = catalog.write()
                        assets = {a['id']: base64.b64encode((catalog.output / a['file']).read_bytes()).decode() for a in lib['assets']}
                        bundle = Path(tmp) / f'p{i}-{sid}.json'
                        bundle.write_text(json.dumps({'library': lib, 'assets': assets}))
                        portable_bundle(bundle, Catalog(Path(tmp) / f'q{i}-{sid}'))

    def test_deform_rotation_keeps_scaling_sensors(self):
        with tempfile.TemporaryDirectory() as tmp:
            for sid in ('tangentialpressure', 'pressurein', 'perspective'):
                with self.subTest(sensor=sid):
                    catalog = convert(tmp, 'deformbrush', 'Rotation', sid, sid)
                    self.assertEqual(catalog.skipped, [])
                    self.assertIn(f'"control": "{CONTROLS[sid]}"', json.dumps(catalog.brushes[0]['descriptor']))

    def test_deform_rotation_keeps_additive_pen_rotation(self):
        with tempfile.TemporaryDirectory() as tmp:
            catalog = convert(tmp, 'deformbrush', 'Rotation', 'rotation', 'r')
            self.assertEqual(catalog.skipped, [])
            rotation = catalog.brushes[0]['descriptor']['behavior']['rotation']
            self.assertEqual(rotation['composition']['additive'][0]['control'], 'barrelRotation')


if __name__ == '__main__':
    unittest.main()
