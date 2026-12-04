"""#872 texture mode/parameter mechanisms against KisTextureOption (Krita bd6e8d0)."""
import tempfile
import unittest
from pathlib import Path
from test_krita import kpp
from test_pattern_bundle_bmp872 import bundle, raster


def convert(engine, extra, mode='normal'):
    resources = ('<param name="Texture/Pattern/Enabled">true</param>'
                 '<param name="Texture/Pattern/PatternFileName">own.png</param>' + extra)
    with tempfile.TemporaryDirectory() as tmp:
        result = bundle(Path(tmp), [('paintoppresets/a.kpp', kpp(engine=engine, mode=mode, resources=resources)),
                                    ('patterns/own.png', raster('PNG'))])
    if result.skipped:
        raise AssertionError(result.skipped[0]['reasons'])
    return result.brushes[0]


def mode(value):
    return '<param name="Texture/Pattern/TexturingMode">%d</param>' % value


class TextureModes872(unittest.TestCase):
    def test_undefined_mode_is_native_noop_for_brush_based_ops(self):
        # KisTextureProperties::apply: no case for the raw getInt value, so
        # the switch's default return leaves the dab unchanged.
        for engine in ('paintbrush', 'colorsmudge', 'hatchingbrush', 'tangentnormal'):
            for raw in (16, -1):
                with self.subTest(engine=engine, raw=raw):
                    brush = convert(engine, mode(raw))
                    self.assertNotIn('texture', brush['descriptor'])
                    note = next(n for n in brush['compatibility'] if n['feature'] == 'textureApplication')
                    self.assertEqual(note['status'], 'supported')

    def test_unvalidated_tone_and_cutoff_values_import(self):
        # KisTextureOptionData::read has no range checks.
        for extra in ('<param name="Texture/Pattern/Brightness">2</param>',
                      '<param name="Texture/Pattern/Contrast">-1</param>',
                      '<param name="Texture/Pattern/NeutralPoint">1.5</param>',
                      '<param name="Texture/Pattern/CutoffPolicy">3</param>',
                      '<param name="Texture/Pattern/CutoffPolicy">1</param><param name="Texture/Pattern/CutoffRight">300</param>'):
            with self.subTest(extra=extra):
                self.assertEqual(convert('paintbrush', extra)['descriptor']['texture']['application']['mode'], 'multiply')

    def test_hatching_height_modes_use_extended_alpha_scopes(self):
        names = {12: 'height', 13: 'linearHeight', 14: 'heightPhotoshop', 15: 'linearHeightPhotoshop'}
        for raw, name in names.items():
            with self.subTest(raw=raw):
                d = convert('hatchingbrush', mode(raw))['descriptor']
                self.assertEqual((d['version'], d['texture']['application']['mode']), (222, name))
                d = convert('hatchingbrush', mode(raw) + '<param name="Texture/Pattern/AutoInvertOnErase">true</param>')['descriptor']
                self.assertEqual(d['version'], 275)
                self.assertIn('eraseId', d['texture'])
                d = convert('hatchingbrush', mode(raw) + '<param name="PaintOpAction">2</param>')['descriptor']
                self.assertEqual((d['version'], d['texture']['application']['mode']), (267, name))

    def test_filter_erase_folds_auto_invert_into_pattern(self):
        # FilterOp is brush-based: fillProperties XORs Invert with
        # AutoInvertOnErase when the effective composite is COMPOSITE_ERASE.
        base = '<param name="Filter/id">invert</param><param name="EraserMode">true</param>'
        auto = convert('filter', base + '<param name="Texture/Pattern/AutoInvertOnErase">true</param>', mode='copy')
        inverted = convert('filter', base + '<param name="Texture/Pattern/Invert">true</param>', mode='copy')
        plain = convert('filter', base, mode='copy')
        both = convert('filter', base + '<param name="Texture/Pattern/Invert">true</param>'
                       '<param name="Texture/Pattern/AutoInvertOnErase">true</param>', mode='copy')
        texture = lambda brush: brush['descriptor']['texture']['id']
        self.assertEqual(texture(auto), texture(inverted))
        self.assertNotEqual(texture(auto), texture(plain))
        self.assertEqual(texture(both), texture(plain))
        painting = convert('filter', '<param name="Filter/id">invert</param>'
                           '<param name="Texture/Pattern/AutoInvertOnErase">true</param>', mode='copy')
        self.assertEqual(texture(painting), texture(plain))


if __name__ == '__main__':
    unittest.main()
