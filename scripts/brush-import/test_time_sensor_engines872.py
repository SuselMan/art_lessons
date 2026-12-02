"""Krita's Time sensor reads KisPaintInformation::currentTime() through each
paintop's common sensor options, so adapted engines keep it on recorded input time."""
import json
import tempfile
import unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

TIME = '<params id="time" duration="1000" periodic="1"><curve>0,0;1,1;</curve></params>'


def sensor(option, params=TIME):
    return (f'<param name="Pressure{option}">true</param><param name="{option}UseCurve">true</param>'
            f'<param name="{option}Sensor"><![CDATA[{params}]]></param>')


CASES = [
    ('duplicate', sensor('Size')),
    ('duplicate', '<param name="HorizontalMirrorEnabled">true</param>' + sensor('Mirror')),
    ('tangentnormal', sensor('Spacing')),
    ('tangentnormal', '<param name="PaintOpAction">2</param>' + sensor('Flow')),
    ('curvebrush', sensor('Line width')),
    ('deformbrush', sensor('Rotation')),
    ('hairybrush', sensor('Size') + sensor('Opacity')),
    ('sketchbrush', sensor('Rotation')),
    ('hatchingbrush', sensor('Separation')),
]


def convert(tmp, engine, resources, name):
    path = Path(tmp) / (name + '.kpp')
    path.write_bytes(kpp(engine=engine, resources=resources, default_size_sensor=False))
    catalog = Catalog(Path(tmp) / ('out-' + name))
    convert_krita(path, catalog)
    return catalog


class TimeSensorEngines872(unittest.TestCase):
    def test_adapted_engines_keep_periodic_time(self):
        with tempfile.TemporaryDirectory() as tmp:
            for i, (engine, resources) in enumerate(CASES):
                with self.subTest(engine=engine, case=i):
                    catalog = convert(tmp, engine, resources, str(i))
                    self.assertEqual(catalog.skipped, [])
                    brush = catalog.brushes[0]
                    self.assertEqual([n['feature'] for n in brush['compatibility'] if n['status'] == 'unsupported'], [])
                    text = json.dumps(brush['descriptor'])
                    self.assertIn('"control": "time"', text)
                    self.assertIn('"period": 1000', text)

    def test_pressure_output_is_unchanged_by_the_clock(self):
        with tempfile.TemporaryDirectory() as tmp:
            pressure = '<params id="pressure"><curve>0,0;1,1;</curve></params>'
            catalog = convert(tmp, 'deformbrush', sensor('Rotation', pressure), 'p')
            self.assertNotIn('"time"', json.dumps(catalog.brushes[0]['descriptor']))

    def test_deform_rotation_rejects_unsupported_sensor(self):
        with tempfile.TemporaryDirectory() as tmp:
            speed = '<params id="speed"><curve>0,0;1,1;</curve></params>'
            catalog = convert(tmp, 'deformbrush', sensor('Rotation', speed), 's')
            self.assertEqual(catalog.brushes, [])


if __name__ == '__main__':
    unittest.main()
