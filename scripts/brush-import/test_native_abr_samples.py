"""Native v6 sample ordinal must count malformed earlier records."""
import struct,unittest
from native_abr_samples import krita_abr_sample

def sample(pixels):
    return bytes(37+10)+struct.pack('>iiiiHB',0,0,1,2,8,0)+pixels

def record(value):return struct.pack('>I',len(value))+value+bytes((-len(value))%4)

def fixture():
    body=record(b'bad')+record(sample(bytes([0,255])))
    return struct.pack('>HH',6,1)+b'8BIMsamp'+struct.pack('>I',len(body))+body

class NativeAbrSamples(unittest.TestCase):
    def test_original_ordinal_and_native_inversion(self):
        im=krita_abr_sample(fixture(),2)
        self.assertEqual(im.size,(2,1));self.assertEqual(list(im.getdata()),[(255,255,255),(0,0,0)])
    def test_missing_and_malformed_are_rejected(self):
        for n in (0,1,3):
            with self.subTest(n=n),self.assertRaises(ValueError):krita_abr_sample(fixture(),n)

class NativeAbrKpp(unittest.TestCase):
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
                self.assertTrue(any(n['feature']=='abrNativeSample' for n in catalog.brushes[0]['compatibility']))
    def test_checksum_is_rejected(self):
        import tempfile
        from pathlib import Path
        from brush_contract import Catalog
        from krita_import import convert_krita
        from test_krita import kpp
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);path=root/'x.kpp'
            path.write_bytes(kpp('<Brush type="abr_brush" filename="own_2" md5sum="'+('a'*32)+'"/>'))
            catalog=Catalog(root/'out');convert_krita(path,catalog,{'own.abr':fixture()})
            self.assertEqual(catalog.brushes,[]);self.assertIn('Qt PNG identity',catalog.skipped[0]['reasons'][0])
