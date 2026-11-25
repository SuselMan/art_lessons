"""Pinned Krita reads SprayShape fields for version 2.2 in both clock paths."""
import tempfile
import unittest
from pathlib import Path

from brush_contract import Catalog
from krita_import import preset
from test_sketch_spray194 import native194


class SprayDynamics22Timing(unittest.TestCase):
    def test_version_selects_namespace_in_timed_and_untimed_imports(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for version, expected in (('2.2', True), ('2.3', False)):
                for timer in (None, 'PaintOpSettings/isAirbrushing', 'AirbrushOption/isAirbrushing'):
                    with self.subTest(version=version, timer=timer):
                        options = {'ShapeDynamicsVersion': version, 'ShapeDynamics/enabled': 'true',
                                   'SprayShape/randomSize': 'true', 'ShapeDynamics/randomSize': 'false'}
                        if timer:
                            options[timer] = 'true'
                        result = preset(native194('spraybrush', params=options), 'test.kpp',
                                        Catalog(root / (version + str(timer))), {})
                        self.assertEqual(result['descriptor']['spray']['dynamics']['randomSize'], expected)
