"""Regression test for the Hatching texture (#872).

Krita wires the generic texture into the *dab cache*
(plugins/paintops/libpaintop/kis_brush_based_paintop.cpp, pinned bd6e8d0) and the
Hatching paintop fetches its mask dab from that same cache
(plugins/paintops/hatching/kis_hatching_paintop.cpp), then clips the hatch lines
with it. So the texture modulates the *clip* of the hatching, it is not a
pigment effect, and it is canvas-anchored.

Grafetto used to drop the texture for Hatching: the generic importer built
`texture` (and a note claiming the alpha-operation parameters and grid were
retained), and krita_hatching.py then deleted the field. These tests pin the
fixed contract: the texture survives, the note never claims a dropped texture,
the modes the engine does not implement are refused explicitly, and the
compatibility status stays `approximate` — no native Krita dab and no GPU-side
comparison was run, so a native-equivalence claim would be unjustified.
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


def embedded_texture_params(strength=0.5, mode=0, checked=True, auto_invert=False):
    png = io.BytesIO()
    Image.new('L', (TEXTURE_PNG, TEXTURE_PNG), 200).save(png, format='PNG')
    payload = base64.b64encode(png.getvalue()).decode()
    # 'PressureTexture/Strength/' is the native strength option checkbox: an
    # unchecked KisStrengthOption returns 1 before reading value or sensors.
    strength_option = '<param name="PressureTexture/Strength/">true</param>' if checked else ''
    invert = '<param name="Texture/Pattern/AutoInvertOnErase">true</param>' if auto_invert else ''
    return ('<param name="Texture/Pattern/Enabled">true</param>'
            '<param name="Texture/Pattern/PatternFileName">pattern.png</param>'
            '<param name="Texture/Pattern/Pattern">%s</param>'
            '<param name="Texture/Pattern/TexturingMode">%d</param>'
            '<param name="Texture/Strength/Value">%s</param>'
            '%s%s' % (payload, mode, strength, strength_option, invert))


def import_hatching(resources=''):
    data = kpp(engine='hatchingbrush', resources=resources)
    with tempfile.TemporaryDirectory() as folder:
        return preset(data, 'test.kpp', Catalog(Path(folder)), {})


class HatchingTextureTests(unittest.TestCase):
    def test_hatching_keeps_the_krita_texture(self):
        result = import_hatching(embedded_texture_params(strength=0.5, mode=0))
        descriptor = result['descriptor']
        self.assertIn('texture', descriptor, 'Hatching drops the Krita texture')
        texture = descriptor['texture']
        self.assertEqual(texture['strength'], 0.5)
        self.assertEqual(texture['application']['mode'], 'multiply')
        self.assertEqual(texture['periodPx'], TEXTURE_PNG)
        self.assertEqual(texture['patternSize'], {'width': TEXTURE_PNG, 'height': TEXTURE_PNG})
        self.assertNotIn('material', texture)
        self.assertNotIn('eraseId', texture)

    def test_texture_note_never_claims_a_dropped_texture(self):
        result = import_hatching(embedded_texture_params())
        descriptor = result['descriptor']
        notes = [note for note in result['compatibility'] if note['feature'] == 'texture']
        if 'texture' not in descriptor:
            self.fail('Hatching drops the Krita texture but still reports: %s' % notes)

    def test_hatching_texture_reports_the_clip_semantics(self):
        result = import_hatching(embedded_texture_params())
        notes = [note for note in result['compatibility'] if note['feature'] == 'hatchingTexture']
        self.assertEqual(len(notes), 1)
        self.assertIn('clip', notes[0]['detail'])

    def test_hatching_texture_compatibility_is_approximate_not_supported(self):
        """No native Krita dab and no GPU-side comparison was run, so the note
        must not claim 'supported' (reviewed: the status was unjustified)."""
        result = import_hatching(embedded_texture_params())
        notes = [note for note in result['compatibility'] if note['feature'] == 'hatchingTexture']
        self.assertEqual(len(notes), 1)
        self.assertEqual(notes[0]['status'], 'approximate')
        self.assertNotEqual(notes[0]['status'], 'supported')

    def test_hatching_texture_note_states_its_unverified_boundary(self):
        """The detail must name what was not compared, so the report cannot be
        read as a native-equivalence claim."""
        result = import_hatching(embedded_texture_params())
        notes = [note for note in result['compatibility'] if note['feature'] == 'hatchingTexture']
        detail = notes[0]['detail'].lower()
        self.assertIn('may differ from krita', detail)
        self.assertIn('filtering', detail)
        self.assertNotIn('phase and strength retained', detail)

    def test_subtract_texture_mode_is_kept(self):
        result = import_hatching(embedded_texture_params(mode=1))
        texture = result['descriptor']['texture']
        self.assertEqual(texture['application']['mode'], 'subtract')

    def test_unchecked_native_strength_option_keeps_the_full_strength(self):
        result = import_hatching(embedded_texture_params(strength=0.5, checked=False))
        texture = result['descriptor']['texture']
        self.assertEqual(texture['strength'], 1)

    def test_height_texture_modes_are_retained(self):
        for raw, mode in ((12, 'height'), (13, 'linearHeight'), (14, 'heightPhotoshop'), (15, 'linearHeightPhotoshop')):
            with self.subTest(mode=mode):
                descriptor = import_hatching(embedded_texture_params(mode=raw))['descriptor']
                self.assertEqual(descriptor['version'], 222)
                self.assertEqual(descriptor['texture']['application']['mode'], mode)

    def test_texture_erase_inversion_selects_paired_erase_texture(self):
        # 00777bf92: AutoInvertOnErase is honored with a paired erase pattern.
        d = import_hatching(embedded_texture_params(auto_invert=True))['descriptor']
        self.assertEqual(d['version'], 275)
        self.assertNotEqual(d['texture']['id'], d['texture']['eraseId'])
        self.assertNotEqual(d['behavior'].get('erase'), True)
        height = import_hatching(embedded_texture_params(mode=12, auto_invert=True))['descriptor']
        self.assertEqual(height['version'], 275)
        self.assertEqual(height['texture']['application']['mode'], 'height')
        self.assertNotEqual(height['texture']['id'], height['texture']['eraseId'])

    def test_hatching_without_a_texture_is_unaffected(self):
        result = import_hatching()
        descriptor = result['descriptor']
        self.assertIn('hatching', descriptor)
        self.assertNotIn('texture', descriptor)
        self.assertFalse([note for note in result['compatibility'] if note['feature'] == 'texture'])
        self.assertFalse([note for note in result['compatibility'] if note['feature'] == 'hatchingTexture'])


    def test_extended_texture_modes_keep_hatching_clip(self):
        for raw,mode in [(4,'darken'),(5,'overlay'),(6,'colorDodge'),(7,'colorBurn'),(8,'linearDodge'),(9,'linearBurn'),(10,'hardMixPhotoshop'),(11,'hardMixSofterPhotoshop')]:
            with self.subTest(mode=mode):
                result=import_hatching(embedded_texture_params(mode=raw));d=result['descriptor']
                self.assertEqual(d['version'],222);self.assertEqual(d['texture']['application']['mode'],mode)
                self.assertEqual([n['status'] for n in result['compatibility'] if n['feature']=='hatchingTexture'],['approximate'])


if __name__ == '__main__':
    unittest.main()
