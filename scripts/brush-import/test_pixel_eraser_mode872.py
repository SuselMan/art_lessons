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

    def test_mask_and_noncanonical_timer_are_rejected(self):
        for extra in ('<param name="PaintOpAction">2</param><param name="EraserMode">true</param><param name="MaskingBrush/Enabled">true</param>',
                      '<param name="EraserMode">true</param><param name="AirbrushOption/isAirbrushing">true</param>'):
            with self.subTest(extra=extra),tempfile.TemporaryDirectory() as tmp:
                result=self.imported(tmp,'normal',extra)
                self.assertEqual(result.brushes,[]);self.assertTrue(result.skipped)

    def test_eraser_uses_native_pixel_airbrush_timer(self):
        for flag in ('<param name="PaintOpSettings/isAirbrushing">true</param>',
                     '<param name="PaintOpSettings/isAirbrushing" type="bytearray">dHJ1ZQ==</param>'):
            with self.subTest(flag=flag),tempfile.TemporaryDirectory() as tmp:
                result=self.imported(tmp,'multiply','<param name="EraserMode">true</param>'+flag+
                                     '<param name="PaintOpSettings/rate">31</param>')
                self.assertEqual(result.skipped,[])
                descriptor=result.brushes[0]['descriptor']
                self.assertEqual(descriptor['version'],195)
                self.assertTrue(descriptor['behavior']['erase'])
                self.assertEqual(descriptor['behavior']['timing']['rate'],31)
                self.assertEqual(descriptor['behavior']['timing']['hostRate'],31)

    def test_native_wash_eraser_combines_independent_mask_before_final_erase(self):
        from test_independent_mask190 import native
        for timer,version in (({},190),({'PaintOpSettings/isAirbrushing':'true'},195)):
            with self.subTest(version=version),tempfile.TemporaryDirectory() as tmp:
                _,catalog=native(tmp,{'EraserMode':'true','PaintOpAction':'2',
                                      'MaskingBrush/Preset/EraserMode':'true',**timer})
                self.assertEqual(catalog.skipped,[])
                descriptor=catalog.brushes[0]['descriptor']
                self.assertEqual(descriptor['version'],version)
                root=descriptor['behavior']
                self.assertTrue(root['erase'])
                self.assertEqual(root['rendering']['accumulation'],'alphaDarken')
                self.assertEqual(root['dual']['sampling'],'independent')
                child=root['dual']['brush']['behavior']
                self.assertFalse(child.get('erase',False))
                self.assertEqual(child['rendering']['accumulation'],'alphaDarken')

    def test_native_qvariant_encodings_and_duplicate_flags(self):
        for kind,text,erases in [
            ('string','true',True), ('internal','true',True), ('bool','true',True),
            ('string','no',True), ('string',' false ',True), ('string','2',True),
            ('string','FALSE',False), ('string','0',False), ('string','',False),
            ('bytearray','bm8=',True), ('bytearray','ZmFsc2U=',False),
        ]:
            with self.subTest(kind=kind,text=text),tempfile.TemporaryDirectory() as tmp:
                result=self.imported(tmp,'normal',f'<param name="EraserMode" type="{kind}">{text}</param>')
                self.assertEqual(result.skipped,[])
                self.assertEqual(bool(result.brushes[0]['descriptor']['behavior'].get('erase')),erases)
        for values in [('true','false'),('false','true')]:
            with self.subTest(values=values),tempfile.TemporaryDirectory() as tmp:
                result=self.imported(tmp,'normal',''.join(f'<param name="EraserMode">{v}</param>' for v in values))
                self.assertEqual(result.brushes,[])
                self.assertIn('Duplicate Krita parameter',result.skipped[0]['reasons'][0])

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
