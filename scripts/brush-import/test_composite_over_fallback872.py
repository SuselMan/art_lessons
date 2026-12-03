import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

import convert
from krita_composite_over import KRITA_COMPOSITE_IDS, OVER_FALLBACK, rgba8_over_fallback
from krita_import import convert_krita
from native_mask190 import png_preset
from timing195_corpus import TIP


def run(engine, composite, extra=None):
    values = {'CompositeOp': composite, 'PaintOpAction': '1', 'brush_definition': TIP, **(extra or {})}
    root = ET.Element('Preset', name='s', paintopid=engine)
    for key, value in values.items():
        ET.SubElement(root, 'param', name=key).text = value
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / 's.kpp'
        path.write_bytes(png_preset(root))
        catalog = convert.Catalog(Path(tmp) / 'o')
        convert_krita(path, catalog)
        return catalog


class CompositeOverFallback872(unittest.TestCase):
    def test_registry_partition(self):
        # KoCompositeOpRegistry.h declares 148 ids; In/Out/Bumpmap are real RGBA8 ops.
        self.assertEqual(len(KRITA_COMPOSITE_IDS), 148)
        self.assertLessEqual(set(OVER_FALLBACK), KRITA_COMPOSITE_IDS)
        for mode in ('in', 'out', 'bumpmap', 'normal', 'greater', 'dissolve', 'unknown-op'):
            self.assertFalse(rgba8_over_fallback(mode), mode)
        for mode in ('plus', 'dodge_hdr', 'pass through', 'undefined'):
            self.assertTrue(rgba8_over_fallback(mode), mode)

    def test_pixel_unregistered_ids_paint_over_without_unsupported_warning(self):
        for mode in ('plus', 'dodge_hdr', 'nocomposition'):
            with self.subTest(mode=mode):
                brush = run('paintbrush', mode).brushes[0]
                self.assertEqual(brush['descriptor']['behavior']['rendering']['blendMode'], 'normal')
                notes = {n['feature']: n['status'] for n in brush['compatibility']}
                self.assertEqual(notes.get('compositeOverFallback'), 'supported')
                self.assertNotIn('blendMode', notes)

    def test_pixel_registered_ops_keep_their_own_rgba8_composite(self):
        for mode, expected in (('in', 'pixelIn'), ('out', 'pixelOut'), ('bumpmap', 'pixelBumpmap')):
            with self.subTest(mode=mode):
                brush = run('paintbrush', mode).brushes[0]
                rendering = brush['descriptor']['behavior']['rendering']
                self.assertEqual(rendering['blendMode'], expected)
                notes = {n['feature']: n['status'] for n in brush['compatibility']}
                self.assertNotEqual(notes.get('blendMode'), 'unsupported')
                self.assertNotIn('compositeOverFallback', notes)

    def test_native_engine_imports_fallback_and_rejects_real_unimplemented_op(self):
        catalog = run('hairybrush', 'hard_overlay_hdr')
        self.assertFalse(catalog.skipped)
        self.assertIn('compositeOverFallback', [n['feature'] for n in catalog.brushes[0]['compatibility']])
        self.assertNotEqual(run('hairybrush', 'normal').brushes[0]['descriptor']['id'], catalog.brushes[0]['descriptor']['id'])
        rejected = run('hairybrush', 'out')
        self.assertFalse(rejected.brushes)
        self.assertIn('Unsupported Bristle composite: out', rejected.skipped[0]['reasons'][0])


if __name__ == '__main__':
    unittest.main()
