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

    def test_independent_native_curve_capacity_and_portable_validation(self):
        from convert import validate_portable_profile
        points=[[i,0] for i in range(64)]
        inputs={name:points for name in SCHEMA['inputs']}
        settings={meta['name']:{'base_value':meta['default'],'inputs':inputs}
                  for meta in SCHEMA['settings'] if meta['name'] in ('opaque','hardness','elliptical_dab_angle','offset_by_random')}
        with tempfile.TemporaryDirectory() as tmp:
            raw=json.dumps({'version':3,'settings':settings}).encode()
            d=mypaint_preset(raw,'dense.myb',Catalog(Path(tmp)))['descriptor']
            self.assertEqual(sum(len(i['points']) for s in d['mypaint']['settings'] for i in s['inputs']),4608)
            validate_portable_profile(d)
            d['mypaint']['settings'][0]['inputs'][0]['points'].append([64,0])
            with self.assertRaises(ValueError):validate_portable_profile(d)
