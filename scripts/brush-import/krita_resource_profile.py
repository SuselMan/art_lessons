"""Portable snapshot of Krita resource registration for a supplied bundle."""
import json
from pathlib import PurePosixPath
import re

PROFILE_MEMBER = 'META-INF/grafetto-krita-resources.json'
MAX_PROFILE_BYTES = 4 * 1024 * 1024
RESOURCE_SUFFIXES = {
    'brushes': {'.gbr', '.gih', '.png', '.svg', '.abr'},
    'patterns': {'.png', '.pat', '.jpg', '.jpeg', '.webp', '.bmp', '.tif', '.tiff'},
    'gradients': {'.svg', '.ggr'},
    'palettes': {'.gpl', '.kpl'},
}


def relative_filename(name):
    return (isinstance(name, str) and 0 < len(name) <= 4096
            and not any(c in name for c in ('\\', '\x00', ':'))
            and all(part not in ('', '.', '..') for part in name.split('/')))


def read_profile(archive, members):
    if PROFILE_MEMBER not in archive.namelist():
        return {}
    if archive.getinfo(PROFILE_MEMBER).file_size > MAX_PROFILE_BYTES:
        raise ValueError('Krita resource profile exceeds size limit')
    try:
        data = json.loads(archive.read(PROFILE_MEMBER))
    except (UnicodeError, RecursionError, ValueError) as error:
        raise ValueError('Invalid Krita resource profile JSON') from error
    if not isinstance(data, dict) or type(data.get('version')) is not int or data['version'] != 1:
        raise ValueError('Unsupported Krita resource profile version')
    records = data.get('resources')
    if not isinstance(records, list) or len(records) > len(members):
        raise ValueError('Invalid Krita resource profile records')
    members = set(members)
    indexed = {}
    for record in records:
        if not isinstance(record, dict):
            raise ValueError('Invalid Krita resource profile record')
        member = record.get('member')
        filename = record.get('filename')
        name = record.get('name')
        active = record.get('active')
        history = record.get('history')
        if not relative_filename(member) or member not in members or member in indexed:
            raise ValueError('Invalid Krita resource profile member')
        resource_type, _, path = member.partition('/')
        suffix = PurePosixPath(path).suffix.lower()
        if (suffix not in RESOURCE_SUFFIXES.get(resource_type, ())
                or not relative_filename(filename) or PurePosixPath(filename).suffix.lower() != suffix
                or not isinstance(name, str) or len(name) > 4096
                or type(active) is not bool or not isinstance(history, list)
                or any(not isinstance(digest, str) or not re.fullmatch(r'[0-9a-fA-F]{32}', digest)
                       for digest in history)):
            raise ValueError('Invalid Krita resource profile metadata for ' + member)
        indexed[member] = (filename, name, active, frozenset(digest.lower() for digest in history))
    return indexed
