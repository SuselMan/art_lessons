"""Two-byte GPAT follows the pinned Krita KoPattern reader."""
import struct
import unittest

from krita_import import raster


def pattern(width, height, pixels):
    return struct.pack('>6I', 25, 1, width, height, 2, 0x47504154) + b'\0' + pixels


class TwoChannelPattern(unittest.TestCase):
    def test_krita_reads_gray_and_alpha_from_first_byte(self):
        # Distinct second bytes distinguish native behavior from standard LA.
        image = raster(pattern(2, 2, bytes([0, 255, 64, 3, 128, 250, 255, 0])), 'own.pat')
        self.assertEqual(image.mode, 'RGBA')
        self.assertEqual(list(image.getdata()), [(0, 0, 0, 0), (64, 64, 64, 64),
                                                (128, 128, 128, 128), (255, 255, 255, 255)])

    def test_truncated_and_excess_payload_rejected(self):
        for pixels in (b'\x01', b'\x01\x02\x03'):
            with self.subTest(pixels=pixels), self.assertRaises(ValueError):
                raster(pattern(1, 1, pixels), 'own.pat')
