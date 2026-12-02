"""The native Deform width is diameter; height is diameter times aspect."""
import tempfile
import unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp


class DeformNativeAspect(unittest.TestCase):
    def test_full_ui_range_preserves_aspect_and_diameter(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for aspect in (.01, .5, 1, 1.5, 2):
                with self.subTest(aspect=aspect):
                    path = root / (str(aspect) + '.kpp')
                    path.write_bytes(kpp(engine='deformbrush', resources='<param name="Brush/diameter">40</param><param name="Brush/aspect">' + str(aspect) + '</param>'))
                    catalog = Catalog(root / ('out-' + str(aspect)))
                    convert_krita(path, catalog)
                    self.assertEqual(catalog.skipped, [])
                    brush = catalog.brushes[0]
                    self.assertEqual(brush['descriptor']['deform'].get('nativeAspect', 1), aspect)
                    self.assertEqual(brush['descriptor']['tip']['aspect'], 1)
                    self.assertEqual(brush['sourceDefaults']['sizePx'], 40)

    def test_old_data_and_timed_public_scopes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for timed in (False, True):
                options = '<param name="Brush/aspect">1.5</param><param name="Deform/useOldData">true</param>'
                if timed:
                    options += '<param name="PaintOpSettings/isAirbrushing">true</param>'
                path = root / (str(timed) + '.kpp')
                path.write_bytes(kpp(engine='deformbrush', resources=options))
                catalog = Catalog(root / ('out-' + str(timed)))
                convert_krita(path, catalog)
                self.assertEqual(catalog.skipped, [])
                self.assertEqual(catalog.brushes[0]['descriptor']['deform']['nativeAspect'], 1.5)

    def test_static_rotation_is_converted_from_degrees(self):
        import math
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for angle in (30, -30):
                options = '<param name="Brush/aspect">1.5</param><param name="Brush/rotation">' + str(angle) + '</param>'
                path = root / (str(angle) + '.kpp')
                path.write_bytes(kpp(engine='deformbrush', resources=options))
                catalog = Catalog(root / ('out-' + str(angle)))
                convert_krita(path, catalog)
                self.assertEqual(catalog.skipped, [])
                self.assertAlmostEqual(catalog.brushes[0]['descriptor']['tip']['angle'], -math.radians(angle))

    def test_checked_rotation_records_nonzero_static_base(self):
        import math
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            options = '<param name="Brush/rotation">30</param><param name="PressureRotation">true</param><param name="RotationUseCurve">true</param><param name="RotationSensor">&lt;params id="pressure"/&gt;</param>'
            path = root / 'rotation.kpp'
            path.write_bytes(kpp(engine='deformbrush', resources=options))
            catalog = Catalog(root / 'out')
            convert_krita(path, catalog)
            self.assertEqual(catalog.skipped, [])
            brush = catalog.brushes[0]['descriptor']
            self.assertAlmostEqual(brush['deform']['rotationBase'], -math.pi / 6)

    def test_checked_rotation_keeps_additive_and_absolute_sensors(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for sensor, control in (('drawingangle', None), ('ascension', 'tiltDirection'), ('fuzzy', 'random')):
                with self.subTest(sensor=sensor):
                    options = ('<param name="PressureRotation">true</param>'
                               '<param name="RotationUseCurve">true</param>'
                               '<param name="RotationSensor">&lt;params id="' + sensor +
                               '" fanCornersEnabled="true"/&gt;</param>')
                    path = root / (sensor + '.kpp')
                    path.write_bytes(kpp(engine='deformbrush', resources=options))
                    catalog = Catalog(root / ('out-' + sensor))
                    convert_krita(path, catalog)
                    self.assertEqual(catalog.skipped, [])
                    behavior = catalog.brushes[0]['descriptor']['behavior']
                    composition = behavior['rotation']['composition']
                    if control is None:
                        self.assertIn('absolute', composition)
                        self.assertEqual(behavior['strokeInput'], {'version': 1, 'initialDirection': 'cursorHistory'})
                    else:
                        self.assertEqual(composition['additive'][0]['control'], control)

    def test_checked_rotation_without_curve_retains_native_constant(self):
        import math
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            options = '<param name="Brush/rotation">30</param><param name="PressureRotation">true</param><param name="RotationUseCurve">false</param>'
            path = root / 'constant.kpp'
            path.write_bytes(kpp(engine='deformbrush', resources=options))
            catalog = Catalog(root / 'out')
            convert_krita(path, catalog)
            self.assertEqual(catalog.skipped, [])
            brush = catalog.brushes[0]['descriptor']
            self.assertAlmostEqual(brush['deform']['rotationBase'], -math.pi / 6)
            self.assertIs(brush['deform']['rotationConstant'], True)
            self.assertAlmostEqual(math.cos(brush['tip']['angle'] - brush['deform']['rotationBase']), -1)

    def test_portable_dynamic_rotation_base_must_match_tip_angle(self):
        import math
        from canonical_effect_scopes import validate_canonical_effect_scopes
        base = -math.pi / 6
        descriptor = {'deform': {'rotationBase': base}, 'tip': {'angle': base},
                      'behavior': {'rotation': {'follow': 0, 'random': 'none',
                                   'composition': {'strength': 1, 'additive': [], 'scaling': [{'control': 'pressure'}]}}}}
        validate_canonical_effect_scopes(descriptor)
        descriptor['tip']['angle'] = base + 2 * math.pi
        validate_canonical_effect_scopes(descriptor)
        for angle in (base + .1, base - math.pi, base + 1):
            with self.subTest(angle=angle), self.assertRaisesRegex(ValueError, 'does not match'):
                descriptor['tip']['angle'] = angle
                validate_canonical_effect_scopes(descriptor)
