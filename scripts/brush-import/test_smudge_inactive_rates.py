"""Two inactive rates use smudge=1 and color=0 in pinned Krita."""
import copy,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class InactiveRates(unittest.TestCase):
    def test_two_disabled_rates_preserve_rendering_with_unusual_finite_values(self):
        with tempfile.TemporaryDirectory()as tmp:
            root=Path(tmp)
            for modern in (False,True):
                for mode in (0,1):
                    for timed in (False,True):
                        baseline=None
                        for value in ('.5','-1','2'):
                            with self.subTest(modern=modern,mode=mode,timed=timed,value=value):
                                options='<param name="SmudgeRateUseNewEngine">'+str(modern).lower()+'</param><param name="SmudgeRateMode">'+str(mode)+'</param><param name="PressureSmudgeRate">false</param><param name="PressureColorRate">false</param><param name="SmudgeRateValue">'+value+'</param>'
                                if timed:options+='<param name="PaintOpSettings/isAirbrushing">true</param>'
                                stem='%s-%s-%s-%s'%(modern,mode,timed,value);path=root/(stem+'.kpp');path.write_bytes(kpp(engine='colorsmudge',resources=options));c=Catalog(root/('out-'+stem));convert_krita(path,c)
                                self.assertEqual(c.skipped,[]);d=copy.deepcopy(c.brushes[0]['descriptor']);d.pop('id')
                                if baseline is None:baseline=d
                                else:self.assertEqual(d,baseline)
    def test_active_color_keeps_existing_strength_guard(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for value in ('-1','2'):
                path=root/(value+'.kpp');path.write_bytes(kpp(engine='colorsmudge',resources='<param name="PressureSmudgeRate">false</param><param name="PressureColorRate">true</param><param name="ColorRateValue">.5</param><param name="SmudgeRateValue">'+value+'</param>'))
                c=Catalog(root/('out-'+value));convert_krita(path,c);self.assertEqual(c.brushes,[]);self.assertEqual(len(c.skipped),1)
