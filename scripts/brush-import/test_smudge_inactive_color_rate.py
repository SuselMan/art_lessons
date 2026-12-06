"""Disabled native ColorRate is zero regardless of its saved finite value."""
import copy,tempfile,unittest,zipfile
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class InactiveColorRate(unittest.TestCase):
    def test_public_inactive_color_value_does_not_change_rendering(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for modern in (False,True):
                for smudge in (0,1):
                    for timed in (False,True):
                        baseline=None
                        for value in ('.5','-1','2'):
                            with self.subTest(modern=modern,smudge=smudge,timed=timed,value=value):
                                options='<param name="SmudgeRateUseNewEngine">'+str(modern).lower()+'</param><param name="SmudgeRateMode">'+str(smudge)+'</param><param name="PressureColorRate">false</param><param name="ColorRateValue">'+value+'</param>'
                                if timed:options+='<param name="PaintOpSettings/isAirbrushing">true</param>'
                                stem='%s-%s-%s-%s'%(modern,smudge,timed,value);path=root/(stem+'.kpp');path.write_bytes(kpp(engine='colorsmudge',resources=options))
                                catalog=Catalog(root/('out-'+stem));convert_krita(path,catalog)
                                self.assertEqual(catalog.skipped,[]);descriptor=copy.deepcopy(catalog.brushes[0]['descriptor']);descriptor.pop('id')
                                if baseline is None:baseline=descriptor
                                else:self.assertEqual(descriptor,baseline)
    def test_enabled_color_rate_outside_range_still_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for value in ('-1','2'):
                raw=kpp(engine='colorsmudge',resources='<param name="PressureColorRate">true</param><param name="ColorRateValue">'+value+'</param>')
                path=root/(value+'.bundle')
                with zipfile.ZipFile(path,'w')as z:z.writestr('paintoppresets/own.kpp',raw)
                catalog=Catalog(root/('out-'+value));convert_krita(path,catalog)
                self.assertEqual(catalog.brushes,[]);self.assertEqual(len(catalog.skipped),1)
