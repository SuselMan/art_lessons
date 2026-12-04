"""Check generated importer/shared schemas against pinned libmypaint metadata.

This does not prove which enum indices are compiled into the shipped WASM;
that requires independent kernel introspection or a rebuild comparison.
"""
import hashlib
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'third_party/libmypaint'


class MyPaintSchemaContract(unittest.TestCase):
    def test_pinned_source_hashes(self):
        lock = json.loads((SOURCE / 'source-lock.json').read_text())
        self.assertEqual(lock['commit'], '2768251dacce3939136c839aeca413f4aa4241d0')
        for entry in lock['files']:
            with self.subTest(path=entry['path']):
                self.assertEqual(hashlib.sha256((SOURCE / entry['path']).read_bytes()).hexdigest(), entry['sha256'])

    def test_ordered_metadata_matches_importer_and_shared(self):
        meta = json.loads((SOURCE / 'brushsettings.json').read_text())
        self.assertEqual((len(meta['settings']), len(meta['inputs'])), (64, 18))
        expected = {
            'settings': [
                {'name': row['internal_name'], 'id': index,
                 'min': row['minimum'], 'max': row['maximum'],
                 'default': row['default'], 'constant': row['constant']}
                for index, row in enumerate(meta['settings'])
            ],
            'inputs': [row['id'] for row in meta['inputs']],
        }
        self.assertEqual(len({row['name'] for row in expected['settings']}), 64)
        self.assertEqual(len(set(expected['inputs'])), 18)
        for row in expected['settings']:
            with self.subTest(setting=row['name']):
                self.assertLessEqual(row['min'], row['default'])
                self.assertLessEqual(row['default'], row['max'])
                self.assertIs(type(row['constant']), bool)
        importer = json.loads((ROOT / 'scripts/brush-import/mypaint_schema.json').read_text())
        shared = (ROOT / 'packages/shared/src/mypaintSchema.ts').read_text()
        match = re.fullmatch(r'//[^\n]*\nexport const MYPAINT_SCHEMA=(\{.*\}) as const\s*', shared, re.S)
        self.assertIsNotNone(match, 'Unexpected shared schema format')
        self.assertEqual(importer, expected)
        self.assertEqual(json.loads(match.group(1)), expected)

    def test_shipped_wasm_matches_recorded_digest(self):
        manifest = (ROOT / 'apps/web/src/engine/src/presets/mypaintKernelBuild.ts').read_text()
        match = re.search(r"MYPAINT_WASM_SHA256='([0-9a-f]{64})'", manifest)
        self.assertIsNotNone(match, 'Missing WASM digest')
        binary = (ROOT / 'apps/web/public/brush-kernels/mypaint-1.6.1.wasm').read_bytes()
        self.assertEqual(hashlib.sha256(binary).hexdigest(), match.group(1))


if __name__ == '__main__':
    unittest.main()
