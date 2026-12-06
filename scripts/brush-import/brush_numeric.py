"""Shared numeric parsing for the Krita importer and its adapters.

`numeric` used to live inside krita_import.py. The Sketch adapter needs the
very same parse (and the legacy-radius diameter rule of issue #872), but
krita_import.py and krita_sketch.py reach each other through lazy
in-function imports, so a helper kept in either of them is a circular
dependency waiting to happen. This leaf module is the single source of
truth for the parse and imports nothing from the project.
"""
import base64
import math
import re


def numeric(value, default=0):
    try:
        n = float(value)
        return n if math.isfinite(n) else default
    except (ValueError, TypeError):
        return default


def qt_text_int(value, *, bytearray=False, narrow=True):
    """Parse Qt5 decimal text, with QVariant narrowing or direct int32 bounds."""
    if not isinstance(value,str):raise ValueError('Unsupported Qt integer type')
    text=value.strip(' \t\r\n\v\f') if bytearray else value.strip()
    if re.fullmatch(r'[+-]?[0-9]+',text) is None:return 0
    digits=text.lstrip('+-').lstrip('0') or '0'
    n=int(digits) if len(digits)<=19 else 9223372036854775808
    if text.startswith('-'):n=-n
    if n < -9223372036854775808 or n > 9223372036854775807:return 0
    if not narrow:
        return n if -2147483648 <= n <= 2147483647 else 0
    return ((n+2147483648)%4294967296)-2147483648

def qt_base64_bytes(value):
    """Decode Qt's permissive QByteArray Base64 format."""
    alphabet = re.sub(r'[^A-Za-z0-9+/]', '', value)
    if len(alphabet) % 4 == 1:
        alphabet = alphabet[:-1]
    return base64.b64decode(alphabet + '=' * (-len(alphabet) % 4))


def qt_base64_int(value):
    decoded = qt_base64_bytes(value)
    return qt_text_int(decoded.partition(b'\0')[0].decode('latin-1'), bytearray=True)


def sensor_curve_mode(value):
    """KisCurveOption uses Product for every mode outside Add through Difference."""
    mode = qt_text_int(value if value is not None else '0')
    return mode if 1 <= mode <= 4 else 0


def qt_paintop_action(text, *, bytearray):
    """Classify a present Qt5 PaintOpAction as the canonical Bristle/Hatching mode."""
    # QString accepts QChar::isSpace; QByteArray converts its C-string prefix.
    spaces = ' \t\r\n\v\f'
    if bytearray:
        text = text.split('\x00', 1)[0]
    else:
        spaces += '\u0085\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000'
    # Whitespace has already been handled; avoid a second Unicode strip.
    return '1' if qt_text_int(text.strip(spaces), bytearray=True) == 1 else '2'
