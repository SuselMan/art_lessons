"""Regression cases for manifest-scoped storage resolution."""
from contextlib import ExitStack
import hashlib
from pathlib import Path
import struct
import tempfile
import unittest
from xml.etree import ElementTree as ET
import zipfile

from brush_contract import Catalog
from krita_import import _BundleResources, convert_krita, register_krita_bundle
from test_krita import kpp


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
    def test_registered_storage_uses_full_relative_filename_and_order(self):
        desired = bytes([255, 0, 0, 255])
        other = bytes([0, 255, 255, 0])
        with tempfile.TemporaryDirectory() as tmp, ExitStack() as stack:
            root = Path(tmp)
            first = root/'first.bundle'
            second = root/'second.bundle'
            write_bundle(first, [
                ('brushes/tip.gbr', gbr(other)),
                ('brushes/nested/tip.gbr', gbr(desired)),
            ])
            write_bundle(second, [
                ('brushes/nested/tip.gbr', gbr(other)),
                ('brushes/unlisted.gbr', gbr(other)),
            ], unlisted=('brushes/unlisted.gbr',))
            resources = _BundleResources({})
            for path in (first, second):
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
