from pathlib import Path
import tempfile
import unittest
from test_krita import kpp
from brush_contract import Catalog
from krita_import import preset,convert_krita
import base64
import zipfile

class SketchTests(unittest.TestCase):
    def test_public_qt_line_width_parsing_and_nonpositive_clamp(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            cases=[('missing',None,None,1),('integer','2',None,2),('narrowed','4294967297',None,1),('invalid-bytes',base64.b64encode(b'\xff').decode(),'bytearray',.01),('decimal','2.9',None,.01),('zero','0',None,.01),('negative','-2',None,.01),('overflow','2147483648',None,.01),('bytes',base64.b64encode(b' 1.5 ').decode(),'bytearray',.01),('bytes-integer',base64.b64encode(b' 2 ').decode(),'bytearray',2)]
            for label,value,kind,expected in cases:
                with self.subTest(label=label):
                    width='' if value is None else '<param name="Sketch/lineWidth"'+(' type="'+kind+'"' if kind else '')+'>'+value+'</param>'
                    options='<param name="Sketch/simpleMode">true</param><param name="PaintOpAction">1</param><param name="PressureLine width">true</param><param name="Line widthUseCurve">false</param><param name="Line widthValue">0.5</param>'+width
                    path=root/(label+'.kpp');path.write_bytes(kpp(engine='sketchbrush',resources=options));c=Catalog(root/('out-'+label));convert_krita(path,c)
                    self.assertEqual(c.skipped,[]);s=c.brushes[0]['descriptor']['sketch'];self.assertEqual(s['width'],expected)
                    controls=s['dynamics']['width']
                    self.assertEqual(controls[0]['curve'],[[0,.5],[1,.5]])
                    if expected==.01:self.assertEqual(controls[-1]['curve'],[[0,0],[1,0]])
    def test_bytearray_width_public_bundle_and_timed_entry(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);encoded=base64.b64encode(b' 1.5 ').decode()
            for timed in (False,True):
                options='<param name="Sketch/simpleMode">true</param><param name="PaintOpAction">1</param><param name="Sketch/lineWidth" type="bytearray">'+encoded+'</param>'
                if timed:options+='<param name="PaintOpSettings/isAirbrushing">true</param>'
                raw=kpp(engine='sketchbrush',resources=options)
                for bundled in (False,True):
                    with self.subTest(timed=timed,bundled=bundled):
                        path=root/('%s-%s'%(timed,bundled)+('.bundle' if bundled else '.kpp'))
                        if bundled:
                            with zipfile.ZipFile(path,'w') as archive:archive.writestr('paintoppresets/own.kpp',raw)
                        else:path.write_bytes(raw)
                        catalog=Catalog(root/('output-%s-%s'%(timed,bundled)));convert_krita(path,catalog)
                        self.assertEqual(catalog.skipped,[]);d=catalog.brushes[0]['descriptor']
                        self.assertEqual(d['sketch']['width'],.01);self.assertEqual('timing' in d['behavior'],timed)
    def convert(self,extra=''):
        data=kpp(engine='sketchbrush',resources='<param name="Sketch/simpleMode">true</param>'+extra)
        with tempfile.TemporaryDirectory() as d:return preset(data,'test.kpp',Catalog(Path(d)),{})
    def test_simple_connection_configuration(self):
        b=self.convert('<param name="Sketch/lineWidth">4</param><param name="Sketch/offset">10</param>')
        self.assertEqual(b['descriptor']['version'],194);self.assertEqual(b['descriptor']['sketch']['mode'],'simple');self.assertEqual(b['descriptor']['sketch']['width'],4);self.assertEqual(b['descriptor']['sketch']['offset'],.1)
        self.assertEqual(b['descriptor']['behavior']['rendering']['accumulation'],'directOver')
    def test_mask_mode_is_not_silently_approximated(self):
        data=kpp(engine='sketchbrush')
        with tempfile.TemporaryDirectory() as d:
            b=preset(data,'test.kpp',Catalog(Path(d)),{});self.assertEqual(b['descriptor']['version'],194);self.assertEqual(b['descriptor']['sketch']['mode'],'mask');self.assertEqual(b['descriptor']['sketch']['maskSignal'],'native-dab-v1');self.assertEqual(b['descriptor']['tip']['profile']['kind'],'standard')
    def test_active_timer_is_explicit(self):
        with self.assertRaisesRegex(ValueError,'timed input'):self.convert('<param name="PaintOpSettings/isAirbrushing">true</param>')
    def test_line_width_sensor_and_constant_value(self):
        b=self.convert('<param name="PressureLine width">true</param><param name="Line widthUseCurve">false</param><param name="Line widthValue">0.5</param>')
        self.assertEqual(b['descriptor']['sketch']['dynamics']['width'][0]['curve'],[[0,.5],[1,.5]])
