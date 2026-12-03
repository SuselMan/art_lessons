"""Native v6 sample ordinal must count malformed earlier records."""
import struct,unittest
from native_abr_samples import krita_abr_sample

def sample(pixels):
    return bytes(37+10)+struct.pack('>iiiiHB',0,0,1,2,8,0)+pixels

def record(value):return struct.pack('>I',len(value))+value+bytes((-len(value))%4)

def fixture():
    body=record(b'bad')+record(sample(bytes([0,255])))
    return struct.pack('>HH',6,1)+b'8BIMsamp'+struct.pack('>I',len(body))+body+b'8BIMdesc'+struct.pack('>I',4)+struct.pack('>I',16)

class NativeAbrSamples(unittest.TestCase):
    def test_legacy_generated_name_uses_original_ordinal(self):
        for version in (1, 2):
            name_field = bytes(4) if version == 2 else b''
            item = bytes(6) + name_field + bytes(9)
            item += struct.pack('>iiiiHB', 0, 0, 1, 2, 8, 2)
            item += struct.pack('>H', 3) + bytes([1, 0, 255])
            raw = struct.pack('>HHHI', version, 2, 3, 0)
            raw += struct.pack('>HI', 2, len(item)) + item
            image = krita_abr_sample(raw, 2)
            self.assertEqual(image.tobytes(), bytes([255, 255, 255, 0, 0, 0]))


    def test_original_ordinal_and_native_inversion(self):
        im=krita_abr_sample(fixture(),2)
        self.assertEqual(im.size,(2,1));self.assertEqual(list(im.getdata()),[(255,255,255),(0,0,0)])
    def test_negative_native_rle_row_size_is_rejected(self):
        item=bytes(37+10)+struct.pack('>iiiiHB',0,0,1,2,8,1)+struct.pack('>H',32768)+bytes(32768)
        body=record(item);raw=struct.pack('>HH',6,1)+b'8BIMsamp'+struct.pack('>I',len(body))+body+b'8BIMdesc'+struct.pack('>I',4)+struct.pack('>I',16)
        with self.assertRaisesRegex(ValueError,'Negative native ABR RLE row size'):krita_abr_sample(raw,1)
    def test_native_sixteen_bit_reads_contiguous_bytes(self):
        channels = bytes([0, 64, 128, 255])
        for compression, payload in ((0, channels), (1, bytes([0, 5, 3]) + channels)):
            item = bytes(37+10) + struct.pack('>iiiiHB', 0, 0, 1, 2, 16, compression) + payload
            body = record(item)
            raw = (struct.pack('>HH', 6, 1) + b'8BIMsamp' + struct.pack('>I', len(body)) + body
                   + b'8BIMdesc' + struct.pack('>I', 4) + struct.pack('>I', 16))
            with self.subTest(compression=compression):
                self.assertEqual(krita_abr_sample(raw, 1).tobytes(), bytes([255] * 3 + [191] * 3))

    def test_native_ignores_trailing_sample_bytes(self):
        body=record(sample(bytes([0,255]))+bytes(8));raw=struct.pack('>HH',6,1)+b'8BIMsamp'+struct.pack('>I',len(body))+body+b'8BIMdesc'+struct.pack('>I',4)+struct.pack('>I',16)
        self.assertEqual(krita_abr_sample(raw,1).tobytes(),bytes([255,255,255,0,0,0]))
    def test_native_section_scan_has_no_implicit_padding(self):
        base=fixture();prefix=struct.pack('>HH',6,1);unrelated=b'8BIMjunk'+struct.pack('>I',1)+b'x'
        self.assertEqual(krita_abr_sample(prefix+unrelated+base[4:],2).size,(2,1))
        with self.assertRaises(ValueError):krita_abr_sample(prefix+unrelated+bytes(3)+base[4:],2)
    def test_native_prescan_rejects_eof_and_later_broken_records(self):
        body=record(sample(bytes([0,255])))
        prefix=struct.pack('>HH',6,1)+b'8BIMsamp'
        for data in (prefix+struct.pack('>I',len(body))+body,
                     prefix+struct.pack('>I',len(body)+6)+body+struct.pack('>I',12)+b'xx'+b'8BIMdesc'+struct.pack('>I',0)):
            with self.subTest(length=len(data)),self.assertRaises(ValueError):krita_abr_sample(data,1)
    def test_missing_and_malformed_are_rejected(self):
        for n in (0,1,3):
            with self.subTest(n=n),self.assertRaises(ValueError):krita_abr_sample(fixture(),n)

