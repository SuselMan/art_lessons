import tempfile
import unittest
import struct
import zlib
from pathlib import Path
from unittest.mock import patch
import krita_import
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp
from test_png_rgb16 import png,chunk

class KritaRgb16Tests(unittest.TestCase):
    def test_public_pixel_and_smudge_paths_keep_qt_samples_and_alpha(self):
        pixels=[(129,129,129,65535),(256,257,258,0),(32767,32768,65535,32768),(65535,0,32768,65534)]
        rows=[pixels]*4
        for engine in ('paintbrush','colorsmudge'):
            for application in (0,1,2,3):
                with self.subTest(engine=engine,application=application),tempfile.TemporaryDirectory() as tmp:
                    root=Path(tmp);path=root/'tip.kpp'
                    definition=f'<Brush type="png_brush" filename="tip.png" brushApplication="{application}" AdjustmentVersion="2"/>'
                    path.write_bytes(kpp(definition,engine=engine));data=png(rows,4)
                    c=Catalog(root/'new');convert_krita(path,c,{'tip.png':data});self.assertEqual(c.skipped,[])
                    row=c.brushes[0];tip=row['descriptor']['tip']
                    rgba=[tuple((v+128)//257 for v in p) for p in pixels]*4
                    alpha=bytes(p[3] for p in rgba)
                    gray=bytes((11*p[0]+16*p[1]+5*p[2])//32 for p in rgba)
                    if application==0:
                        expected=bytes(((255-g)*a+127)//255 for g,a in zip(gray,alpha))
                    elif application==1:
                        expected=alpha
                        for i,asset in enumerate(tip['color']['planes']):
                            self.assertEqual((c.output/c.assets[asset]['file']).read_bytes(),bytes(p[i] for p in rgba))
                    else:
                        expected=alpha
                        gray_id=tip['material']['gray'] if application==2 else tip['color']['gradient']['gray']
                        self.assertEqual((c.output/c.assets[gray_id]['file']).read_bytes(),gray)
                    self.assertEqual((c.output/c.assets[tip['mask']]['file']).read_bytes(),expected)
                    # Reproduce the previous 8-bit Pillow narrowing via an
                    # otherwise unchanged public importer to check identity.
                    old=Catalog(root/'old')
                    with patch('png_rgb16.decode_rgb16',side_effect=lambda raw:krita_import.raster(raw,'tip.png')):
                        convert_krita(path,old,{'tip.png':data})
                    self.assertEqual(old.skipped,[])
                    self.assertNotEqual(old.brushes[0]['descriptor']['id'],row['descriptor']['id'])
    def test_interlaced_rgb16_is_explicitly_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);path=root/'tip.kpp';path.write_bytes(kpp('<Brush type="png_brush" filename="tip.png" brushApplication="2"/>'))
            c=Catalog(root/'out');convert_krita(path,c,{'tip.png':png([[(1,2,3)]],3,interlace=1)})
            self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)

    def test_oversized_rgb16_is_rejected_before_pillow_raster(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);path=root/'big.kpp';path.write_bytes(kpp('<Brush type="png_brush" filename="tip.png" brushApplication="2"/>'))
            header=struct.pack('>IIBBBBB',2049,1,16,2,0,0,0)
            data=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',header)+chunk(b'IDAT',zlib.compress(b'\0'))+chunk(b'IEND',b'')
            c=Catalog(root/'out')
            with patch.object(krita_import,'raster') as raster:
                convert_krita(path,c,{'tip.png':data})
                raster.assert_not_called()
            self.assertEqual(c.brushes,[]);self.assertIn('pixel limit',c.skipped[0]['reasons'][0])

    def test_qt_quantized_gray_classification_ignores_adjustment_when_opaque(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);path=root/'gray.kpp'
            definition='<Brush type="png_brush" filename="tip.png" brushApplication="2" AdjustmentVersion="2" BrightnessAdjustment="0.5"/>'
            path.write_bytes(kpp(definition));data=png([[(256,257,258)]*2]*2,3)
            c=Catalog(root/'out');convert_krita(path,c,{'tip.png':data});self.assertEqual(c.skipped,[])
            tip=c.brushes[0]['descriptor']['tip'];gray=tip['material']['gray']
            self.assertEqual((c.output/c.assets[gray]['file']).read_bytes(),bytes([1]*4))

    def test_rgb16_transparency_uses_exact_u16_key(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);path=root/'transparent.kpp'
            definition='<Brush type="png_brush" filename="tip.png" brushApplication="2" AdjustmentVersion="2"/>'
            path.write_bytes(kpp(definition));values=[(256,257,258),(257,257,258)]
            c=Catalog(root/'out');convert_krita(path,c,{'tip.png':png([values,values],3,key=values[0])});self.assertEqual(c.skipped,[])
            tip=c.brushes[0]['descriptor']['tip']
            self.assertEqual((c.output/c.assets[tip['mask']]['file']).read_bytes(),bytes([0,255,0,255]))

if __name__=='__main__':unittest.main()
