"""Spray's own spacing does not consume the generic brush Spacing option."""
import copy,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class SprayUnusedSpacing(unittest.TestCase):
    def test_pressure_spacing_and_stale_sensor_do_not_change_public_spray(self):
        with tempfile.TemporaryDirectory()as tmp:
            root=Path(tmp)
            for action in ('1','2'):
                for timed in (False,True):
                    baseline=None
                    for label,extra in [('absent',''),('checked','<param name="PressureSpacing">true</param><param name="SpacingUseCurve">true</param><param name="Spacing/Isotropic">true</param><param name="SpacingSensor"><![CDATA[<params id="pressure"/>]]></param>'),('stale','<param name="PressureSpacing">true</param><param name="SpacingUseCurve">true</param><param name="SpacingSensor">not xml</param>')]:
                        with self.subTest(action=action,timed=timed,label=label):
                            opts='<param name="PaintOpAction">'+action+'</param>'+extra
                            if timed:opts+='<param name="PaintOpSettings/isAirbrushing">true</param>'
                            stem=action+str(timed)+label;path=root/(stem+'.kpp');path.write_bytes(kpp(engine='spraybrush',resources=opts));c=Catalog(root/('out-'+stem));convert_krita(path,c)
                            self.assertEqual(c.skipped,[]);row=c.brushes[0];d=copy.deepcopy(row['descriptor']);d.pop('id')
                            self.assertFalse(any(n['feature']=='spacingDynamics' for n in row['compatibility']))
                            if label=='absent':baseline=d
                            else:
                                self.assertEqual(d,baseline)
                                self.assertTrue(any(n['feature']=='nativeIgnored.spraySpacingOption' for n in row['compatibility']))
