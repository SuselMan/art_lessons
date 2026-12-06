"""Pinned Krita reads SprayShape fields for version 2.2 in both clock paths."""
import io
import tempfile
import xml.etree.ElementTree as ET
from PIL import Image
from native_mask190 import png_preset
import unittest
from pathlib import Path

from brush_contract import Catalog
from krita_import import preset
from test_sketch_spray194 import native194


class SprayDynamics22Timing(unittest.TestCase):
    def test_version_selects_namespace_in_timed_and_untimed_imports(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for version, expected in ((None, True), ('2.2', True), ('2.3', False)):
                for timer in (None, 'PaintOpSettings/isAirbrushing', 'AirbrushOption/isAirbrushing'):
                    with self.subTest(version=version, timer=timer):
                        options = {'ShapeDynamics/enabled': 'false',
                                   'SprayShape/randomSize': 'yes', 'ShapeDynamics/randomSize': 'false'}
                        if version is not None:
                            options['ShapeDynamicsVersion'] = version
                        if timer:
                            options[timer] = 'true'
                        raw = native194('spraybrush', params=options)
                        if version is None:
                            node = ET.fromstring(Image.open(io.BytesIO(raw)).info['preset'])
                            for key in ('ShapeDynamicsVersion', 'SprayShape/enabled', 'ShapeDynamics/enabled'):
                                node.remove(node.find(f"param[@name='{key}']"))
                            raw = png_preset(node)
                        result = preset(raw, 'test.kpp',
                                        Catalog(root / (str(version) + str(timer))), {})
                        self.assertEqual(result['descriptor']['spray']['dynamics']['randomSize'], expected)
