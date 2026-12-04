"""Native Sketch/Spray Wash masking: independent GrayA dual, never a silent drop."""
import copy
import tempfile
import unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset
from native_mask190 import MODES
from sketch_spray194 import scope194, validate194_portable
from test_sketch_spray194 import native194, rgba_png, check_portable
import convert

CHILD = '<Brush type="auto_brush"><MaskGenerator type="circle" diameter="16" ratio="1"/></Brush>'


def masked(engine, params=None, tip=CHILD, resources=None):
    values = {'PaintOpAction': '2', 'MaskingBrush/Enabled': 'true', 'MaskingBrush/Preset/brush_definition': tip}
    values.update(params or {})
    return native194(engine, params=values), resources or {}


class SketchSpray194MaskTests(unittest.TestCase):
    def test_both_families_lower_independent_gray_a_dual_with_wash(self):
        with tempfile.TemporaryDirectory() as tmp:
            for engine in ('sketchbrush', 'spraybrush'):
                with self.subTest(engine=engine):
                    root = Path(tmp) / engine
                    c = Catalog(root / 'out')
                    raw, resources = masked(engine)
                    r = preset(raw, 'Own194.kpp', c, resources)
                    d = r['descriptor']
                    self.assertEqual(d['version'], 194)
                    self.assertEqual(d['behavior']['rendering']['accumulation'], 'alphaDarken')
                    dual = d['behavior']['dual']
                    self.assertEqual(dual['sampling'], 'independent')
                    self.assertEqual(dual['blendMode'], 'multiply')
                    child = dual['brush']
                    self.assertEqual(child['version'], 190)
                    self.assertEqual(child['model'], 'stamp')
                    self.assertNotEqual(child['id'], d['id'])
                    self.assertTrue(scope194(d))
                    self.assertTrue(any(n['feature'] == 'maskingBrush194' and n['status'] == 'supported' for n in r['compatibility']))
                    check_portable(root, c, r)

    def test_all_ten_native_mask_composites_and_master_size(self):
        with tempfile.TemporaryDirectory() as tmp:
            for mode, target in MODES.items():
                with self.subTest(mode=mode):
                    root = Path(tmp) / mode
                    c = Catalog(root / 'out')
                    raw, resources = masked('sketchbrush', {'MaskingBrush/MaskingCompositeOp': mode, 'MaskingBrush/MasterSizeCoeff': '2'})
                    d = preset(raw, 'Own194.kpp', c, resources)['descriptor']
                    self.assertEqual(d['behavior']['dual']['blendMode'], target)
                    self.assertTrue(scope194(d))
            # Absolute child size becomes a resource sizePolicy, not a scaled curve.
            root = Path(tmp) / 'absolute'
            c = Catalog(root / 'out')
            raw, resources = masked('spraybrush', {'MaskingBrush/UseMasterSize': 'false', 'MaskingBrush/Preset/SizeValue': '30'})
            d = preset(raw, 'Own194.kpp', c, resources)['descriptor']
            self.assertEqual(d['behavior']['dual']['sizePolicy'], {'kind': 'resource', 'diameter': 16.0})
            self.assertTrue(scope194(d))

    def test_bitmap_gradient_and_text_children_keep_their_resources(self):
        with tempfile.TemporaryDirectory() as tmp:
            for app, marker in ((1, 'planes'), (3, 'gradient')):
                with self.subTest(app=app):
                    root = Path(tmp) / str(app)
                    c = Catalog(root / 'out')
                    tip = '<Brush type="png_brush" filename="tip.png" brushApplication="%d" spacing=".1"/>' % app
                    raw, resources = masked('sketchbrush', tip=tip, resources={'tip.png': rgba_png()})
                    d = preset(raw, 'Own194.kpp', c, resources)['descriptor']
                    child = d['behavior']['dual']['brush']
                    self.assertIn(marker, child['tip'].get('color', {}))
                    self.assertTrue(scope194(d))
                    check_portable(root, c, d and preset(raw, 'Own194.kpp', Catalog(root / 'out2'), resources))
            root = Path(tmp) / 'text'
            c = Catalog(root / 'out')
            tip = '<Brush type="kis_text_brush" text="AB" pipe="true" font="DejaVu Sans,12,-1,5,50,0,0,0,0,0" spacing=".1"/>'
            raw, resources = masked('spraybrush', tip=tip)
            r = preset(raw, 'Own194.kpp', c, resources)
            self.assertTrue(scope194(r['descriptor']))
            self.assertTrue(any(n['feature'] == 'masking.nativeText194' for n in r['compatibility']))
            check_portable(root, c, r)

    def test_buildup_never_paints_the_child(self):
        with tempfile.TemporaryDirectory() as tmp:
            for engine in ('sketchbrush', 'spraybrush'):
                with self.subTest(engine=engine):
                    root = Path(tmp) / engine
                    c = Catalog(root / 'out')
                    raw, resources = masked(engine, {'PaintOpAction': '1'})
                    r = preset(raw, 'Own194.kpp', c, resources)
                    d = r['descriptor']
                    self.assertNotIn('dual', d['behavior'])
                    self.assertEqual(d['behavior']['rendering']['accumulation'], 'directOver')
                    self.assertTrue(any(n['feature'] == 'ignoredNative194' and 'MaskingBrush/Enabled' in n['detail'] for n in r['compatibility']))

    def test_whole_scope_rejects_broken_or_smuggled_dual(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            c = Catalog(root / 'out')
            raw, resources = masked('sketchbrush')
            d = preset(raw, 'Own194.kpp', c, resources)['descriptor']
            sizes = {a: v['size'] for a, v in c.assets.items()}
            self.assertTrue(scope194(d))
            mutations = [
                lambda b: b['behavior']['rendering'].update(accumulation='directOver'),
                lambda b: b['behavior']['dual'].update(sampling='inline'),
                lambda b: b['behavior']['dual'].update(blendMode='normal'),
                lambda b: b['behavior']['dual'].update(extra=1),
                lambda b: b['behavior']['dual']['brush'].update(version=194),
                lambda b: b['behavior']['dual']['brush']['behavior'].update(dual={}),
                lambda b: b['behavior']['dual'].update(sizePolicy={'kind': 'resource', 'diameter': 0.001}),
                lambda b: b['behavior'].update(timing={'version': 1, 'rate': 20, 'ignoreDistanceSpacing': False}),
            ]
            for mutate in mutations:
                bad = copy.deepcopy(d)
                mutate(bad)
                self.assertFalse(scope194(bad))
                with self.assertRaises(ValueError):
                    validate194_portable(bad, sizes, convert.validate_portable_profile, convert.validate_portable_dynamics)

    def test_identity_is_stable_and_child_differs_from_unmasked(self):
        with tempfile.TemporaryDirectory() as tmp:
            c1 = Catalog(Path(tmp) / 'a')
            c2 = Catalog(Path(tmp) / 'b')
            raw, resources = masked('sketchbrush')
            d1 = preset(raw, 'Own194.kpp', c1, resources)['descriptor']
            d2 = preset(raw, 'Own194.kpp', c2, resources)['descriptor']
            self.assertEqual(d1, d2)
            plain = Catalog(Path(tmp) / 'c')
            unmasked = preset(native194('sketchbrush', params={'PaintOpAction': '2'}), 'Own194.kpp', plain, {})['descriptor']
            self.assertNotEqual(d1['id'], unmasked['id'])


if __name__ == '__main__':
    unittest.main()
