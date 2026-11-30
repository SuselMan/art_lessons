"""MyPaint unknown setting names follow the pinned libmypaint parser."""
import base64,copy,json,math,tempfile,unittest,zipfile
from pathlib import Path
from brush_contract import Catalog, finalize_identity
from krita_import import convert_krita, preset
from mypaint_import import mypaint_preset
from test_krita import kpp
from convert import portable_bundle

class MyPaintUnknownSettings(unittest.TestCase):
    def test_mixed_known_and_unknown_keeps_known_data_and_warns(self):
        settings={'radius_logarithmic':{'base_value':2.5,'inputs':{'pressure':[[0,0],[1,.5]]}},
                  'future_setting':{'base_value':42,'inputs':{'future_sensor':[[0,0],[1,1]]}},'future_extension':None}
        raw=json.dumps({'version':3,'settings':settings}).encode()
        encoded=base64.b64encode(raw).decode()
        native=kpp(engine='mypaintbrush',resources='<param name="MyPaint/json" type="bytearray">'+encoded+'</param>')
        with tempfile.TemporaryDirectory() as tmp:
            for embedded in (False,True):
                with self.subTest(embedded=embedded):
                    catalog=Catalog(Path(tmp)/str(embedded))
                    record=(preset(native,'own.kpp',catalog,{}) if embedded else mypaint_preset(raw,'own.myb',catalog))
                    descriptor=record['descriptor'];known=descriptor['mypaint']['settings']
                    self.assertEqual(known,[{'id':3,'base':2.5,'inputs':[{'id':0,'points':[[0,0],[1,.5]]}]}])
                    self.assertAlmostEqual(descriptor['mypaint']['baseRadius'],math.exp(2.5))
                    self.assertEqual(finalize_identity(copy.deepcopy(descriptor),native if embedded else raw)['id'],descriptor['id'])
                    self.assertTrue(any(n['feature']=='mypaintUnknownSettings' and n['status']=='approximate' for n in record['compatibility']))

    def test_unknown_only_and_invalid_known_settings_do_not_become_success(self):
        cases=[{'future':{'base_value':1,'inputs':{}}}, {'future':{},'hardness':None},
               {'future':{},'hardness':{'base_value':.5,'inputs':{'future_sensor':[[0,0],[1,1]]}}}]
        with tempfile.TemporaryDirectory() as tmp:
            for i,settings in enumerate(cases):
                raw=json.dumps({'version':3,'settings':settings}).encode()
                with self.subTest(settings=settings),self.assertRaises(ValueError):
                    mypaint_preset(raw,'own.myb',Catalog(Path(tmp)/str(i)))

    def test_empty_and_unknown_only_follow_source_context(self):
        for settings in ({}, {'future': {'base_value':4,'inputs':{}}}):
            raw=json.dumps({'version':3,'settings':settings}).encode()
            encoded=base64.b64encode(raw).decode()
            native=kpp(engine='mypaintbrush',resources='<param name="MyPaint/json" type="bytearray">'+encoded+'</param>')
            with self.subTest(settings=settings),tempfile.TemporaryDirectory() as tmp:
                with self.assertRaisesRegex(ValueError,'standalone requires a known setting'):
                    mypaint_preset(raw,'own.myb',Catalog(Path(tmp)/'standalone'))
                record=preset(native,'own.kpp',Catalog(Path(tmp)/'embedded'),{})
                d=record['descriptor']
                self.assertEqual(d['mypaint']['settings'],[])
                self.assertAlmostEqual(d['mypaint']['baseRadius'],math.exp(2))
                self.assertEqual(finalize_identity(copy.deepcopy(d),native)['id'],d['id'])
                self.assertEqual(any(n['feature']=='mypaintUnknownSettings' for n in record['compatibility']),bool(settings))

    def test_bundle_myb_rejects_empty_and_embedded_kpp_keeps_default_replay(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);raw=b'{"version":3,"settings":{}}'
            source=kpp(engine='mypaintbrush',resources='<param name="MyPaint/json" type="bytearray">'+base64.b64encode(raw).decode()+'</param>')
            path=root/'own.bundle'
            with zipfile.ZipFile(path,'w') as bundle:
                bundle.writestr('brushes/empty.myb',raw)
                bundle.writestr('paintoppresets/empty.kpp',source)
            catalog=Catalog(root/'imported');convert_krita(path,catalog)
            self.assertEqual(len(catalog.skipped),1)
            self.assertEqual(catalog.skipped[0]['name'],'empty')
            self.assertEqual(len(catalog.brushes),1)
            self.assertEqual(catalog.brushes[0]['descriptor']['mypaint']['settings'],[])
            envelope={'library':catalog.write(),'assets':{}}
            path=root/'own.grafetto-brushes.json';path.write_text(json.dumps(envelope))
            reopened=Catalog(root/'portable');portable_bundle(path,reopened)
            self.assertEqual(reopened.brushes,catalog.brushes)
            self.assertEqual(reopened.brushes[0]['descriptor']['id'],catalog.brushes[0]['descriptor']['id'])

    def test_missing_embedded_json_keeps_existing_default_contract(self):
        with tempfile.TemporaryDirectory() as tmp:
            record=preset(kpp(engine='mypaintbrush'),'missing.kpp',Catalog(Path(tmp)),{})
            self.assertEqual(record['descriptor']['mypaint']['settings'],[])
            self.assertTrue(any(n['feature']=='mypaintDefaults' for n in record['compatibility']))

if __name__=='__main__': unittest.main()
