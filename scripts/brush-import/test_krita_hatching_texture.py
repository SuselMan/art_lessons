"""Profiling test for the confirmed Hatching texture loss (#872).

Krita wires the generic texture into the *dab cache*
(plugins/paintops/libpaintop/kis_brush_based_paintop.cpp, pinned bd6e8d0) and the
Hatching paintop fetches its mask dab from that same cache
(plugins/paintops/hatching/kis_hatching_paintop.cpp), then clips the hatch lines
with it. So the texture modulates the *clip* of the hatching, it is not a
pigment effect, and it is canvas-anchored.

Grafetto currently drops the texture for Hatching: the generic importer builds
`texture` (and a note claiming the alpha-operation parameters and grid are
retained), and krita_hatching.py then deletes the field. These tests pin the
desired contract and are expected to fail until the loss is fixed; remove the
`expectedFailure` markers together with the fix.
"""
import base64
import io
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from PIL import Image
from test_krita import kpp
from brush_contract import Catalog
from krita_import import preset

TEXTURE_PNG = 8


def embedded_texture_params(strength=0.5, mode=0):
    png = io.BytesIO()
    Image.new('L', (TEXTURE_PNG, TEXTURE_PNG), 200).save(png, format='PNG')
    payload = base64.b64encode(png.getvalue()).decode()
    return ('<param name="Texture/Pattern/Enabled">true</param>'
            '<param name="Texture/Pattern/PatternFileName">pattern.png</param>'
            '<param name="Texture/Pattern/Pattern">%s</param>'
            '<param name="Texture/Pattern/TexturingMode">%d</param>'
            '<param name="Texture/Strength/Value">%s</param>' % (payload, mode, strength))


def import_hatching(resources=''):
    data = kpp(engine='hatchingbrush', resources=resources)
    with tempfile.TemporaryDirectory() as folder:
        return preset(data, 'test.kpp', Catalog(Path(folder)), {})


class HatchingTextureTests(unittest.TestCase):
    @unittest.expectedFailure
    def test_hatching_keeps_the_krita_texture(self):
        result = import_hatching(embedded_texture_params(strength=0.5, mode=0))
        descriptor = result['descriptor']
        self.assertIn('texture', descriptor, 'Hatching drops the Krita texture')
        texture = descriptor['texture']
        self.assertEqual(texture['strength'], 0.5)
        self.assertEqual(texture['application']['mode'], 'multiply')
        self.assertEqual(texture['periodPx'], TEXTURE_PNG)
        self.assertEqual(texture['patternSize'], {'width': TEXTURE_PNG, 'height': TEXTURE_PNG})

    @unittest.expectedFailure
    def test_texture_note_never_claims_a_dropped_texture(self):
        result = import_hatching(embedded_texture_params())
        descriptor = result['descriptor']
        notes = [note for note in result['compatibility'] if note['feature'] == 'texture']
        if 'texture' not in descriptor:
            self.fail('Hatching drops the Krita texture but still reports: %s' % notes)

    def test_hatching_without_a_texture_is_unaffected(self):
        result = import_hatching()
        descriptor = result['descriptor']
        self.assertIn('hatching', descriptor)
        self.assertNotIn('texture', descriptor)
        self.assertFalse([note for note in result['compatibility'] if note['feature'] == 'texture'])


if __name__ == '__main__':
    unittest.main()
