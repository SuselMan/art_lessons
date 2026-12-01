"""Bounded PNG gray-alpha/RGB/RGBA16 to Qt-style 8-bit samples."""
import struct
import zlib
from PIL import Image

MAX_PIXELS=262144
MAX_COMPRESSED=16*1024*1024
ADAM7=((0,0,8,8),(4,0,8,8),(0,4,4,8),(2,0,4,4),(0,2,2,4),(1,0,2,2),(0,1,1,2))

def preflight_rgb16(data):
    if not isinstance(data,(bytes,bytearray)) or len(data)<33 or len(data)>32*1024*1024 or not data.startswith(b'\x89PNG\r\n\x1a\n') or data[8:16]!=b'\x00\x00\x00\x0dIHDR':
        raise ValueError('Invalid or oversized RGB16 PNG')
    width,height,depth,color,compression,filter_method,interlace=struct.unpack_from('>IIBBBBB',data,16)
    if not 0<width<=2048 or not 0<height<=2048 or width*height>MAX_PIXELS:raise ValueError('RGB16 PNG exceeds pixel limit')
    if depth!=16 or color not in (2,4,6) or compression!=0 or filter_method!=0 or interlace not in (0,1):raise ValueError('Unsupported RGB16 PNG encoding')

def _paeth(a,b,c):
    p=a+b-c;pa=abs(p-a);pb=abs(p-b);pc=abs(p-c)
    return a if pa<=pb and pa<=pc else b if pb<=pc else c

def decode_rgb16(data):
    preflight_rgb16(data)
    pos=8;header=None;parts=[];key=None;done=False;after_data=False;compressed=0;count=0
    while pos<len(data):
        count+=1
        if count>4096:raise ValueError('Too many PNG chunks')
        if pos+12>len(data):raise ValueError('Truncated PNG chunk')
        n=struct.unpack_from('>I',data,pos)[0];end=pos+12+n
        if end>len(data):raise ValueError('Truncated PNG chunk data')
        kind=data[pos+4:pos+8];body=data[pos+8:pos+8+n]
        if zlib.crc32(kind+body)&0xffffffff!=struct.unpack_from('>I',data,pos+8+n)[0]:raise ValueError('PNG CRC mismatch')
        if header is None and kind!=b'IHDR':raise ValueError('PNG missing IHDR')
        if kind==b'IHDR':
            if header is not None or n!=13:raise ValueError('Invalid PNG IHDR')
            header=struct.unpack('>IIBBBBB',body)
        elif kind==b'tRNS':
            if key is not None or parts or n!=6:raise ValueError('Invalid RGB16 transparency')
            key=struct.unpack('>HHH',body)
        elif kind==b'IDAT':
            if after_data:raise ValueError('Noncontiguous PNG data')
            compressed+=len(body)
            if compressed>MAX_COMPRESSED:raise ValueError('RGB16 PNG exceeds compressed limit')
            parts.append(body)
        elif kind==b'IEND':
            if n or end!=len(data):raise ValueError('Invalid PNG end')
            done=True;break
        elif kind in (b'acTL',b'fcTL',b'fdAT'):raise ValueError('Animated RGB16 PNG is unsupported')
        elif kind!=b'PLTE' and kind and not (kind[0]&32):raise ValueError('Unknown critical PNG chunk')
        elif parts:after_data=True
        pos=end
    if not done or header is None or not parts:raise ValueError('Incomplete PNG')
    width,height,depth,color,compression,filter_method,interlace=header
    if not 0<width<=2048 or not 0<height<=2048 or width*height>MAX_PIXELS:raise ValueError('RGB16 PNG exceeds pixel limit')
    if depth!=16 or color not in (2,4,6) or compression!=0 or filter_method!=0 or interlace not in (0,1) or color in (4,6) and key is not None:
        raise ValueError('Unsupported RGB16 PNG encoding')
    # The locally checked Qt5 PNG reader misdecodes Adam7 RGB16+tRNS into
    # shifted RGBA channels. Do not claim equivalence for this combination.
    if interlace==1 and color==2 and key is not None:
        raise ValueError('Unsupported interlaced RGB16 PNG transparency')
    channels={2:3,4:2,6:4}[color];bpp=channels*2
    specs=((0,0,1,1),) if interlace==0 else ADAM7
    passes=[]
    for x0,y0,dx,dy in specs:
        pw=max(0,(width-x0+dx-1)//dx);ph=max(0,(height-y0+dy-1)//dy)
        if pw and ph:passes.append((x0,y0,dx,dy,pw,ph))
    expected=sum(ph*(pw*bpp+1) for x0,y0,dx,dy,pw,ph in passes)
    try:
        inflater=zlib.decompressobj();raw=inflater.decompress(b''.join(parts),expected+1)
    except zlib.error:raise ValueError('Invalid RGB16 PNG compression') from None
    if len(raw)!=expected or not inflater.eof or inflater.unused_data or inflater.unconsumed_tail:raise ValueError('Invalid RGB16 PNG data size')
    out=bytearray(width*height*4);at=0
    # KisPngBrush classifies by qAlpha(pixel), then paints an opaque-gray
    # tip over white in its original format before conversion to Grayscale8.
    # An alpha rounding to 255 in QRgb can still affect that RGBA64 paint.
    gray_over_white=bytearray(width*height) if color==4 else None
    for x0,y0,dx,dy,pw,ph in passes:
        row_size=pw*bpp;previous=bytearray(row_size)
        for py in range(ph):
            mode=raw[at];at+=1
            if mode>4:raise ValueError('Invalid PNG filter')
            row=bytearray(raw[at:at+row_size]);at+=row_size
            for i in range(row_size):
                a=row[i-bpp] if i>=bpp else 0;b=previous[i];c=previous[i-bpp] if i>=bpp else 0
                predictor=0 if mode==0 else a if mode==1 else b if mode==2 else (a+b)//2 if mode==3 else _paeth(a,b,c)
                row[i]=(row[i]+predictor)&255
            for px in range(pw):
                samples=struct.unpack_from({2:'>2H',3:'>3H',4:'>4H'}[channels],row,px*bpp)
                dst=((y0+py*dy)*width+x0+px*dx)*4
                if gray_over_white is not None:
                    gray,alpha=samples
                    if (alpha+128)//257<255:
                        gray_over_white=None
                    else:
                        product=gray*alpha
                        premultiplied=(product+(product>>16)+0x8000)>>16
                        over_white=premultiplied+(65535-alpha)
                        gray_over_white[dst//4]=(over_white+128)//257
                rgb=(samples[0],)*3 if channels==2 else samples[:3]
                for v in rgb:out[dst]=(v+128)//257;dst+=1
                out[dst]=(0 if key==samples else 255) if channels==3 else (samples[-1]+128)//257
            previous=row
    if gray_over_white is not None:
        return Image.frombytes('L',(width,height),bytes(gray_over_white)).convert('RGBA')
    return Image.frombytes('RGBA',(width,height),bytes(out))
