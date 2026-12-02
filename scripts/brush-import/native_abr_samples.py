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
    for index, minor, record in _v6_records(r):
        if index == ordinal:
            item = Reader(bytes(record))
            item.take(37 + (10 if minor == 1 else 264))
            return _sample_image(item)
    raise ValueError('Missing native ABR sample ordinal')


def _v6_records(reader):
    from convert import Reader

    minor = reader.num('H')
    if minor not in (1, 2):
        raise ValueError('Unsupported native ABR subversion')
    while reader.pos < len(reader.data):
        if reader.take(4) != b'8BIM':
            raise ValueError('Invalid ABR section')
        tag, size = reader.take(4), reader.u32()
        body = reader.take(size)
        if tag != b'samp':
            continue
        samples = Reader(memoryview(body))
        index = 0
        # Krita validates the whole section before loading any member.
        records = []
        while samples.pos < len(body):
            length = samples.u32()
            record = samples.take(length)
            samples.take((-length) % 4)
            if reader.pos - len(body) + samples.pos >= len(reader.data):
                raise ValueError('ABR sample ends at or beyond EOF')
            index += 1
            records.append((index, minor, record))
        yield from records
        return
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
        stored_name = _legacy_name(item)
        if stored_name == name:
            # Duplicate names update the pixels of the existing Krita brush.
            selected = item
    if selected is None:
        return None
    selected.take(9)
    return _sample_image(selected)


def _legacy_name(item):
    length = item.num('I')
    if length:
        return item.take(length * 2).decode('utf-16-be', errors='replace')
    return None


def _qt_png_md5(image):
    from hashlib import md5
    from PyQt5.QtCore import QBuffer, QIODevice
    from PyQt5.QtGui import QImage

    width, height = image.size
    pixels = image.tobytes()
    rgb = QImage(pixels, width, height, width * 3, QImage.Format_RGB888)
    native = rgb.convertToFormat(QImage.Format_RGB32)
    output = QBuffer()
    output.open(QIODevice.WriteOnly)
    if not native.save(output, 'PNG'):
        raise ValueError('Unable to encode Krita ABR sample with Qt')
    return md5(bytes(output.data())).hexdigest()


def krita_abr_checksum_sample(data, collection_stem, digest, preferred_name):
    """Match Qt5 PNG identities; duplicates keep the first hash and last pixels."""
    from convert import Reader

    reader = Reader(data)
    version = reader.num('H')
    if version in (1, 2):
        records = (
            (_legacy_name(item) if version == 2 else None,
             index, item, 9)
            for index, item in _legacy_records(reader)
        )
    elif version == 6:
        records = (
            (None, index, Reader(bytes(record)), 37 + (10 if minor == 1 else 264))
            for index, minor, record in _v6_records(reader)
        )
    else:
        return None

    seen = set()
    selected_name = None
    selected_image = None
    for stored_name, ordinal, item, prefix in records:
        name = stored_name if stored_name is not None else f'{collection_stem}_{ordinal}'
        if name in seen and name != selected_name:
            continue
        try:
            item.take(prefix)
            image = _sample_image(item)
        except ValueError:
            continue
        if name == selected_name or (
            (selected_image is None or name == preferred_name) and _qt_png_md5(image) == digest
        ):
            selected_name = name
            selected_image = image
        seen.add(name)
    if selected_image is not None:
        return selected_name, selected_image
    return None


def _sample_image(reader):
    from convert import read_sample_bytes

    top, left, bottom, right = (reader.num('i') for _ in range(4))
    depth, compression = reader.num('H'), reader.num('B')
    height = bottom - top
    if compression:
        # Krita's PackBits row lengths are signed 16-bit integers.
        if not 0 < height <= 10000 or reader.pos + height * 2 > len(reader.data):
            raise ValueError('Invalid native ABR RLE row table')
        if any(reader.data[reader.pos + 2 * row] & 0x80 for row in range(height)):
            raise ValueError('Negative native ABR RLE row size')
    width = right - left
    raw = read_sample_bytes(reader, width, height, depth, int(bool(compression)))
    # KisAbrBrushCollection reads depth/8 bytes per pixel but converts
    # the first width*height bytes directly, including for 16-bit samples.
    pixels = raw[:width * height]
    return ImageOps.invert(Image.frombytes('L', (width, height), pixels)).convert('RGB')
