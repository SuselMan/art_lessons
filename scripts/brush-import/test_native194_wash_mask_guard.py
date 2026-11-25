"""Wash masking is lowered as an independent dual; noncanonical input is refused."""
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile
import convert
from krita_import import convert_krita
from sketch_spray194 import scope194, validate194_portable
from test_krita import kpp

CHILD = '<Brush type="auto_brush"><MaskGenerator type="circle" diameter="16" ratio="1"/></Brush>'


def props(action, timer, mask):
    value = ('<param name="PaintOpAction">' + action + '</param>' if action else '')
    return (value + '<param name="PaintOpSettings/isAirbrushing">' + timer + '</param>'
            + '<param name="MaskingBrush/Enabled">' + mask + '</param>'
            + '<param name="MaskingBrush/Preset/brush_definition"><![CDATA[' + CHILD + ']]></param>')


class WashMaskGuardTests(unittest.TestCase):
    def test_root_engines_actions_timer_and_bundle(self):
        for engine in ('sketchbrush', 'spraybrush'):
            for action in ('1', '2', None):
                for timer in ('false', 'true'):
                    for mask in ('false', 'true', 'yes'):
                        with self.subTest(engine=engine, action=action, timer=timer, mask=mask), tempfile.TemporaryDirectory(dir='/dev/shm') as tmp:
                            raw = kpp(engine=engine, resources=props(action, timer, mask), implicit_action=action is None)
                            for suffix in ('.kpp', '.bundle'):
                                path = Path(tmp) / ('sample' + suffix)
                                if suffix == '.bundle':
                                    with ZipFile(path, 'w') as z:
                                        z.writestr('sample.kpp', raw)
                                else:
                                    path.write_bytes(raw)
                                catalog = convert.Catalog(Path(tmp) / ('out' + suffix))
                                convert_krita(path, catalog)
                                if action is None and timer == 'true':
                                    self.assertIn('Implicit Krita Wash', str(catalog.skipped))
                                elif action is None and mask != 'false':
                                    self.assertIn('Implicit Krita Wash', str(catalog.skipped))
                                elif action == '2' and mask == 'true' and timer == 'false':
                                    # Canonical indirect Wash masking is implemented.
                                    self.assertEqual(catalog.skipped, [])
                                    self.assertEqual(len(catalog.brushes), 1)
                                    descriptor = catalog.brushes[0]['descriptor']
                                    dual = descriptor['behavior'].get('dual')
                                    self.assertIsNotNone(dual)
                                    self.assertEqual(dual['sampling'], 'independent')
                                    self.assertEqual(dual['brush']['version'], 190)
                                    self.assertEqual(descriptor['behavior']['rendering']['accumulation'], 'alphaDarken')
                                    self.assertTrue(scope194(descriptor))
                                    validate194_portable(descriptor, {a: v['size'] for a, v in catalog.assets.items()}, convert.validate_portable_profile, convert.validate_portable_dynamics)
                                elif action == '2' and mask != 'false':
                                    # Noncanonical boolean or an independent timer is refused, not dropped.
                                    self.assertIn('Unsupported noncanonical or timed MaskingBrush/Enabled', str(catalog.skipped))
                                else:
                                    self.assertEqual(catalog.skipped, [])
                                    self.assertEqual(len(catalog.brushes), 1)
                                    self.assertNotIn('dual', catalog.brushes[0]['descriptor']['behavior'])

    def test_buildup_masking_is_not_lowered_as_dual(self):
        for engine in ('sketchbrush', 'spraybrush'):
            with self.subTest(engine=engine), tempfile.TemporaryDirectory(dir='/dev/shm') as tmp:
                path = Path(tmp) / 'sample.kpp'
                path.write_bytes(kpp(engine=engine, resources=props('1', 'false', 'true')))
                catalog = convert.Catalog(Path(tmp) / 'out')
                convert_krita(path, catalog)
                self.assertEqual(catalog.skipped, [])
                descriptor = catalog.brushes[0]['descriptor']
                self.assertNotIn('dual', descriptor['behavior'])
                self.assertEqual(descriptor['behavior']['rendering']['accumulation'], 'directOver')
