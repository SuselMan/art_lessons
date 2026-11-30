"""Public Krita import and portable roundtrip for Spray geometry revision 2."""
import base64
import copy
import json
import tempfile
import unittest
from pathlib import Path

from brush_contract import Catalog, finalize_identity
from krita_import import convert_krita
from test_sketch_spray194 import native194, rgba_png
from test_spray_wash133 import authored133
from test_krita_spray import preset as legacy_spray_preset
from spray_wash133 import spray_wash133_scope
from sketch_spray194 import scope194
import convert


class SprayScaleV2Integration(unittest.TestCase):
    def test_public_import_and_portable_catalog_keep_revision_and_complex_scope(self):
        scenarios = {
            'native': ({'Spray/scale': '2', 'Spray/jitterMovement': 'true',
                        'Spray/jitterMoveAmount': '.4', 'Spray/useDensity': 'true',
                        'Spray/coverage': '30'}, {}, 194),
            'wash-image': ({'Spray/scale': '2', 'PaintOpAction': '2',
                            'SprayShape/enabled': 'true', 'SprayShape/shape': '4',
                            'SprayShape/width': '11', 'SprayShape/height': '5',
                            'SprayShape/imageUrl': 'particle.png'},
                           {'particle.png': rgba_png()}, 194),
            'timer': ({'Spray/scale': '2', 'PaintOpSettings/isAirbrushing': 'true',
                       'PaintOpSettings/rate': '30'}, {}, 195),
        }
        for name, (params, resources, root_version) in scenarios.items():
            with self.subTest(name=name), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                raw = native194('spraybrush', params=params)
                source = root / 'own.kpp'
                source.write_bytes(raw)
                catalog = Catalog(root / 'imported')
                convert_krita(source, catalog, resources)
                self.assertEqual(catalog.skipped, [])
                self.assertEqual(len(catalog.brushes), 1)
                record = catalog.brushes[0]
                descriptor = record['descriptor']
                self.assertEqual(descriptor['version'], root_version)
                self.assertEqual(descriptor['spray']['version'], 2)
                self.assertEqual(descriptor['spray']['scale'], 2)
                self.assertEqual(finalize_identity(copy.deepcopy(descriptor), raw)['id'], descriptor['id'])
                historical = copy.deepcopy(descriptor)
                historical['spray']['version'] = 1
                self.assertNotEqual(finalize_identity(historical, raw)['id'], descriptor['id'])
                if name == 'native':
                    self.assertTrue(scope194(descriptor))
                    self.assertEqual(descriptor['spray']['jitter'], .4)
                    self.assertAlmostEqual(descriptor['spray']['density'], .3)
                elif name == 'wash-image':
                    self.assertTrue(scope194(descriptor))
                    self.assertEqual(descriptor['behavior']['rendering']['accumulation'], 'alphaDarken')
                    self.assertTrue(descriptor['spray']['particle']['image'])
                    self.assertTrue(catalog.assets)
                else:
                    self.assertEqual(descriptor['behavior']['timing']['version'], 2)
                    self.assertEqual(descriptor['behavior']['timing']['rate'], 30)
                envelope = {
                    'library': catalog.write(),
                    'assets': {key: base64.b64encode((catalog.output / item['file']).read_bytes()).decode()
                               for key, item in catalog.assets.items()},
                }
                portable = root / 'own.grafetto-brushes.json'
                portable.write_text(json.dumps(envelope))
                reopened = Catalog(root / 'reopened')
                convert.portable_bundle(portable, reopened)
                self.assertEqual(reopened.brushes, catalog.brushes)
                self.assertEqual(reopened.assets, catalog.assets)
                self.assertEqual(reopened.brushes[0]['descriptor']['spray']['version'], 2)

    def test_legacy_wash_adapter_v2_roundtrips_without_losing_its_scope(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            raw, resources, _ = authored133(extra={'Spray/scale': '2'})
            catalog = Catalog(root / 'imported')
            record = legacy_spray_preset(raw, 'own.kpp', catalog, resources)
            descriptor = record['descriptor']
            self.assertEqual(descriptor['version'], 133)
            self.assertEqual(descriptor['spray']['version'], 2)
            self.assertEqual(descriptor['spray']['scale'], 2)
            self.assertTrue(spray_wash133_scope(descriptor))
            self.assertEqual(finalize_identity(copy.deepcopy(descriptor), raw)['id'], descriptor['id'])
            catalog.brushes.append(record)
            envelope = {
                'library': catalog.write(),
                'assets': {key: base64.b64encode((catalog.output / item['file']).read_bytes()).decode()
                           for key, item in catalog.assets.items()},
            }
            portable = root / 'own.grafetto-brushes.json'
            portable.write_text(json.dumps(envelope))
            reopened = Catalog(root / 'reopened')
            convert.portable_bundle(portable, reopened)
            self.assertEqual(reopened.brushes, catalog.brushes)
            self.assertTrue(spray_wash133_scope(reopened.brushes[0]['descriptor']))


if __name__ == '__main__':
    unittest.main()
