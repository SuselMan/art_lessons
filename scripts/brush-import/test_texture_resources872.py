"""#872: Krita texture pattern MD5 lookup and Qt base64 decoding."""
import base64, hashlib, tempfile, unittest
from pathlib import Path
from texture_qt872 import qt_from_base64
from test_pattern_bundle_bmp872 import raster, preset_file, bundle


def texture_bytes(c):
    asset = c.brushes[0]['descriptor']['texture']['id']
    return (c.output / c.assets[asset]['file']).read_bytes()


class TextureResources872(unittest.TestCase):
    def test_md5_base64_is_decoded_like_qt(self):
        raw = hashlib.md5(b'x').digest()
        text = base64.b64encode(raw).decode()
        self.assertEqual(qt_from_base64(text.rstrip('=')), raw)
        self.assertEqual(qt_from_base64(' ' + text[:5] + '!\n' + text[5:]), raw)

    def test_md5_checksum_lookup_is_case_sensitive(self):
        good = raster('PNG'); wrong = raster('PNG', (255,) * 6)
        digest = hashlib.md5(good).hexdigest()
        results = []
        with tempfile.TemporaryDirectory() as tmp:
            for i, checksum in enumerate((digest, digest.upper())):
                root = Path(tmp) / str(i); root.mkdir()
                extra = '<param name="Texture/Pattern/PatternMD5Sum">' + checksum + '</param>'
                c = bundle(root, [('paintoppresets/a.kpp', preset_file('own.png', extra)),
                                  ('patterns/own.png', wrong), ('patterns/renamed.png', good)])
                self.assertEqual(c.skipped, [])
                results.append(texture_bytes(c))
        # Uppercase finds no resource by md5 and falls back to the filename.
        self.assertNotEqual(results[0], results[1])

    def test_unpadded_md5_base64_selects_by_checksum(self):
        good = raster('PNG'); wrong = raster('PNG', (255,) * 6)
        encoded = base64.b64encode(hashlib.md5(good).digest()).decode().rstrip('=')
        with tempfile.TemporaryDirectory() as tmp:
            extra = '<param name="Texture/Pattern/PatternMD5">' + encoded + '</param>'
            c = bundle(Path(tmp), [('paintoppresets/a.kpp', preset_file('own.png', extra)),
                                   ('patterns/own.png', wrong), ('patterns/renamed.png', good)])
            self.assertEqual(c.skipped, [])
            self.assertEqual(texture_bytes(c)[:6], bytes([0, 64, 128, 0, 192, 255]))


if __name__ == '__main__':
    unittest.main()
