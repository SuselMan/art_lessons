"""Authored paired-plane static/animated import, no source resource artwork."""
import io
import json
import base64
import copy
import hashlib
import struct
import zlib
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from PIL import Image
import convert
from krita_import import convert_krita
from test_krita import kpp


def png(image):
    out=io.BytesIO();image.save(out,format='PNG');return out.getvalue()


def gbr(gray,alpha):
    return struct.pack('>7I',29,2,1,1,4,0x47494d50,25)+b'\0'+bytes([gray,gray,gray,alpha])


def gray16_trns(values,transparent):
    def chunk(kind,payload):return struct.pack('>I',len(payload))+kind+payload+struct.pack('>I',zlib.crc32(kind+payload)&0xffffffff)
    rows=b''.join(b'\0'+struct.pack('>4H',*values[row:row+4]) for row in range(0,16,4))
    return (b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',4,4,16,0,0,0,0))
            +chunk(b'tRNS',struct.pack('>H',transparent))+chunk(b'IDAT',zlib.compress(rows))+chunk(b'IEND',b''))


class LightnessImportTests(unittest.TestCase):
    def test_legacy_extended_brightness_public_import(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);image=Image.new('RGBA',(4,1));image.putdata([(v,v,v,128) for v in (0,64,126,127)])
            definition='<Brush type="png_brush" filename="tip.png" brushApplication="2" BrightnessAdjustment=".75"/>'
            path=root/'legacy.kpp';path.write_bytes(kpp(definition));catalog=convert.Catalog(root/'out')
            convert_krita(path,catalog,{'tip.png':png(image)})
            self.assertEqual(catalog.skipped,[])
            tip=catalog.brushes[0]['descriptor']['tip']
            gray=(catalog.output/catalog.assets[tip['material']['gray']]['file']).read_bytes()
            self.assertIn(bytes([0,161,60,255]),gray)

    def test_future_adjustment_version_matches_version_two(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);image=Image.new('RGBA',(2,2),(40,120,210,180));results=[];rows=[]
            for version in ('2','3','2147483647','0','2e0','3.5','2147483648','-1','garbage'):
                definition=f'<Brush type="png_brush" filename="tip.png" brushApplication="2" AdjustmentVersion="{version}" BrightnessAdjustment=".2"/>'
                path=root/(version+'.kpp');path.write_bytes(kpp(definition))
                catalog=convert.Catalog(root/('out-'+version));convert_krita(path,catalog,{'tip.png':png(image)})
                self.assertEqual(catalog.skipped,[])
                row=catalog.brushes[0];rows.append(row)
                tip=row['descriptor']['tip'];results.append((catalog.output/catalog.assets[tip['material']['gray']]['file']).read_bytes())
            self.assertEqual(results[0],results[1]);self.assertEqual(results[0],results[2])
            self.assertNotEqual(results[0],results[3])
            for result in results[4:]:self.assertEqual(result,results[3])
            legacy=copy.deepcopy(rows[4]['descriptor'])
            legacy['tip']['material']['gray']='asset:'+hashlib.sha256(results[0]).hexdigest()
            from brush_contract import finalize_identity
            finalize_identity(legacy,(root/'2e0.kpp').read_bytes())
            self.assertNotEqual(legacy['id'],rows[4]['descriptor']['id'])

    def test_gray16_alphamask_opaque_and_trns(self):
        values=[0,128,129,256,257,32767,32768,65535,1024,100,200,300,400,500,600,700]
        raw=Image.frombytes('I;16',(4,4),struct.pack('<16H',*values))
        for engine in ('paintbrush','colorsmudge'):
            for key,application in ((None,'brushApplication="0"'),(256,'brushApplication="0"'),(258,'brushApplication="0"'),(None,''),(256,'')):
                with self.subTest(engine=engine,key=key,application=application),tempfile.TemporaryDirectory() as tmp:
                    definition=f'<Brush type="png_brush" filename="tip.png" {application} AdjustmentVersion="2"/>'
                    path=Path(tmp)/'mask.kpp';path.write_bytes(kpp(definition,engine=engine))
                    payload=png(raw) if key is None else gray16_trns(values,key)
                    catalog=convert.Catalog(Path(tmp)/'new');convert_krita(path,catalog,{'tip.png':payload})
                    self.assertEqual(catalog.skipped,[]);row=catalog.brushes[0];tip=row['descriptor']['tip']
                    expected=bytes(0 if key is not None and v==key else 255-(v+128)//257 for v in values)
                    self.assertEqual((catalog.output/catalog.assets[tip['mask']]['file']).read_bytes(),expected)
                    # Reproduce the previous Pillow I;16->RGBA saturation and
                    # transparency loss through the same public import path.
                    import krita_import
                    original=krita_import.raster
                    def legacy(*args,**kwargs):return original(*args,**kwargs).convert('RGBA')
                    old=convert.Catalog(Path(tmp)/'old')
                    with patch.object(krita_import,'raster',side_effect=legacy):convert_krita(path,old,{'tip.png':payload})
                    self.assertEqual(old.skipped,[])
                    self.assertNotEqual(old.brushes[0]['descriptor']['id'],row['descriptor']['id'])

    def test_gray16_transparent_alphamask_uses_image_adjustment(self):
        values=[0,128,129,256,257,32767,32768,65535,1024,100,200,300,400,500,600,700]
        rgba=Image.new('RGBA',(4,4));rgba.putdata([((v+128)//257,)*3+(0 if v==256 else 255,) for v in values])
        definition='<Brush type="png_brush" filename="tip.png" brushApplication="0" AdjustmentVersion="2" BrightnessAdjustment="0.5"/>'
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);path=root/'mask.kpp';path.write_bytes(kpp(definition));results=[]
            for label,data in [('gray16',gray16_trns(values,256)),('rgba8',png(rgba))]:
                catalog=convert.Catalog(root/label);convert_krita(path,catalog,{'tip.png':data})
                self.assertEqual(catalog.skipped,[]);tip=catalog.brushes[0]['descriptor']['tip']
                results.append((catalog.output/catalog.assets[tip['mask']]['file']).read_bytes())
            self.assertEqual(results[0],results[1])
            self.assertNotEqual(results[0],bytes(0 if v==256 else 255-(v+128)//257 for v in values))

    def test_gray16_trns_preserves_exact_alpha_and_lightness(self):
        values=[0,128,129,256,257,32767,32768,65535,1024,100,200,300,400,500,600,700]
        gray=bytes((v+128)//257 for v in values)
        for engine,application in (('paintbrush',2),('paintbrush',3),('colorsmudge',2),('colorsmudge',3)):
            with self.subTest(engine=engine,application=application),tempfile.TemporaryDirectory() as tmp:
                definition=f'<Brush type="png_brush" filename="tip.png" brushApplication="{application}" AdjustmentVersion="2"/>'
                path=Path(tmp)/'gray16.kpp';path.write_bytes(kpp(definition,engine=engine))
                catalog=convert.Catalog(Path(tmp)/'out');convert_krita(path,catalog,{'tip.png':gray16_trns(values,256)})
                self.assertEqual(catalog.skipped,[]);row=catalog.brushes[0];tip=row['descriptor']['tip']
                gray_id=tip['material']['gray'] if application==2 else tip['color']['gradient']['gray']
                self.assertEqual((catalog.output/catalog.assets[gray_id]['file']).read_bytes(),gray)
                self.assertEqual((catalog.output/catalog.assets[tip['mask']]['file']).read_bytes(),bytes(0 if v==256 else 255 for v in values))
                self.assertTrue(any(n['feature']=='gray16PngTransparency' and n['status']=='approximate' for n in row['compatibility']))
                legacy=copy.deepcopy(row['descriptor'])
                old_gray=Image.open(io.BytesIO(gray16_trns(values,256))).convert('L').tobytes()
                old_gray_id='asset:'+hashlib.sha256(old_gray).hexdigest()
                if application==2:legacy['tip']['material']['gray']=old_gray_id
                else:legacy['tip']['color']['gradient']['gray']=old_gray_id
                legacy['tip']['mask']='asset:'+hashlib.sha256(bytes([255]*16)).hexdigest()
                from brush_contract import finalize_identity
                finalize_identity(legacy,path.read_bytes())
                self.assertNotEqual(legacy['id'],row['descriptor']['id'])

    def test_gray16_unused_transparency_key_still_uses_mask_without_adjustment(self):
        values=[0,128,129,256,257,32767,32768,65535,1024,100,200,300,400,500,600,700]
        with tempfile.TemporaryDirectory() as tmp:
            definition='<Brush type="png_brush" filename="tip.png" brushApplication="2" AdjustmentVersion="2" BrightnessAdjustment="0.5"/>'
            path=Path(tmp)/'opaque.kpp';path.write_bytes(kpp(definition))
            catalog=convert.Catalog(Path(tmp)/'out');convert_krita(path,catalog,{'tip.png':gray16_trns(values,258)})
            self.assertEqual(catalog.skipped,[]);tip=catalog.brushes[0]['descriptor']['tip']
            self.assertEqual((catalog.output/catalog.assets[tip['material']['gray']]['file']).read_bytes(),bytes((v+128)//257 for v in values))
            self.assertEqual((catalog.output/catalog.assets[tip['mask']]['file']).read_bytes(),bytes([255]*16))

    def test_gray16_transparent_image_follows_existing_adjustment_path(self):
        values=[0,128,129,256,257,32767,32768,65535,1024,100,200,300,400,500,600,700]
        rgba=Image.new('RGBA',(4,4));rgba.putdata([((v+128)//257,)*3+(0 if v==256 else 255,) for v in values])
        definition='<Brush type="png_brush" filename="tip.png" brushApplication="2" AdjustmentVersion="2" BrightnessAdjustment="0.5"/>'
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);path=root/'adjust.kpp';path.write_bytes(kpp(definition));results=[]
            for label,data in [('gray16',gray16_trns(values,256)),('rgba8',png(rgba))]:
                catalog=convert.Catalog(root/label);convert_krita(path,catalog,{'tip.png':data})
                self.assertEqual(catalog.skipped,[]);tip=catalog.brushes[0]['descriptor']['tip']
                results.append([(catalog.output/catalog.assets[asset]['file']).read_bytes() for asset in (tip['material']['gray'],tip['mask'])])
            self.assertEqual(results[0],results[1])
            self.assertNotEqual(results[0][0],bytes((v+128)//257 for v in values))

    def test_gray16_explicit_lightness_and_gradient_match_qt5_eight_bit(self):
        values=[0,1,127,128,129,255,256,257,258,32767,32768,32896,65278,65534,65535,1024]
        expected=bytes([0,0,0,0,1,1,1,1,1,127,128,128,254,255,255,4])
        image=Image.frombytes('I;16',(4,4),struct.pack('<16H',*values))
        for engine,application,kind in (('paintbrush',2,'lightness'),('paintbrush',3,'gradient'),('colorsmudge',2,'lightness'),('colorsmudge',3,'gradient')):
            with self.subTest(engine=engine,application=application),tempfile.TemporaryDirectory() as tmp:
                definition=f'<Brush type="png_brush" filename="tip.png" brushApplication="{application}" AdjustmentVersion="2" BrightnessAdjustment="0.5"/>'
                path=Path(tmp)/'gray16.kpp';path.write_bytes(kpp(definition,engine=engine))
                catalog=convert.Catalog(Path(tmp)/'out');convert_krita(path,catalog,{'tip.png':png(image)})
                self.assertEqual(catalog.skipped,[])
                row=catalog.brushes[0];tip=row['descriptor']['tip']
                if kind=='lightness':self.assertEqual(tip['material']['kind'],kind)
                gray_id=tip['material']['gray'] if kind=='lightness' else tip['color']['gradient']['gray']
                self.assertEqual((catalog.output/catalog.assets[gray_id]['file']).read_bytes(),expected)
                self.assertEqual((catalog.output/catalog.assets[tip['mask']]['file']).read_bytes(),bytes([255]*16))
                self.assertTrue(any(note['feature']=='gray16PngLightness' and note['status']=='approximate' for note in row['compatibility']))
                # Previously persisted descriptors retain their old asset and id;
                # the corrected plane must not collide with their rendering key.
                old_gray=Image.open(io.BytesIO(png(image))).convert('L').tobytes()
                self.assertNotEqual(old_gray,expected)
                old=copy.deepcopy(row['descriptor']);old_id='asset:'+hashlib.sha256(old_gray).hexdigest()
                if kind=='lightness':old['tip']['material']['gray']=old_id
                else:old['tip']['color']['gradient']['gray']=old_id
                from brush_contract import finalize_identity
                finalize_identity(old,path.read_bytes())
                self.assertNotEqual(old['id'],row['descriptor']['id'])

    def test_explicit_lightness_on_opaque_gray_png_ignores_image_adjustments(self):
        for application in ('brushApplication="2"', 'preserveLightness="1"'):
            with self.subTest(application=application), tempfile.TemporaryDirectory() as tmp:
                definition=f'<Brush type="png_brush" filename="tip.png" {application} AdjustmentVersion="2" BrightnessAdjustment="0.5" ContrastAdjustment="0.5"/>'
                image=Image.new('L',(2,2));image.putdata([0,64,128,255])
                path=Path(tmp)/'gray.kpp';path.write_bytes(kpp(definition))
                c=convert.Catalog(Path(tmp)/'out');convert_krita(path,c,{'tip.png':png(image)})
                self.assertEqual(c.skipped,[])
                entry=c.brushes[0];tip=entry['descriptor']['tip']
                self.assertEqual(tip['material']['kind'],'lightness')
                self.assertFalse(any(n['feature']=='brushApplication' and n['status']=='unsupported' for n in entry['compatibility']))
                self.assertEqual((c.output/c.assets[tip['mask']]['file']).read_bytes(),bytes([255]*4))
                self.assertEqual((c.output/c.assets[tip['material']['gray']]['file']).read_bytes(),bytes([0,64,128,255]))

    def test_static_gray_and_alpha_have_same_bounds_and_independent_cas(self):
        with tempfile.TemporaryDirectory() as tmp:
            definition='<Brush type="png_brush" filename="tip.png" preserveLightness="1" AdjustmentVersion="2"/>'
            image=Image.new('RGBA',(3,2),(128,128,128,64))
            path=Path(tmp)/'Authored.kpp';path.write_bytes(kpp(definition))
            c=convert.Catalog(Path(tmp)/'out');convert_krita(path,c,{'tip.png':png(image)})
            self.assertEqual(c.skipped,[]);tip=c.brushes[0]['descriptor']['tip'];material=tip['material']
            self.assertEqual(material['strength'],1);self.assertNotEqual(tip['mask'],material['gray'])
            a=c.assets[tip['mask']];g=c.assets[material['gray']]
            self.assertEqual(a['size'],g['size']);self.assertEqual(a['size'],4)
            self.assertEqual((c.output/a['file']).read_bytes(),bytes([0]*4+[64,64,64,0,64,64,64,0]+[0]*4))
            self.assertEqual((c.output/g['file']).read_bytes(),bytes([0]*4+[128,128,128,0,128,128,128,0]+[0]*4))

    def test_gih_repeated_alpha_and_distinct_grays_preserve_parallel_frame_indices(self):
        with tempfile.TemporaryDirectory() as tmp:
            definition='<Brush type="gbr_brush" filename="tip.gih" preserveLightness="1" AdjustmentMidPoint="109" BrightnessAdjustment=".05" ContrastAdjustment="-.29"/>'
            pipe=b'Authored\n2 dim:1 rank0:2 sel0:incremental\n'+gbr(91,128)+gbr(255,128)
            path=Path(tmp)/'Authored.kpp';path.write_bytes(kpp(definition))
            c=convert.Catalog(Path(tmp)/'out');convert_krita(path,c,{'tip.gih':pipe})
            self.assertEqual(c.skipped,[]);tip=c.brushes[0]['descriptor']['tip']
            self.assertEqual(tip['animation']['frames'][0],tip['animation']['frames'][1])
            gray=tip['material']['grayFrames'];self.assertNotEqual(gray[0],gray[1]);self.assertEqual(gray[0],tip['material']['gray'])
            self.assertEqual((c.output/c.assets[gray[0]]['file']).read_bytes(),bytes([140,0,0,0]))
            self.assertEqual((c.output/c.assets[gray[1]]['file']).read_bytes(),bytes([213,0,0,0]))
            self.assertFalse(any(x['feature']=='gihColour' for x in c.brushes[0]['compatibility']))

    def test_gih_lightness_mixed_gbr_uses_unadjusted_opaque_mask_gray(self):
        gray = struct.pack('>7I', 29, 2, 1, 1, 1, 0x47494d50, 25) + b'\0' + bytes([64])
        pipe = b'Authored\n2 ncells:2 dim:1 rank0:2 sel0:incremental\n' + gray + gbr(91, 128)
        definition = ('<Brush type="gbr_brush" filename="tip.gih" brushApplication="2" '
                      'AdjustmentVersion="2" BrightnessAdjustment=".5"/>')
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'Authored.kpp'
            path.write_bytes(kpp(definition))
            catalog = convert.Catalog(Path(tmp) / 'out')
            convert_krita(path, catalog, {'tip.gih': pipe})
            self.assertEqual(catalog.skipped, [])
            tip = catalog.brushes[0]['descriptor']['tip']
            def first_pixel(asset):
                return (catalog.output / catalog.assets[asset]['file']).read_bytes()[0]
            self.assertEqual([first_pixel(asset) for asset in tip['animation']['frames']], [255, 128])
            self.assertEqual(first_pixel(tip['material']['grayFrames'][0]), 191)
            self.assertNotEqual(first_pixel(tip['material']['grayFrames'][1]), 91)

    def test_portable_material_missing_gray_is_rejected_atomically(self):
        with tempfile.TemporaryDirectory() as tmp:
            definition='<Brush type="png_brush" filename="tip.png" preserveLightness="1" AdjustmentVersion="2"/>'
            path=Path(tmp)/'Authored.kpp';path.write_bytes(kpp(definition))
            c=convert.Catalog(Path(tmp)/'original');convert_krita(path,c,{'tip.png':png(Image.new('RGBA',(2,2),(128,128,128,64)))})
            library=c.write();bundle={'library':library,'assets':{aid:base64.b64encode((c.output/a['file']).read_bytes()).decode() for aid,a in c.assets.items()}}
            portable=Path(tmp)/'test.grafetto-brushes.json';portable.write_text(json.dumps(bundle))
            valid=convert.Catalog(Path(tmp)/'valid');convert.portable_bundle(portable,valid)
            self.assertEqual(valid.brushes[0]['descriptor']['tip']['material'],c.brushes[0]['descriptor']['tip']['material'])
            library['brushes'][0]['descriptor']['tip']['material']['gray']='asset:'+'f'*64
            portable.write_text(json.dumps(bundle));invalid=convert.Catalog(Path(tmp)/'invalid')
            with self.assertRaisesRegex(ValueError,'lightness'):convert.portable_bundle(portable,invalid)
            self.assertEqual(list(invalid.output.iterdir()),[])

    def test_disabled_strength_curve_keeps_constant_without_false_unsupported(self):
        with tempfile.TemporaryDirectory() as tmp:
            definition='<Brush type="png_brush" filename="tip.png" preserveLightness="1" AdjustmentVersion="2"/>'
            saved='<param name="PressureLightnessStrength">true</param><param name="LightnessStrengthUseCurve">false</param><param name="LightnessStrengthValue">.25</param>'
            path=Path(tmp)/'Authored.kpp';path.write_bytes(kpp(definition,resources=saved))
            c=convert.Catalog(Path(tmp)/'out');convert_krita(path,c,{'tip.png':png(Image.new('RGBA',(2,2),(128,128,128,64)))})
            self.assertEqual(c.skipped,[]);brush=c.brushes[0]
            self.assertEqual(brush['descriptor']['tip']['material']['strength'],.25)
            self.assertFalse(any(x['status']=='unsupported' and ('lightnessStrength'==x['feature'] or 'PressureLightnessStrength' in x['detail']) for x in brush['compatibility']))

    def test_mixer_lightness_keeps_material_and_strength_sensor_is_honest(self):
        for engine in ['colorsmudge','paintbrush']:
            with self.subTest(engine=engine),tempfile.TemporaryDirectory() as tmp:
                definition='<Brush type="png_brush" filename="tip.png" preserveLightness="1" AdjustmentVersion="2"/>'
                path=Path(tmp)/'Authored.kpp';path.write_bytes(kpp(definition,engine=engine,resources='<param name="PressureLightnessStrength">true</param><param name="LightnessStrengthValue">.5</param>'))
                c=convert.Catalog(Path(tmp)/'out');convert_krita(path,c,{'tip.png':png(Image.new('RGBA',(2,2),(128,128,128,64)))})
                self.assertEqual(c.skipped,[]);brush=c.brushes[0]
                if engine=='colorsmudge':
                    self.assertEqual(brush['descriptor']['tip']['material']['kind'],'lightness')
                    self.assertEqual(brush['descriptor']['mixer']['paintThickness'],{'value':1,'mode':'overwrite'})
                else:
                    self.assertEqual(brush['descriptor']['tip']['material']['strength'],.5)
                    self.assertGreaterEqual(brush['descriptor']['version'],90)
                    self.assertTrue(brush['descriptor']['behavior']['modulations']['lightnessStrength'])
                    self.assertTrue(any(x['feature']=='lightnessStrength' and x['status']=='supported' for x in brush['compatibility']))
                    self.assertFalse(any(x['feature']=='lightnessStrength' and x['status']=='unsupported' for x in brush['compatibility']))


if __name__=='__main__':unittest.main()
