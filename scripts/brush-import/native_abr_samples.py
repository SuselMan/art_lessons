"""Bounded Krita ABR sample decoding; ordinal is the original 1-based record."""
from PIL import Image, ImageOps

def krita_abr_sample(data, ordinal):
    # Krita discards the fixed 37-byte key instead of looking at the UUID.
    from convert import Reader
    if type(ordinal) is not int or ordinal < 1:
        raise ValueError('Invalid ABR sample ordinal')
    r=Reader(data)
    version = r.num('H')
    if version in (1, 2):
        return _legacy_sample(r, version, ordinal)
    if version != 6:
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
            return _sample_image(s)
    raise ValueError('Missing native ABR sample section')


def _legacy_sample(reader, version, ordinal):
    from convert import Reader

    count = reader.num('h')
    if not 1 <= ordinal <= count:
        raise ValueError('Missing native ABR sample ordinal')
    for index in range(1, ordinal + 1):
        kind = reader.num('h')
        size = reader.num('i')
        if size < 0:
            raise ValueError('Invalid native ABR legacy sample size')
        item = Reader(reader.take(size))
        if kind == 1:
            # Krita seeks past the normal record end for computed brushes.
            raise ValueError('Native ABR computed brush interrupts legacy sample lookup')
        if index != ordinal:
            continue
        if kind != 2:
            raise ValueError('Native ABR legacy record is not a sample')
        item.take(6)
        if version == 2 and item.num('I'):
            raise ValueError('Named legacy ABR sample requires name lookup')
        item.take(9)
        return _sample_image(item)


def _sample_image(reader):
    from convert import read_pixels

    top, left, bottom, right = (reader.num('i') for _ in range(4))
    depth, compression = reader.num('H'), reader.num('B')
    if depth != 8:
        raise ValueError('Unsupported native ABR sample depth')
    height = bottom - top
    if compression:
        # Krita's PackBits row lengths are signed 16-bit integers.
        if not 0 < height <= 10000 or reader.pos + height * 2 > len(reader.data):
            raise ValueError('Invalid native ABR RLE row table')
        if any(reader.data[reader.pos + 2 * row] & 0x80 for row in range(height)):
            raise ValueError('Negative native ABR RLE row size')
    width = right - left
    pixels = read_pixels(reader, width, height, depth, int(bool(compression)))
    return ImageOps.invert(Image.frombytes('L', (width, height), pixels)).convert('RGB')
