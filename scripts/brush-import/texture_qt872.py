"""Qt decoding for Krita texture resources (#872).

KisEmbeddedTextureData decodes PatternMD5/Pattern with QByteArray::fromBase64
(default, non-aborting): characters outside the alphabet, including '=', are
skipped and trailing partial bits are dropped.
"""
import base64
import re

_ALPHABET = re.compile(rb'[^A-Za-z0-9+/]')


def qt_from_base64(text):
    data = text.encode('latin-1', 'replace') if isinstance(text, str) else bytes(text)
    data = _ALPHABET.sub(b'', data)
    usable = len(data) - len(data) % 4
    tail = data[usable:]
    out = bytearray()
    out += base64.b64decode(data[:usable]) if usable else b''
    if len(tail) >= 2:
        out += base64.b64decode(tail + b'=' * (4 - len(tail)))
    return bytes(out)
