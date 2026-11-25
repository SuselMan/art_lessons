"""Synthetic Pixel KPP; compare the public import with existing erase composite."""
import tempfile
import unittest
from pathlib import Path

import convert
from krita_import import convert_krita
from test_krita import kpp


class PixelEraserModeTest(unittest.TestCase):
    def imported(self, directory, mode, extra):
        path=Path(directory)/(mode+'.kpp')
        path.write_bytes(kpp(mode=mode,resources=extra))
        catalog=convert.Catalog(Path(directory)/('out-'+mode))
        convert_krita(path,catalog)
        return catalog

    def test_flag_takes_priority_over_native_composite(self):
        for composite in ('normal','multiply','greater','not_a_mode'):
            with self.subTest(composite=composite),tempfile.TemporaryDirectory() as tmp:
                actual=self.imported(tmp,composite,'<param name="EraserMode">true</param>')
                reference=self.imported(tmp,'erase','')
                self.assertEqual(actual.skipped,[]);self.assertEqual(reference.skipped,[])
                a=actual.brushes[0]['descriptor'].copy();b=reference.brushes[0]['descriptor'].copy()
                a.pop('id');b.pop('id');self.assertEqual(a,b)
                self.assertTrue(a['behavior']['erase'])
                self.assertFalse(any(n['feature']=='blendMode' and n['status']=='unsupported' for n in actual.brushes[0]['compatibility']))

    def test_unimplemented_mask_timer_and_noncanonical_flag_are_rejected(self):
        for extra in ('<param name="EraserMode">true</param><param name="MaskingBrush/Enabled">true</param>',
                      '<param name="EraserMode">true</param><param name="PaintOpSettings/isAirbrushing">true</param>',
                      '<param name="EraserMode">yes</param>'):
            with self.subTest(extra=extra),tempfile.TemporaryDirectory() as tmp:
                result=self.imported(tmp,'normal',extra)
                self.assertEqual(result.brushes,[]);self.assertTrue(result.skipped)

    def test_auto_invert_texture_matches_existing_erase_path(self):
        from test_krita_texture_import import TextureImportTests
        fixture=TextureImportTests()
        common={'Texture/Pattern/AutoInvertOnErase':'true','Texture/Pattern/TexturingMode':'1'}
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp)/'a').mkdir();(Path(tmp)/'b').mkdir()
            a,ta,_,_=fixture.imported(str(Path(tmp)/'a'),{**common,'EraserMode':'true'})
            b,tb,_,_=fixture.imported(str(Path(tmp)/'b'),{**common,'Krita/erase':'true'})
            self.assertTrue(a['descriptor']['behavior']['erase'])
            self.assertEqual(ta,tb);self.assertIn('eraseId',ta)
