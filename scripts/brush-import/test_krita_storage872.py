"""Regression cases for manifest-scoped storage resolution."""
from contextlib import ExitStack, closing
import base64
import hashlib
import json
from pathlib import Path
import sqlite3
import struct
import sys
import tempfile
import unittest
from unittest.mock import patch
from xml.etree import ElementTree as ET
import zipfile

from brush_contract import Catalog
from convert import main
from export_krita_profile import export
from krita_import import _BundleResources, convert_krita, register_krita_bundle
from test_krita import kpp
from test_pattern_bundle_bmp872 import preset_file
from test_pattern_name872 import pat


MANIFEST = '{urn:oasis:names:tc:opendocument:xmlns:manifest:1.0}'


def write_bundle(path, entries, *, unlisted=()):
    manifest = ET.Element(MANIFEST+'manifest')
    with zipfile.ZipFile(path, 'w') as archive:
        for name, payload in entries:
            archive.writestr(name, payload)
            if name in unlisted:
                continue
            ET.SubElement(manifest, MANIFEST+'file-entry', {
                MANIFEST+'full-path': name,
                MANIFEST+'media-type': name.partition('/')[0],
                MANIFEST+'md5sum': hashlib.md5(payload).hexdigest(),
            })
        archive.writestr('META-INF/manifest.xml', ET.tostring(manifest))


def gbr(opacity):
    return struct.pack('>5I', 20, 1, 2, 2, 1) + bytes(opacity)


