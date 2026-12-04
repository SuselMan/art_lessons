import tempfile
import unittest
from pathlib import Path

from convert import Catalog
from krita_import import preset
from test_mask_enabled_boolean_guard import pixel


def imported(action, mask):
    with tempfile.TemporaryDirectory() as tmp:
        return preset(pixel(action=action, mask=mask), 'mask.kpp', Catalog(Path(tmp)), {})['descriptor']


def without_id(descriptor):
    return {key: value for key, value in descriptor.items() if key != 'id'}


class PixelBuildUpMask872(unittest.TestCase):
    # Krita creates the masking renderer only for indirect (Wash) painting.
    def test_buildup_ignores_masking_brush(self):
        for action in ('1', None):
            with self.subTest(action=action):
                masked = imported(action, 'true')
                self.assertNotIn('dual', masked['behavior'])
                self.assertEqual(without_id(masked), without_id(imported(action, None)))

    def test_wash_keeps_masking_brush(self):
        self.assertIn('dual', imported('2', 'true')['behavior'])


if __name__ == '__main__':
    unittest.main()
