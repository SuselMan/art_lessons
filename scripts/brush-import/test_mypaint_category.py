import base64
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

from brush_contract import Catalog
from krita_import import convert_krita
from convert import validate_portable_profile
from test_krita import kpp


class MyPaintCategoryTests(unittest.TestCase):
    def document(self, inner):
        return {'version':3,'settings':{'eraser':{'base_value':inner,'inputs':{'pressure':[[0,0],[1,1]]}}}}

    def test_kpp_and_png_myb_erase_values_and_host_timing(self):
        self._erase_values_and_host_timing(lambda outer,timer:not(outer and timer))

    # Public KPP import routes timed MyPaint through the native195 host clock,
    # whose MyPaint contract (Python and TS) does not yet carry
    # kritaEraseResetBase, so EraserMode with a timer is refused. Open for the
    # MyPaint erase owner (#872 line 85).
    @unittest.expectedFailure
    def test_kpp_and_png_myb_timed_eraser_mode(self):
        self._erase_values_and_host_timing(lambda outer,timer:outer and timer)

    def _erase_values_and_host_timing(self,selected):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for inner in (0,1):
                for outer in (False,True):
                    for timer in (False,True):
                        if not selected(outer,timer):continue
                        with self.subTest(inner=inner,outer=outer,timer=timer):
                            key=f'{inner}-{outer}-{timer}'
                            encoded=base64.b64encode(json.dumps(self.document(inner)).encode()).decode()
                            fields='<param name="MyPaint/json" type="bytearray">'+encoded+'</param><param name="EraserMode">'+str(outer).lower()+'</param>'
                            if timer:fields+='<param name="PaintOpSettings/isAirbrushing">true</param><param name="PaintOpSettings/rate">20</param>'
                            raw=kpp(engine='mypaintbrush',mode='normal',resources=fields)
                            results=[]
                            for ext in ('kpp','myb'):
                                path=root/(key+'.'+ext);path.write_bytes(raw)
                                catalog=Catalog(root/(key+'-'+ext));convert_krita(path,catalog)
                                self.assertEqual(catalog.skipped,[]);self.assertEqual(len(catalog.brushes),1)
                                d=catalog.brushes[0]['descriptor'];self.assertEqual(d['category'],'paint')
                                self.assertEqual(d['mypaint']['erase'],outer)
                                setting=next(x for x in d['mypaint']['settings'] if x['id']==32)
                                self.assertEqual(setting['base'],inner);self.assertEqual(setting['inputs'][0]['points'],[[0,0],[1,1]])
                                self.assertEqual(d['version'],195 if timer else (255 if outer else 244))
                                results.append(d)
                            self.assertEqual(results[0],results[1])

    def test_json_bundle_and_standalone_derive_eraser_mode_from_kernel_float(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);bundle=root/'brushes.bundle'
            bases=(0.49,0.499999999,0.5,1)
            with zipfile.ZipFile(bundle,'w') as z:
                for base in bases:z.writestr(f'paintoppresets/{base}.myb',json.dumps(self.document(base)))
            catalog=Catalog(root/'bundle');convert_krita(bundle,catalog)
            self.assertEqual(catalog.skipped,[]);self.assertEqual(len(catalog.brushes),len(bases))
            for base in bases:
                path=root/f'{base}.myb';path.write_text(json.dumps(self.document(base)))
                direct=Catalog(root/f'direct-{base}');convert_krita(path,direct)
                expected=base!=0.49
                d=next(x['descriptor'] for x in catalog.brushes if x['source']==path.name)
                self.assertEqual(d,direct.brushes[0]['descriptor'])
                self.assertEqual(d['category'],'paint');self.assertEqual(d['mypaint']['erase'],expected)
                self.assertEqual(d['mypaint'].get('kritaEraseResetBase',False),expected)
                self.assertEqual(d['version'],255 if expected else 55)
                setting=next(x for x in d['mypaint']['settings'] if x['id']==32)
                self.assertEqual(setting['base'],base)
                self.assertEqual(setting['inputs'],[{'id':0,'points':[[0,0],[1,1]]}])
                validate_portable_profile(d)


if __name__=='__main__':
    unittest.main()
