"""Bounded Krita v6 ABR sample decoding; ordinal is the original 1-based record."""
from PIL import Image, ImageOps

def krita_abr_sample(data, ordinal):
    # Krita discards the fixed 37-byte key instead of looking at the UUID.
    # Decode only the native v6, 8-bit, standard layout until other formats
    # are independently reconciled with its collection reader.
    from convert import Reader, read_pixels
    if type(ordinal) is not int or ordinal < 1:
        raise ValueError('Invalid ABR sample ordinal')
    r=Reader(data)
    if r.num('H') != 6:
        raise ValueError('Unsupported native ABR version')
    minor=r.num('H')
    if minor not in (1,2):raise ValueError('Unsupported native ABR subversion')
    while r.pos<len(r.data):
        if r.take(4)!=b'8BIM':raise ValueError('Invalid ABR section')
        tag=r.take(4);size=r.u32();body=r.take(size)
        if tag==b'samp':
            # Native find_sample_count_v6 scans the entire section before
            # loading any member and requires every next position < file size.
            samples=Reader(body);selected=None;count=0
            while samples.pos<len(body):
                n=samples.u32();item=samples.take(n);samples.take((-n)%4)
                if r.pos-len(body)+samples.pos>=len(data):raise ValueError('ABR sample ends at or beyond EOF')
                count+=1
                if count==ordinal:selected=item
            if selected is None:raise ValueError('Missing native ABR sample ordinal')
            s=Reader(selected);s.take(37);s.take(10 if minor==1 else 264)
            top,left,bottom,right=[s.num('i') for _ in range(4)]
            depth,compression=s.num('H'),s.num('B')
            if depth!=8:raise ValueError('Unsupported native ABR sample depth')
            if compression==1:
                height=bottom-top
                # Krita reads each row byte count into signed short. Reject
                # negative values instead of interpreting them as uint16.
                if not 0<height<=10000 or s.pos+height*2>len(s.data):raise ValueError('Invalid native ABR RLE row table')
                if any(s.data[s.pos+2*i]&0x80 for i in range(height)):raise ValueError('Negative native ABR RLE row size')
            pixels=read_pixels(s,right-left,bottom-top,depth,compression)
            # Krita seeks to the declared record end after decoding; bytes
            # remaining in that record are not part of the sample pixels.
            return ImageOps.invert(Image.frombytes('L',(right-left,bottom-top),pixels)).convert('RGB')
    raise ValueError('Missing native ABR sample section')
