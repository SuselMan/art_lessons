import struct
import hashlib
import unittest
import zlib
from png_rgb16 import decode_rgb16

def chunk(kind,data):return struct.pack('>I',len(data))+kind+data+struct.pack('>I',zlib.crc32(kind+data)&0xffffffff)
def paeth(a,b,c):
    p=a+b-c;pa,pb,pc=abs(p-a),abs(p-b),abs(p-c)
    return a if pa<=pb and pa<=pc else b if pb<=pc else c
def png(rows,channels,key=None,interlace=0):
    width=len(rows[0]);height=len(rows);bpp=channels*2;encoded=bytearray();ordinal=0
    passes=((0,0,1,1),) if interlace!=1 else ((0,0,8,8),(4,0,8,8),(0,4,4,8),(2,0,4,4),(0,2,2,4),(1,0,2,2),(0,1,1,2))
    for x0,y0,dx,dy in passes:
        xs=list(range(x0,width,dx));ys=list(range(y0,height,dy))
        if not xs or not ys:continue
        prev=bytes(len(xs)*bpp)
        for y in ys:
            row=b''.join(struct.pack('>'+('H'*channels),*rows[y][x]) for x in xs);mode=ordinal%5;ordinal+=1;encoded.append(mode)
            for i,v in enumerate(row):
                a=row[i-bpp] if i>=bpp else 0;b=prev[i];c=prev[i-bpp] if i>=bpp else 0
                predictor=0 if mode==0 else a if mode==1 else b if mode==2 else (a+b)//2 if mode==3 else paeth(a,b,c)
                encoded.append((v-predictor)&255)
            prev=row
    hdr=struct.pack('>IIBBBBB',width,height,16,{2:4,3:2,4:6}[channels],0,0,interlace)
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',hdr)+(chunk(b'tRNS',struct.pack('>HHH',*key)) if key else b'')+chunk(b'IDAT',zlib.compress(bytes(encoded)))+chunk(b'IEND',b'')

class PngRgb16Tests(unittest.TestCase):
    def test_grayalpha16_adam7_against_qt5_argb32_digest(self):
        rows=[[((x*257+y*129)%65536,0 if (x,y)==(0,0) else (32768+x*17)) for x in range(9)] for y in range(11)]
        actual=decode_rgb16(png(rows,2,interlace=1))
        self.assertEqual(hashlib.sha256(actual.tobytes()).hexdigest(),'12641f157d8ba3acfbe7455098c32dfd0b63e085a50f5e5e609cea2c12f20105')
        self.assertEqual(actual.tobytes(),decode_rgb16(png(rows,2)).tobytes())
    def test_adam7_against_qt5_argb32_checked_digests(self):
        rgb=[[(x*257,y*513,(x+y)*129) for x in range(9)] for y in range(11)]
        rgba=[[(x*257,y*513,(x+y)*129,0 if (x,y)==(0,0) else 32768) for x in range(9)] for y in range(11)]
        for rows,channels,key,expected in ((rgb,3,None,'47cc22b278ae2eef27383f561a153c5719616f369aad382fb9bda88fecf2b5dc'),(rgba,4,None,'afb369ae8f1ea3fb0b998afb55f4b2eb8fc178ce83614ad6d9dff792ed5dce40')):
            with self.subTest(channels=channels):
                self.assertEqual(hashlib.sha256(decode_rgb16(png(rows,channels,key,interlace=1)).tobytes()).hexdigest(),expected)
    def test_checked_qt5_argb32_values_across_all_filters(self):
        source=[(128,129,257,65535),(256,257,258,0),(32767,32768,65535,32768)]
        rows=[source,list(reversed(source)),source,list(reversed(source)),source]
        qt=[(0,1,1,255),(1,1,1,0),(127,128,255,128)]
        actual=decode_rgb16(png(rows,4))
        self.assertEqual(list(actual.get_flattened_data()),qt+list(reversed(qt))+qt+list(reversed(qt))+qt)
    def test_all_five_filters_alpha_and_transparency_are_decoded_at_u16(self):
        samples=[(128,129,257),(256,257,258),(32767,32768,65535)]
        rows=[samples,list(reversed(samples)),samples,list(reversed(samples)),samples]
        for channels,key in ((3,None),(3,samples[1]),(4,None)):
            with self.subTest(channels=channels,key=key):
                full=[[p if channels==3 else (*p,[0,128,65535][i]) for i,p in enumerate(row)] for row in rows]
                actual=decode_rgb16(png(full,channels,key))
                expected=[]
                for row in full:
                    for p in row:
                        alpha=(0 if key==p else 255) if channels==3 else (p[3]+128)//257
                        expected.append(tuple((v+128)//257 for v in p[:3])+(alpha,))
                self.assertEqual(list(actual.get_flattened_data()),expected)
    def test_adam7_uneven_and_small_sizes_with_transparency(self):
        for width,height in ((1,1),(2,3),(5,7),(9,11),(16,8)):
            for channels in (3,4):
                with self.subTest(width=width,height=height,channels=channels):
                    rows=[[(x*257,y*513,(x+y)*129,0 if (x,y)==(0,0) else 32768)[:channels] for x in range(width)] for y in range(height)]
                    key=None
                    actual=decode_rgb16(png(rows,channels,key,interlace=1))
                    expected=[tuple((v+128)//257 for v in p[:3])+((0 if key==p else 255) if channels==3 else (p[3]+128)//257,) for row in rows for p in row]
                    self.assertEqual(list(actual.get_flattened_data()),expected)
    def test_adam7_rgb_trns_is_closed_due_to_qt5_reader_difference(self):
        rows=[[(x*257,y*513,(x+y)*129) for x in range(9)] for y in range(11)]
        with self.assertRaisesRegex(ValueError,'interlaced RGB16 PNG transparency'):
            decode_rgb16(png(rows,3,key=(0,0,0),interlace=1))
    def test_adam7_matches_noninterlaced_for_small_pass_boundaries(self):
        for width in range(1,13):
            for height in range(1,13):
                rows=[[(x*257,y*513,(x+y)*129,(x*997+y*331)%65536) for x in range(width)] for y in range(height)]
                self.assertEqual(decode_rgb16(png(rows,4,interlace=1)).tobytes(),decode_rgb16(png(rows,4)).tobytes(),(width,height))
    def test_rejects_truncated_crc_and_invalid_interlace(self):
        source=png([[(1,2,3)]],3)
        with self.assertRaises(ValueError):decode_rgb16(source[:-2])
        bad=bytearray(source);bad[-1]^=1
        with self.assertRaises(ValueError):decode_rgb16(bad)
        with self.assertRaisesRegex(ValueError,'encoding'):decode_rgb16(png([[(1,2,3)]],3,interlace=2))
        hdr=chunk(b'IHDR',struct.pack('>IIBBBBB',2049,1,16,2,0,0,0))
        oversized=b'\x89PNG\r\n\x1a\n'+hdr+chunk(b'IDAT',zlib.compress(b'\0'))+chunk(b'IEND',b'')
        with self.assertRaisesRegex(ValueError,'pixel limit'):decode_rgb16(oversized)

if __name__=='__main__':unittest.main()
