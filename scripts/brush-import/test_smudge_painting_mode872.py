"""Krita Color Smudge saved PaintOpAction: Wash lowers to the stroke-scratch Smudge193 role."""
import unittest
import test_krita_foreground as foreground_fixture
from color_smudge193 import scope193

class SmudgePaintingMode872Tests(unittest.TestCase):
    brush=foreground_fixture.LegacyForegroundTests.brush

    def imported(self,extra,definition=None):
        c=self.brush({'SmudgeRateUseNewEngine':'true',**extra},*([definition]if definition else[]))
        if not c.brushes:return None,[r for s in c.skipped for r in s['reasons']]
        b=c.brushes[0]
        return {k:v for k,v in b['descriptor'].items() if k!='id'},[n for n in b['compatibility'] if n['feature']=='colorSmudgePaintingMode']

    def test_present_non_buildup_action_is_wash(self):
        plain,none=self.imported({})
        self.assertEqual(none,[])
        for value,wash in (('1',False),(' 1 ',False),('2',True),('0',True),('wash',True)):
            with self.subTest(value=value):
                d,notes=self.imported({'PaintOpAction':value})
                if not wash:
                    self.assertEqual((d,notes),(plain,[]));continue
                r=d['behavior']['rendering']
                self.assertEqual((d['version'],d['mixer']['colorRateComposite'],r['accumulation'],r['blendMode']),(193,'alphaDarken','alphaDarken','normal'))
                self.assertEqual([n['status'] for n in notes],['supported'])
                self.assertTrue(scope193(d))

    def test_merge_uses_preset_composite_and_scope_is_closed(self):
        d,_=self.imported({'PaintOpAction':'2','CompositeOp':'multiply'})
        self.assertEqual(d['behavior']['rendering']['blendMode'],'multiply')
        plain193,_=self.imported({'CompositeOp':'multiply'})
        self.assertEqual((plain193['mixer']['colorRateComposite'],plain193['behavior']['rendering']['accumulation']),('multiply','directOver'))
        for edit in (lambda x:x['mixer'].update(colorRateComposite='normal'),lambda x:x['mixer'].update(washComposite='grainMerge'),
                     lambda x:x['behavior']['rendering'].update(blendMode='erase'),lambda x:x['behavior'].update(erase=True)):
            bad={**d,'mixer':dict(d['mixer']),'behavior':{**d['behavior'],'rendering':dict(d['behavior']['rendering'])}};edit(bad)
            self.assertFalse(scope193(bad))
        plain193['mixer']['colorRateComposite']='alphaDarken';self.assertFalse(scope193(plain193))

    def test_overlay_erase_and_extra_merge_ops_import(self):
        for extra,source,blend,op in (({'MergedPaint':'true'},'projectionCanvas','normal',None),({'EraserMode':'true'},'previousCanvas','normal','erase'),
                                      ({'CompositeOp':'grain_merge'},'previousCanvas','normal','grainMerge'),({'CompositeOp':'negation'},'previousCanvas','normal','negation'),
                                      ({'CompositeOp':'parallel'},'previousCanvas','normal','parallel'),({'CompositeOp':'behind'},'previousCanvas','normal','behind'),
                                      ({'CompositeOp':'grain_extract','MergedPaint':'true'},'projectionCanvas','normal','grainExtract')):
            with self.subTest(extra=extra):
                d,_=self.imported({'PaintOpAction':'2',**extra})
                self.assertIsNotNone(d)
                self.assertEqual((d['version'],d['mixer']['source'],d['behavior']['rendering']['blendMode'],d['mixer'].get('washComposite'),d['behavior'].get('erase')),(193,source,blend,op,None))
                self.assertTrue(scope193(d))
        # Without Wash the eraser keeps its direct foreground role.
        d,_=self.imported({'EraserMode':'true'})
        self.assertEqual((d['mixer']['colorRateComposite'],d['behavior'].get('erase'),'washComposite'in d['mixer']),('erase',True,False))

    def test_stamp_colour_imports_and_lightness_stays_rejected(self):
        tip=lambda app:'<Brush type="png_brush" filename="tip.png" brushApplication="'+app+'" AdjustmentVersion="2"/>'
        for app in('1','3'):
            d,_=self.imported({'PaintOpAction':'2'},tip(app))
            self.assertEqual((d['version'],d['mixer']['algorithm'],d['mixer']['colorRateComposite'],'color'in d['tip']),(193,'krita-stamp','alphaDarken',True))
        d,reasons=self.imported({'PaintOpAction':'2'},tip('2'))
        self.assertIsNone(d);self.assertTrue(any('Lightness has no interstroke data'in r for r in reasons),reasons)

    def test_wash_keeps_authored_precision_for_static_bitmap(self):
        tip = '<Brush type="png_brush" filename="tip.png" brushApplication="1" AdjustmentVersion="2"/>'
        d, _ = self.imported({'PaintOpAction': '2', 'KisPrecisionOption/precisionLevel': '2',
                              'KisPrecisionOption/AutoPrecisionEnabled': 'false'}, tip)
        self.assertEqual(d['version'], 193)
        self.assertEqual({k: d['behavior']['precision'][k] for k in ('level', 'auto', 'imprecisePosition')},
                         {'level': 2, 'auto': False, 'imprecisePosition': False})
        self.assertTrue(scope193(d))

    def test_airbrushed_wash_is_timed_smudge193(self):
        air={'PaintOpSettings/isAirbrushing':'true','PaintOpSettings/rate':'20'}
        d,_=self.imported({'PaintOpAction':'2','CompositeOp':'grain_merge',**air})
        self.assertEqual((d['version'],d['behavior']['timing']['rate'],d['behavior']['rendering']['accumulation'],d['mixer']['washComposite']),(195,20.0,'alphaDarken','grainMerge'))
        self.assertTrue(scope193(d,clock195=True))
        # Build-up airbrush keeps its legacy timed form and its legacy diagnosis.
        d,_=self.imported(air);self.assertEqual((d['version'],d['behavior']['rendering'].get('accumulation')),(195,None))
        # Timed Build-up erase stays a per-dab erase composite under the native clock.
        d,_=self.imported({'EraserMode':'true',**air});self.assertEqual((d['version'],d['behavior']['erase'],d['mixer']['colorRateComposite']),(195,True,'erase'))

if __name__=='__main__':unittest.main()
