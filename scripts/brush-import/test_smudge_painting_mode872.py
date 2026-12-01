"""Krita Color Smudge saved PaintOpAction: Wash lowers to the stroke-scratch Smudge193 role."""
import unittest
import test_krita_foreground as foreground_fixture
from color_smudge193 import scope193

class SmudgePaintingMode872Tests(unittest.TestCase):
    brush=foreground_fixture.LegacyForegroundTests.brush

    def imported(self,extra):
        c=self.brush({'SmudgeRateUseNewEngine':'true',**extra})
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
        for edit in (lambda x:x['mixer'].update(colorRateComposite='normal'),lambda x:x['mixer'].update(source='projectionCanvas'),
                     lambda x:x['behavior']['rendering'].update(blendMode='erase'),lambda x:x['behavior'].update(erase=True)):
            bad={**d,'mixer':dict(d['mixer']),'behavior':{**d['behavior'],'rendering':dict(d['behavior']['rendering'])}};edit(bad)
            self.assertFalse(scope193(bad))
        plain193['mixer']['colorRateComposite']='alphaDarken';self.assertFalse(scope193(plain193))

    def test_unrepresented_wash_combinations_are_rejected(self):
        for extra,reason in (({'MergedPaint':'true'},'overlay'),({'EraserMode':'true'},'erase'),({'CompositeOp':'grain_merge'},'grainMerge')):
            with self.subTest(extra=extra):
                d,reasons=self.imported({'PaintOpAction':'2',**extra})
                self.assertIsNone(d);self.assertTrue(any(reason in r for r in reasons),reasons)

if __name__=='__main__':unittest.main()
