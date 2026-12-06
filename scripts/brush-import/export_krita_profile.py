#!/usr/bin/env python3
"""Package selected presets and their supplied Krita resource profile for import."""
import argparse
from contextlib import ExitStack, closing
import json
from pathlib import Path, PurePosixPath
import re
import sqlite3
import sys
import zipfile

from krita_resource_profile import MAX_PROFILE_BYTES, PROFILE_MEMBER, RESOURCE_SUFFIXES, relative_filename

MAX_MEMBER_BYTES = 192 * 1024 * 1024
MAX_BUNDLE_BYTES = 1024 * 1024 * 1024
MAX_MEMBERS = 4096


def profile_file(profile, name):
    path = (profile / name).resolve()
    if path.is_relative_to(profile) and path.is_file():
        return path
    return None


def export(profile, presets, archive):
    cache = profile_file(profile, 'resourcecache.sqlite')
    if cache is None:
        raise ValueError('Krita resourcecache.sqlite is missing from the supplied profile')
    size = 0

    def append(member, source, length):
        nonlocal size
        size += length
        if size > MAX_BUNDLE_BYTES or length > MAX_MEMBER_BYTES or len(archive.filelist) >= MAX_MEMBERS:
            raise ValueError('Krita profile bundle exceeds import size or file count limits')
        with archive.open(member, 'w') as destination:
            remaining = length
            while remaining:
                chunk = source.read(min(remaining, 1024 * 1024))
                if not chunk:
                    raise ValueError('Krita resource changed during export: ' + member)
                destination.write(chunk)
                remaining -= len(chunk)
            if source.read(1):
                raise ValueError('Krita resource changed during export: ' + member)

    seen_presets = set()
    for preset in presets:
        if preset.suffix.lower() != '.kpp' or not relative_filename(preset.name) or preset.name in seen_presets:
            raise ValueError('Expected distinct .kpp presets')
        seen_presets.add(preset.name)
        with preset.open('rb') as source:
            append('paintoppresets/' + preset.name, source, preset.stat().st_size)

    records = []
    skipped = 0
    with closing(sqlite3.connect(cache.as_uri() + '?mode=ro', uri=True)) as db, ExitStack() as stack:
        db.execute('BEGIN')
        bundles = {}
        for ident, kind, filename, name, status, location in db.execute("""
            SELECT r.id, t.name, r.filename, r.name, r.status, s.location
            FROM resources AS r
            JOIN resource_types AS t ON t.id = r.resource_type_id
            JOIN storages AS s ON s.id = r.storage_id
            WHERE r.temporary IS NOT 1
            ORDER BY r.id
        """):
            if kind not in RESOURCE_SUFFIXES:
                continue
            if (not relative_filename(filename) or len(name) > 4096
                    or PurePosixPath(filename).suffix.lower() not in RESOURCE_SUFFIXES[kind]):
                skipped += 1
                continue
            typed_name = kind + '/' + filename
            member = f'{kind}/{ident}/{PurePosixPath(filename).name}'
            location = location or ''
            if not location:
                file = profile_file(profile, typed_name)
            elif relative_filename(location) and location.lower().endswith('.bundle'):
                file = profile_file(profile, location + '_modified/' + typed_name)
            else:
                skipped += 1
                continue
            if file is not None:
                with file.open('rb') as source:
                    append(member, source, file.stat().st_size)
            elif location:
                if location not in bundles:
                    path = profile_file(profile, location)
                    bundles[location] = stack.enter_context(zipfile.ZipFile(path)) if path is not None else None
                bundle = bundles[location]
                if bundle is None or typed_name not in bundle.NameToInfo:
                    skipped += 1
                    continue
                stored = bundle.getinfo(typed_name)
                with bundle.open(stored) as source:
                    append(member, source, stored.file_size)
            else:
                skipped += 1
                continue
            history = [
                digest for (digest,) in db.execute(
                    'SELECT DISTINCT md5sum FROM versioned_resources WHERE resource_id = ? ORDER BY md5sum',
                    (ident,),
                ) if isinstance(digest, str) and re.fullmatch(r'[0-9a-fA-F]{32}', digest)
            ]
            records.append(dict(member=member, filename=filename, name=name, active=bool(status), history=history))
    metadata = json.dumps(dict(version=1, resources=records), ensure_ascii=False).encode('utf-8')
    if len(metadata) > MAX_PROFILE_BYTES or size + len(metadata) > MAX_BUNDLE_BYTES or len(archive.filelist) >= MAX_MEMBERS:
        raise ValueError('Krita resource profile exceeds import limits')
    archive.writestr(PROFILE_MEMBER, metadata)
    return len(records), skipped


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--profile', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('presets', nargs='+', type=Path)
    args = parser.parse_args()
    if args.output.suffix.lower() != '.bundle':
        parser.error('output must end in .bundle')
    try:
        # Exclusive create preserves an existing archive even if export fails.
        with args.output.open('xb') as output:
            try:
                with zipfile.ZipFile(output, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
                    count, skipped = export(args.profile.resolve(), args.presets, archive)
            except BaseException:
                args.output.unlink()
                raise
    except (OSError, sqlite3.Error, ValueError, zipfile.BadZipFile) as error:
        parser.exit(1, f'{error}\n')
    print(f'Exported {count} resource records. Skipped {skipped} unavailable or unsupported records.', file=sys.stderr)


if __name__ == '__main__':
    main()
