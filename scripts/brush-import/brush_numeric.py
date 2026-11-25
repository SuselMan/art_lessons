"""Shared numeric parsing for the Krita importer and its adapters.

`numeric` used to live inside krita_import.py. The Sketch adapter needs the
very same parse (and the legacy-radius diameter rule of issue #872), but
krita_import.py and krita_sketch.py reach each other through lazy
in-function imports, so a helper kept in either of them is a circular
dependency waiting to happen. This leaf module is the single source of
truth for the parse and imports nothing from the project.
"""
import math
import re


def numeric(value, default=0):
    try:
        n = float(value)
        return n if math.isfinite(n) else default
    except (ValueError, TypeError):
        return default


def qt_text_int(value, *, bytearray=False):
    """Qt5 QVariant(QString/QByteArray)::toInt, including signed narrowing."""
    if not isinstance(value,str):raise ValueError('Unsupported Qt integer type')
    text=value.strip(' \t\r\n\v\f') if bytearray else value.strip()
    if re.fullmatch(r'[+-]?[0-9]+',text) is None:return 0
    digits=text.lstrip('+-').lstrip('0') or '0'
    n=int(digits) if len(digits)<=19 else 9223372036854775808
    if text.startswith('-'):n=-n
    if n < -9223372036854775808 or n > 9223372036854775807:return 0
    return ((n+2147483648)%4294967296)-2147483648
