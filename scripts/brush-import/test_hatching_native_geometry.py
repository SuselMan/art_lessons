import unittest
from hatching_native_geometry import auto_geometry


class HatchingNativeGeometryTest(unittest.TestCase):
    def test_constructor_truncates_axes_before_applying_legacy_scale(self):
        self.assertEqual(auto_geometry(7.9, .5, 2, 2),
                         {'version': 1, 'width': 7, 'height': 3, 'brushScale': 2})
        self.assertEqual(auto_geometry(.7, .5, 2, 1),
                         {'version': 1, 'width': 1, 'height': 1, 'brushScale': 1})

    def test_unproved_shapes_do_not_receive_a_geometry(self):
        for args in [(8, .5, 3, 1), (8, 0, 2, 1), (float('nan'), 1, 2, 1)]:
            with self.assertRaises(ValueError):
                auto_geometry(*args)