class NativeAbrKpp(unittest.TestCase):
    def test_named_v2_kpp_bundle_uses_last_record_for_duplicate(self):
        import tempfile, zipfile
        from pathlib import Path
        from brush_contract import Catalog
        from krita_import import convert_krita
        from native_abr_samples import krita_abr_named_sample
        from test_krita import kpp

        name = 'Named brush'
        encoded = name.encode('utf-16-be')
        def named_record(pixels):
            item = bytes(6) + struct.pack('>I', len(encoded) // 2) + encoded + bytes(9)
            item += struct.pack('>iiiiHB', 0, 0, 1, 2, 8, 0) + pixels
            return struct.pack('>HI', 2, len(item)) + item

        abr = struct.pack('>HH', 2, 2) + named_record(bytes([255, 0])) + named_record(bytes([0, 255]))
        self.assertEqual(krita_abr_named_sample(abr, name).tobytes(), bytes([255, 255, 255, 0, 0, 0]))
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = root / 'named.bundle'
            with zipfile.ZipFile(path, 'w') as archive:
                archive.writestr('paintoppresets/named.kpp', kpp(f'<Brush type="abr_brush" filename="{name}"/>'))
                archive.writestr('brushes/collection.abr', abr)
            catalog = Catalog(root / 'out')
            convert_krita(path, catalog)
            self.assertEqual(catalog.skipped, [])
            self.assertEqual(len(catalog.brushes), 1)

    def test_public_kpp_and_bundle(self):
        import tempfile,zipfile
        from pathlib import Path
        from brush_contract import Catalog
        from krita_import import convert_krita
        from test_krita import kpp
        definition='<Brush type="abr_brush" filename="own_2" scale="1" BrushVersion="2"/>'
        raw=kpp(definition)
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for is_bundle in (False,True):
                path=root/('test.bundle' if is_bundle else 'test.kpp')
                if is_bundle:
                    with zipfile.ZipFile(path,'w') as archive:
                        archive.writestr('paintoppresets/test.kpp',raw)
                        archive.writestr('brushes/own.abr',fixture())
                else:path.write_bytes(raw)
                catalog=Catalog(root/('out'+str(is_bundle)))
                convert_krita(path,catalog,None if is_bundle else {'own.abr':fixture()})
                self.assertEqual(catalog.skipped,[]);self.assertEqual(len(catalog.brushes),1)
                self.assertEqual(catalog.brushes[0]['source'],'test.kpp')
                self.assertTrue(any(n['feature']=='abrNativeSample' for n in catalog.brushes[0]['compatibility']))
    def test_abr_mask_also_supports_explicit_lightness_mapping(self):
        import tempfile
        from pathlib import Path
        from brush_contract import Catalog
        from krita_import import preset
        from test_krita import kpp

        definition = '<Brush type="abr_brush" filename="own_2" BrushVersion="2" brushApplication="2"/>'
        with tempfile.TemporaryDirectory() as tmp:
            imported = preset(kpp(definition), 'tip.kpp', Catalog(Path(tmp)), {'own.abr': fixture()})
            self.assertEqual(imported['descriptor']['tip']['material']['kind'], 'lightness')

    def test_missing_preset_name_uses_kpp_basename(self):
        import io,tempfile
        from pathlib import Path
        from PIL import Image,PngImagePlugin
        from brush_contract import Catalog
        from krita_import import convert_krita
        from test_krita import kpp
        image=Image.open(io.BytesIO(kpp('<Brush type="abr_brush" filename="own_2"/>')));meta=PngImagePlugin.PngInfo()
        meta.add_text('version',image.info['version']);meta.add_text('preset',image.info['preset'].replace(' name="QA Krita"',''))
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);path=root/'named.kpp';image.save(path,format='PNG',pnginfo=meta);catalog=Catalog(root/'out')
            convert_krita(path,catalog,{'own.abr':fixture()})
            self.assertEqual(catalog.skipped,[]);self.assertEqual(catalog.brushes[0]['name'],'named');self.assertEqual(catalog.brushes[0]['source'],'named.kpp')
    def test_png_suffix_is_not_invented(self):
        import tempfile
        from pathlib import Path
        from brush_contract import Catalog
        from krita_import import convert_krita
        from test_krita import kpp
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);path=root/'x.kpp';path.write_bytes(kpp('<Brush type="abr_brush" filename="own_2.png"/>'))
            catalog=Catalog(root/'out');convert_krita(path,catalog,{'own.abr':fixture()})
            self.assertEqual(catalog.brushes,[])
    def test_checksum_resolves_sample_after_collection_rename(self):
        import tempfile
        from pathlib import Path
        from brush_contract import Catalog
        from krita_import import convert_krita
        from native_abr_samples import _qt_png_md5
        from test_krita import kpp

        abr = fixture()
        digest = _qt_png_md5(krita_abr_sample(abr, 2))
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = root / 'renamed.kpp'
            path.write_bytes(kpp(f'<Brush type="abr_brush" filename="original_2" md5sum="{digest}"/>'))
            catalog = Catalog(root / 'out')
            convert_krita(path, catalog, {'renamed.abr': abr})
            self.assertEqual(catalog.skipped, [])
            self.assertEqual(len(catalog.brushes), 1)

    def test_checksum_can_fall_back_to_filename(self):
        import tempfile
        from pathlib import Path
        from brush_contract import Catalog
        from krita_import import convert_krita
        from test_krita import kpp
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);path=root/'x.kpp'
            path.write_bytes(kpp('<Brush type="abr_brush" filename="own_2" md5sum="'+('a'*32)+'"/>'))
            catalog=Catalog(root/'out');convert_krita(path,catalog,{'own.abr':fixture()})
            self.assertEqual(len(catalog.brushes), 1);self.assertEqual(catalog.skipped, [])
