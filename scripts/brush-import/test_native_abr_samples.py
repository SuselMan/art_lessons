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
