"""Public Color Smudge SizeUseCurve follows Qt's noncanonical booleans."""
import base64,copy,io,tempfile,unittest,zipfile,xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image
from brush_contract import Catalog
from krita_import import convert_krita
from native_mask190 import png_preset
from test_krita import kpp

class SmudgeSizeCurveQt(unittest.TestCase):
    def test_inactive_size_stays_inactive(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);raw=kpp(engine='colorsmudge',resources='<param name="PressureSize">false</param><param name="SizeValue">.5</param>')
            node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset']);next(x for x in node.findall('param') if x.get('name')=='SizeUseCurve').text='yes'
            path=root/'inactive.kpp';path.write_bytes(png_preset(node));c=Catalog(root/'out');convert_krita(path,c)
            self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['sizeByPressure'],[[0,1],[1,1]])
    def test_public_size_curve_qt_true_matches_canonical(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for composite in ('normal','overlay'):
                for timed in (False,True):
                    baseline=None
                    for value,typed in [('true',False),('yes',False),('no',False),('yes',True),('no',True)]:
                        with self.subTest(composite=composite,timed=timed,value=value,typed=typed):
                            raw=kpp(engine='colorsmudge',mode=composite,resources='<param name="PressureSize">true</param><param name="SizeValue">.5</param>' + ('<param name="PaintOpSettings/isAirbrushing">true</param>' if timed else ''))
                            node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset']);field=next(x for x in node.findall('param') if x.get('name')=='SizeUseCurve')
                            if typed:field.set('type','bytearray');field.text=base64.b64encode(value.encode()).decode()
                            else:field.text=value
                            stem=composite+str(timed)+value+str(typed);path=root/(stem+'.bundle')
                            with zipfile.ZipFile(path,'w')as z:z.writestr('paintoppresets/own.kpp',png_preset(node))
                            c=Catalog(root/('out-'+stem));convert_krita(path,c);self.assertEqual(c.skipped,[])
                            d=copy.deepcopy(c.brushes[0]['descriptor']);d.pop('id')
                            self.assertEqual(d['sizeByPressure']['kind'],'uniform')
                            self.assertLess(d['sizeByPressure']['samples'][0],d['sizeByPressure']['samples'][-1])
                            if baseline is None:baseline=d
                            else:self.assertEqual(d,baseline)
