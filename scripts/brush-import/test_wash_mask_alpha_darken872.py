import tempfile
import unittest

from test_independent_mask190 import native


class WashMaskAlphaDarken872(unittest.TestCase):
    # Krita paints the mask with its own Alpha Darken painter, ignoring the child PaintOpAction.
    def test_child_accumulates_with_alpha_darken(self):
        for action in (None, "1", "2"):
            patch = {} if action is None else {"MaskingBrush/Preset/PaintOpAction": action}
            with self.subTest(action=action), tempfile.TemporaryDirectory() as tmp:
                _, catalog = native(tmp, patch)
                root = catalog.brushes[0]["descriptor"]
                child = root["behavior"]["dual"]["brush"]
                self.assertEqual(child["behavior"]["rendering"]["accumulation"], "alphaDarken")


if __name__ == "__main__":
    unittest.main()
