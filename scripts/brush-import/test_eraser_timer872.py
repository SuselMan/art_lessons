"""Synthetic KPP: Krita EraserMode with the canonical airbrush timer."""
import tempfile
import unittest
from pathlib import Path

from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

TIMER='<param name="PaintOpSettings/isAirbrushing">true</param><param name="PaintOpSettings/rate">30</param>'
ERASE='<param name="EraserMode">true</param>'
SMUDGE='<param name="SmudgeRateUseNewEngine">true</param>'


def imported(engine,resources,**kw):
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/'a.kpp';path.write_bytes(kpp(engine=engine,resources=resources,**kw))
        catalog=Catalog(Path(tmp)/'out');convert_krita(path,catalog)
        return catalog


class EraserTimer872(unittest.TestCase):
    def descriptor(self,engine,resources,**kw):
        catalog=imported(engine,resources,**kw)
        self.assertEqual(catalog.skipped,[]);d=catalog.brushes[0]['descriptor']
        self.assertEqual(d['version'],195);self.assertEqual(d['behavior']['timing']['rate'],30)
        return d

    def test_curve_build_up_timer_keeps_per_request_erase(self):
        d=self.descriptor('curvebrush','<param name="PaintOpAction">1</param>'+TIMER+ERASE,implicit_action=True)
        self.assertIs(d['behavior']['erase'],True)
        self.assertEqual(d['behavior']['rendering']['accumulation'],'directOver')

    def test_color_smudge_timer_erases_per_dab_or_at_wash_merge(self):
        build=self.descriptor('colorsmudge',SMUDGE+'<param name="PaintOpAction">1</param>'+TIMER+ERASE)
        self.assertIs(build['behavior']['erase'],True);self.assertEqual(build['mixer']['colorRateComposite'],'erase')
        wash=self.descriptor('colorsmudge',SMUDGE+'<param name="PaintOpAction">2</param>'+TIMER+ERASE)
        self.assertEqual(wash['mixer']['washComposite'],'erase');self.assertNotIn('erase',wash['behavior'])

    def test_noncanonical_timer_and_mask_stay_rejected(self):
        for extra in ('<param name="AirbrushOption/isAirbrushing">true</param>','<param name="MaskingBrush/Enabled">true</param>'):
            with self.subTest(extra=extra):
                catalog=imported('colorsmudge',SMUDGE+'<param name="PaintOpAction">2</param>'+extra+ERASE)
                self.assertEqual(catalog.brushes,[]);self.assertTrue(catalog.skipped)


if __name__=='__main__':
    unittest.main()