class KritaStorage872(unittest.TestCase):
    def test_unreadable_registered_pattern_falls_back_to_embedded(self):
        unreadable = b'\x89PNG\r\n\x1a\n'
        digest = hashlib.md5(unreadable).hexdigest()
        fallback = base64.b64encode(pat('Embedded')).decode()
        embedded = f'<param name="Texture/Pattern/Pattern">{fallback}</param>'
        lookups = (
            ('filename', 'broken.png', ''),
            ('checksum', 'absent.png', f'<param name="Texture/Pattern/PatternMD5Sum">{digest}</param>'),
            ('name', '', '<param name="Texture/Pattern/Name">broken.png</param>'),
        )
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for lookup, filename, params in lookups:
                with self.subTest(lookup=lookup):
                    bundle = root / f'{lookup}.bundle'
                    write_bundle(bundle, [
                        ('patterns/broken.png', unreadable),
                        ('paintoppresets/source.kpp', preset_file(filename, params + embedded)),
                    ])
                    catalog = Catalog(root / lookup)
                    convert_krita(bundle, catalog)
                    self.assertEqual(catalog.skipped, [])
                    asset = catalog.brushes[0]['descriptor']['texture']['id']
                    self.assertEqual((catalog.output / catalog.assets[asset]['file']).read_bytes(),
                                     bytes([0, 64, 128, 255]))

    def test_resource_only_bundle_resolves_tip_without_reporting_its_presets(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            resources = root / 'resources.bundle'
            incoming = root / 'incoming.bundle'
            preset = kpp('<Brush type="gbr_brush" filename="tip.gbr" brushApplication="0"/>')
            write_bundle(resources, [
                ('brushes/tip.gbr', gbr(bytes([255, 0, 0, 255]))),
                ('paintoppresets/existing.kpp', preset),
            ])
            write_bundle(incoming, [('paintoppresets/incoming.kpp', preset)])
            links = root / 'links.json'
            links.write_text(json.dumps([str(resources)]))
            output = root / 'out'
            with patch.object(sys, 'argv', ['convert.py', str(incoming), '--resource-bundles-from', str(links), '--output', str(output)]):
                main()
            result = json.loads((output / 'manifest.json').read_text())
            self.assertEqual(result['skipped'], [])
            self.assertEqual([brush['source'] for brush in result['brushes']], ['incoming.kpp'])

    def test_registered_storage_uses_full_relative_filename_and_order(self):
        desired = bytes([255, 0, 0, 255])
        other = bytes([0, 255, 255, 0])
        with tempfile.TemporaryDirectory() as tmp, ExitStack() as stack:
            root = Path(tmp)
            first = root/'first.bundle'
            second = root/'second.bundle'
            third = root/'third.bundle'
            # Krita versions entries by QFileInfo::baseName within one storage,
            # so the same-basename decoy lives in its own storage.
            write_bundle(first, [
                ('brushes/nested/tip.gbr', gbr(desired)),
            ])
            write_bundle(second, [
                ('brushes/nested/tip.gbr', gbr(other)),
                ('brushes/unlisted.gbr', gbr(other)),
            ], unlisted=('brushes/unlisted.gbr',))
            write_bundle(third, [
                ('brushes/tip.gbr', gbr(other)),
            ])
            resources = _BundleResources({})
            for path in (third, first, second):
                register_krita_bundle(resources, stack.enter_context(zipfile.ZipFile(path)), path.name)
            self.assertNotIn('second.bundle/brushes/unlisted.gbr', resources)
            source = root/'preset.kpp'
            source.write_bytes(kpp('<Brush type="gbr_brush" filename="nested/tip.gbr" brushApplication="0"/>'))
            catalog = Catalog(root/'out')
            convert_krita(source, catalog, resources)
            self.assertEqual(catalog.skipped, [])
            asset = catalog.brushes[0]['descriptor']['tip']['mask']
            self.assertEqual((catalog.output/catalog.assets[asset]['file']).read_bytes(), desired)

    def test_historical_checksum_ignores_corrupt_tip_version_and_dispatches_format(self):
        opacity = bytes([255, 0, 0, 255])
        payload = gbr(opacity)
        digest = hashlib.md5(payload).hexdigest()
        preset = kpp(f'<Brush type="png_brush" filename="old-name.png" md5sum="{digest}" brushApplication="0"/>')
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            bundle = root/'source.bundle'
            write_bundle(bundle, [
                ('brushes/tip.gbr', payload),
                ('brushes/tip.0001.gbr', b'truncated'),
                ('paintoppresets/source.kpp', preset),
            ])
            catalog = Catalog(root/'out')
            convert_krita(bundle, catalog)
            self.assertEqual(catalog.skipped, [])
            asset = catalog.brushes[0]['descriptor']['tip']['mask']
            self.assertEqual((catalog.output/catalog.assets[asset]['file']).read_bytes(), opacity)

    def test_profile_export_uses_active_current_resource_for_old_checksum(self):
        old = gbr([0, 0, 0, 255])
        desired = bytes([255, 0, 0, 255])
        other = bytes([0, 255, 255, 0])
        digest = hashlib.md5(old).hexdigest()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root/'brushes').mkdir()
            (root/'brushes'/'tip.0001.gbr').write_bytes(gbr(other))
            (root/'pack.bundle_modified'/'brushes').mkdir(parents=True)
            (root/'pack.bundle_modified'/'brushes'/'tip.0001.gbr').write_bytes(gbr(desired))
            with closing(sqlite3.connect(root/'resourcecache.sqlite')) as db:
                db.executescript("""
                    CREATE TABLE resource_types (id INTEGER, name TEXT);
                    CREATE TABLE storages (id INTEGER, location TEXT);
                    CREATE TABLE resources (id INTEGER, resource_type_id INTEGER, storage_id INTEGER,
                                            filename TEXT, name TEXT, status INTEGER, temporary INTEGER);
                    CREATE TABLE versioned_resources (resource_id INTEGER, md5sum TEXT);
                    INSERT INTO resource_types VALUES (1, 'brushes');
                    INSERT INTO storages VALUES (1, ''), (2, 'pack.bundle');
                    INSERT INTO resources VALUES
                        (1, 1, 1, 'tip.0001.gbr', 'Tip', 0, 0),
                        (2, 1, 2, 'tip.0001.gbr', 'Tip', 1, 0);
                """)
                db.executemany('INSERT INTO versioned_resources VALUES (?, ?)', [(1, digest), (2, digest)])
                db.commit()

            presets = {
                'exact.kpp': f'filename="tip.gbr" md5sum="{digest}"',
                'filename.kpp': 'filename="tip.0001.gbr"',
            }
            for name, reference in presets.items():
                (root/name).write_bytes(kpp(f'<Brush type="gbr_brush" {reference} brushApplication="0"/>'))
            bundle = root/'profile.bundle'
            with zipfile.ZipFile(bundle, 'w') as archive:
                self.assertEqual(export(root, [root/name for name in presets], archive), (2, 0))
            catalog = Catalog(root/'out')
            convert_krita(bundle, catalog)
            self.assertEqual(catalog.skipped, [])
            self.assertEqual(len(catalog.brushes), 2)
            for brush in catalog.brushes:
                asset = brush['descriptor']['tip']['mask']
                self.assertEqual((catalog.output/catalog.assets[asset]['file']).read_bytes(), desired)
