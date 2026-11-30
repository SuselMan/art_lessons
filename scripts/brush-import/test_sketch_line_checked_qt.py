"""Sketch Line width checked flag uses native QVariant boolean semantics."""
import base64,copy,tempfile,unittest,zipfile
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class SketchLineCheckedQt(unittest.TestCase):
    def test_public_qt_checked_yes_no_matches_true(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for curve in ('true','false'):
                for timed in (False,True):
                    for action in ('1','2'):
                        baseline=None
                        for value,typed in [('true',False),('yes',False),('no',False),('yes',True),('no',True)]:
                            with self.subTest(curve=curve,timed=timed,action=action,value=value,typed=typed):
                                text=base64.b64encode(value.encode()).decode() if typed else value
                                flag='<param name="PressureLine width"'+(' type="bytearray"' if typed else '')+'>'+text+'</param>'
                                opts='<param name="Sketch/simpleMode">true</param><param name="PaintOpAction">'+action+'</param>'+flag+'<param name="Line widthValue">.5</param><param name="Line widthUseCurve">'+curve+'</param><param name="Line widthSensor"><![CDATA[<params id="pressure"/>]]></param>'
                                if timed:opts+='<param name="PaintOpSettings/isAirbrushing">true</param>'
                                stem=curve+str(timed)+action+value+str(typed);path=root/(stem+'.bundle')
                                with zipfile.ZipFile(path,'w')as z:z.writestr('paintoppresets/own.kpp',kpp(engine='sketchbrush',resources=opts))
                                c=Catalog(root/('out-'+stem));convert_krita(path,c);self.assertEqual(c.skipped,[])
                                d=copy.deepcopy(c.brushes[0]['descriptor']);d.pop('id');self.assertIn('width',d['sketch']['dynamics'])
                                if baseline is None:baseline=d
                                else:self.assertEqual(d,baseline)
