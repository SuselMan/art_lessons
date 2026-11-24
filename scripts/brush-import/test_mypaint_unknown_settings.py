"""MyPaint unknown setting names follow the pinned libmypaint parser."""
import base64,copy,json,math,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog, finalize_identity
from krita_import import preset
from mypaint_import import mypaint_preset
from test_krita import kpp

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

    def test_empty_settings_remain_defaults_without_unknown_warning(self):
        raw=b'{"version":3,"settings":{}}'
        with tempfile.TemporaryDirectory() as tmp:
            record=mypaint_preset(raw,'own.myb',Catalog(Path(tmp)))
            self.assertEqual(record['descriptor']['mypaint']['settings'],[])
            self.assertFalse(any(n['feature']=='mypaintUnknownSettings' for n in record['compatibility']))

if __name__=='__main__': unittest.main()
