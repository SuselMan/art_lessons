"""Krita bd6e8d0 RGBA U8 Modulo blend-channel oracle, before alpha compositing.

Source: KoCompositeOpFunctions.h cfModulo*, KoColorSpaceMaths.h/.cpp,
KoIntegerMaths.h UINT8_MULT. LUT inputs are float32, then widened to double.
Only finite U8 channel inputs are in scope; this is not a GPU or native oracle.
"""
import math
import struct
import sys

EPS=sys.float_info.epsilon

def lut(value):
    return struct.unpack('<f',struct.pack('<f',value/255.0))[0]

def mod(a,b,epsilon=EPS):
    return a-math.floor(a/(b+epsilon))*(b+epsilon)

def u8(value):
    return int(max(0.0,min(255.0,value*255.0))+0.5)

def multiply_u8(a,b):
    c=a*b+128
    return ((c>>8)+c)>>8

def divisive(src,dst,epsilon):
    return mod((1.0/(src if src else epsilon))*dst,1.0)

def channel(mode,src,dst):
    if type(src) is not int or type(dst) is not int or not 0<=src<=255 or not 0<=dst<=255:
        raise ValueError('expected U8 channels')
    s,d=lut(src),lut(dst)
    if mode=='modulo':return dst%(src+1)
    if mode=='modulo_shift':return 0 if s==1 and d==0 else u8(mod(d+s,1))
    if mode=='modulo_shift_continuous':
        if s==1 and d==0:return 255
        shifted=mod(d+s,1)
        return u8(shifted if math.ceil(d+s)%2 or d==0 else 1-shifted)
    if mode=='divisive_modulo':return u8(divisive(s,d,1.0))
    if mode in ('divisive_modulo_continuous','modulo_continuous'):
        if d==0:value=0
        elif s==0:
            # cfDivisiveModuloContinuous<U8> returns the qreal result directly.
            # This branch uses the C++ implicit integer conversion, without scale<U8>.
            value=int(divisive(s,d,EPS))
        else:
            inner=divisive(s,d,EPS)
            value=u8(inner if math.ceil(d/s)%2 else 1-inner)
        return value if mode=='divisive_modulo_continuous' else multiply_u8(value,src)
    raise ValueError('unknown modulo mode')

if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode',choices=('modulo','modulo_shift','modulo_shift_continuous','divisive_modulo','divisive_modulo_continuous','modulo_continuous'))
    parser.add_argument('src',type=int)
    parser.add_argument('dst',type=int)
    args=parser.parse_args()
    print(channel(args.mode,args.src,args.dst))
