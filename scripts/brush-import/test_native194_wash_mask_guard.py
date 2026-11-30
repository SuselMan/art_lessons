"""Wash masking is lowered as an independent dual; Qt booleans and the parent host clock are preserved."""
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile
import convert
from krita_import import convert_krita
from sketch_spray194 import scope194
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
                                if action in ('2', None) and mask != 'false':
                                    self.assertEqual(catalog.skipped, [])
                                    self.assertEqual(len(catalog.brushes), 1)
                                    descriptor = catalog.brushes[0]['descriptor']
                                    dual = descriptor['behavior'].get('dual')
                                    self.assertIsNotNone(dual)
                                    self.assertEqual(dual['sampling'], 'independent')
                                    self.assertEqual(dual['brush']['version'], 190)
                                    self.assertEqual(descriptor['behavior']['rendering']['accumulation'], 'alphaDarken')
                                    self.assertEqual(descriptor['version'], 195 if timer=='true' else 194)
                                    self.assertTrue(scope194(descriptor,clock195=timer=='true'))
                                    self.assertNotIn('timing',dual['brush']['behavior'])
                                else:
                                    self.assertEqual(catalog.skipped, [])
                                    self.assertEqual(len(catalog.brushes), 1)
                                    behavior = catalog.brushes[0]['descriptor']['behavior']
                                    self.assertNotIn('dual', behavior)
                                    self.assertEqual(behavior['rendering']['accumulation'], 'directOver' if action == '1' else 'alphaDarken')

    def test_last_mask_properties_own_their_type_and_child(self):
        import base64
        child=base64.b64encode(CHILD.encode()).decode()
        props_xml=('<param name="MaskingBrush/Enabled" type="bytearray">invalid!</param>'
                   '<param name="MaskingBrush/Enabled" type="bytearray">bm8=</param>'
                   '<param name="PaintOpAction" type="bytearray">Mg==</param>'
                   '<param name="MaskingBrush/Preset/brush_definition">broken</param>'
                   f'<param name="MaskingBrush/Preset/brush_definition" type="bytearray">{child}</param>'
                   '<param name="AirbrushOption/isAirbrushing">true</param>')
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'mask.kpp'
            path.write_bytes(kpp(engine='sketchbrush',resources=props_xml))
            catalog=convert.Catalog(Path(tmp)/'out')
            convert_krita(path,catalog)
            self.assertEqual(catalog.skipped,[])
            d=catalog.brushes[0]['descriptor']
            self.assertEqual(d['version'],194)
            self.assertEqual(d['behavior']['dual']['brush']['version'],190)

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
