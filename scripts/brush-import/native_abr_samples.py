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


def _legacy_records(reader, limit=None):
    from convert import Reader

    count = reader.num('h')
    if limit is not None and not 1 <= limit <= count:
        raise ValueError('Missing native ABR sample ordinal')
    for index in range(1, (limit if limit is not None else count) + 1):
        kind = reader.num('h')
        size = reader.num('i')
        item = Reader(reader.take(size))
        if kind == 1:
            # Krita seeks past the normal record end for computed brushes.
            break
        if kind == 2:
            item.take(6)
            yield index, item


def _legacy_sample(reader, version, ordinal):
    for index, item in _legacy_records(reader, ordinal):
        if index == ordinal:
            if version == 2 and item.num('I'):
                raise ValueError('Named legacy ABR sample requires name lookup')
            item.take(9)
            return _sample_image(item)
    raise ValueError('Missing native ABR sample ordinal')


def krita_abr_named_sample(data, name):
    from convert import Reader

    if not data.startswith(b'\x00\x02'):
        return None
    reader = Reader(data)
    reader.take(2)
    selected = None
    for _, item in _legacy_records(reader):
        length = item.num('I')
        if not length:
            continue
        stored_name = item.take(length * 2).decode('utf-16-be', errors='replace')
        if stored_name == name:
            # Duplicate names update the pixels of the existing Krita brush.
            selected = item
    if selected is None:
        return None
    selected.take(9)
    return _sample_image(selected)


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
