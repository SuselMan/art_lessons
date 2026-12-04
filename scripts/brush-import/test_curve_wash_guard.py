"""Curve Wash must not silently become BuildUp."""
import tempfile
import unittest
from pathlib import Path

from brush_contract import Catalog
from krita_import import preset
from test_krita import kpp


class CurveWashGuardTests(unittest.TestCase):
    def test_qt_non_buildup_actions_select_wash(self):
        for action in ('2', '0', '3', 'garbage'):
            with self.subTest(action=action), tempfile.TemporaryDirectory() as tmp:
                data = kpp(engine='curvebrush', resources='<param name="PaintOpAction">'+action+'</param>')
                d = preset(data, 'curve.kpp', Catalog(Path(tmp)), {})['descriptor']
                self.assertEqual(d['version'], 227)
                self.assertEqual(d['behavior']['rendering']['accumulation'], 'alphaDarken')

    def test_static_host_timer_and_external_erase(self):
        with tempfile.TemporaryDirectory() as tmp:
            fields = '<param name="PaintOpAction">2</param><param name="OpacityUseCurve">false</param><param name="EraserMode">true</param><param name="PaintOpSettings/isAirbrushing">true</param>'
            d = preset(kpp(engine='curvebrush', resources=fields), 'curve.kpp', Catalog(Path(tmp)), {}, timed_input=True)['descriptor']
            self.assertEqual(d['version'], 227)
            self.assertTrue(d['behavior']['erase'])
            self.assertEqual(d['behavior']['timing']['version'], 1)
            self.assertEqual(d['behavior']['rendering']['accumulation'], 'alphaDarken')

    def test_explicit_buildup_still_imports(self):
        with tempfile.TemporaryDirectory() as tmp:
            data = kpp(engine='curvebrush', resources='<param name="PaintOpAction">1</param>')
            result = preset(data, 'curve.kpp', Catalog(Path(tmp)), {})
            self.assertEqual(result['descriptor']['behavior']['rendering']['accumulation'], 'directOver')
