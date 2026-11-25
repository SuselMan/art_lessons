"""Native Spray uses its brush tip while the shape switch is disabled."""
import copy,tempfile,unittest,zipfile
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class SprayInactiveShape(unittest.TestCase):
    def test_disabled_shape_id_does_not_change_public_tip(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for action in ('1','2'):
                for timed in (False,True):
                    baseline=None
                    for value in ('0','5','999'):
                        with self.subTest(action=action,timed=timed,value=value):
                            options='<param name="PaintOpAction">'+action+'</param><param name="SprayShape/enabled">false</param><param name="SprayShape/shape">'+value+'</param>'
                            if timed:options+='<param name="PaintOpSettings/isAirbrushing">true</param>'
                            stem=action+str(timed)+value;raw=kpp(engine='spraybrush',resources=options);path=root/(stem+'.bundle')
                            with zipfile.ZipFile(path,'w') as z:z.writestr('paintoppresets/own.kpp',raw)
                            catalog=Catalog(root/('out-'+stem));convert_krita(path,catalog)
                            self.assertEqual(catalog.skipped,[]);d=copy.deepcopy(catalog.brushes[0]['descriptor']);d.pop('id');self.assertEqual(d['spray']['particle']['shape'],'tip')
                            if baseline is None:baseline=d
                            else:self.assertEqual(d,baseline)
    def test_enabled_unsupported_shape_still_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);path=root/'active.kpp';path.write_bytes(kpp(engine='spraybrush',resources='<param name="PaintOpAction">1</param><param name="SprayShape/enabled">true</param><param name="SprayShape/shape">5</param>'));catalog=Catalog(root/'out');convert_krita(path,catalog)
            self.assertEqual(catalog.brushes,[]);self.assertEqual(len(catalog.skipped),1)
