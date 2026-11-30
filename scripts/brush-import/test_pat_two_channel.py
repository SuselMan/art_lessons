"""Two-byte GPAT follows the pinned Krita KoPattern reader."""
import base64
import io
import json
import struct
import tempfile
import unittest
from pathlib import Path

from PIL import Image

from brush_contract import Catalog
from convert import portable_bundle
from test_krita import kpp

from krita_import import convert_krita, raster


def pattern(width, height, pixels):
    return struct.pack('>6I', 25, 1, width, height, 2, 0x47504154) + b'\0' + pixels


class TwoChannelPattern(unittest.TestCase):
    def test_krita_reads_gray_and_alpha_from_first_byte(self):
        # Distinct second bytes distinguish native behavior from standard LA.
        image = raster(pattern(2, 2, bytes([0, 255, 64, 3, 128, 250, 255, 0])), 'own.pat')
        self.assertEqual(image.mode, 'RGBA')
        self.assertEqual(list(image.getdata()), [(0, 0, 0, 0), (64, 64, 64, 64),
                                                (128, 128, 128, 128), (255, 255, 255, 255)])

    def test_kpp_texture_and_portable_match_explicit_krita_rgba(self):
        # Different second bytes prove this exercises Krita's first-byte alpha,
        # not a conventional grayscale+alpha decoder.
        pixels = bytes([0, 255, 64, 3, 128, 250, 255, 0])
        expected = Image.new('RGBA', (2, 2))
        expected.putdata([(v, v, v, v) for v in (0, 64, 128, 255)])
        encoded = io.BytesIO()
        expected.save(encoded, format='PNG')
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            rows = []
            for name, source in (('own.pat', pattern(2, 2, pixels)), ('own.png', encoded.getvalue())):
                params = ('<param name="Texture/Pattern/Enabled">true</param>'
                          '<param name="Texture/Pattern/TexturingMode">0</param>'
                          f'<param name="Texture/Pattern/PatternFileName">{name}</param>')
                path = root / (name + '.kpp')
                path.write_bytes(kpp(resources=params))
                catalog = Catalog(root / (name + '-out'))
                convert_krita(path, catalog, {name: source})
                self.assertEqual(catalog.skipped, [])
                row = catalog.brushes[0]
                self.assertIn('texture', row['descriptor'])
                asset = row['descriptor']['texture']['id']
                rows.append((row['descriptor']['texture'], (catalog.output / catalog.assets[asset]['file']).read_bytes()))
                envelope = {'library': catalog.write(), 'assets': {
                    asset_id: base64.b64encode((catalog.output / data['file']).read_bytes()).decode()
                    for asset_id, data in catalog.assets.items()
                }}
                bundle = root / (name + '.json')
                bundle.write_text(json.dumps(envelope))
                restored = Catalog(root / (name + '-restored'))
                portable_bundle(bundle, restored)
                self.assertEqual(restored.brushes, catalog.brushes)
            self.assertEqual(rows[0], rows[1])

    def test_truncated_and_excess_payload_rejected(self):
        for pixels in (b'\x01', b'\x01\x02\x03'):
            with self.subTest(pixels=pixels), self.assertRaises(ValueError):
                raster(pattern(1, 1, pixels), 'own.pat')
