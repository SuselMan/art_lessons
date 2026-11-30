"""Pinned libmypaint constant settings consume BASEVAL, not mapped values."""
import json, tempfile, unittest
from pathlib import Path
from brush_contract import Catalog
from mypaint_import import mypaint_preset, SCHEMA

class MyPaintConstantMappings(unittest.TestCase):
    def test_valid_mappings_are_inert_for_all_constant_settings(self):
        for setting in SCHEMA['settings']:
            if not setting['constant']:continue
            with self.subTest(setting=setting['name']),tempfile.TemporaryDirectory() as tmp:
                def convert(inputs,name):
                    raw=json.dumps({'version':3,'settings':{setting['name']:{'base_value':setting['default'],'inputs':inputs}}}).encode()
                    return mypaint_preset(raw,name,Catalog(Path(tmp)/name))
                mapped=convert({'pressure':[[0,-1],[1,1]]},'mapped')
                plain=convert({},'plain')
                a=mapped['descriptor'].copy();b=plain['descriptor'].copy();a.pop('id');b.pop('id')
                self.assertEqual(a,b)
                self.assertTrue(any(n['feature']=='mypaintConstantMappings' for n in mapped['compatibility']))
    def test_invalid_mapping_still_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            raw=json.dumps({'version':3,'settings':{'opaque_linearize':{'base_value':0,'inputs':{'pressure':[[0,0]]}}}}).encode()
            with self.assertRaises(ValueError):mypaint_preset(raw,'bad.myb',Catalog(Path(tmp)))
