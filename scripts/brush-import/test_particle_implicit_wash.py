"""Native Particle defaults and history boundaries, from KisPaintingModeOptionData."""
import copy,json,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog,finalize_identity
from convert import portable_bundle
from krita_import import DEFAULT_NATIVE_INPUT_POLICY,preset
from test_krita import kpp

TIMER='<param name="PaintOpSettings/isAirbrushing">true</param><param name="PaintOpSettings/rate">30</param>'
def source(action,extra=''):
    item='' if action is None else '<param name="PaintOpAction">'+action+'</param>'
    return kpp(engine='particlebrush',resources=item+extra,implicit_action=action is None)
def without_id(descriptor):
    d=copy.deepcopy(descriptor);d.pop('id');return d

class ParticleImplicitWash(unittest.TestCase):
    def test_missing_and_explicit_two_are_same_wash_except_identity(self):
        with tempfile.TemporaryDirectory() as tmp:
            results=[]
            for action in (None,'1','2'):
                raw=source(action);r=preset(raw,'p.kpp',Catalog(Path(tmp)/str(action)),{});d=r['descriptor']
                self.assertEqual(d['id'],finalize_identity(copy.deepcopy(d),raw)['id'])
                results.append(d)
            missing,buildup,wash=results
            self.assertEqual((missing['version'],missing['behavior']['rendering']['accumulation']),(134,'alphaDarken'))
            self.assertEqual(without_id(missing),without_id(wash));self.assertNotEqual(missing['id'],wash['id'])
            self.assertEqual((buildup['version'],buildup['behavior']['rendering']['accumulation']),(49,'directOver'))
            # Existing serialized 49 histories remain literal across portable import.
            c=Catalog(Path(tmp)/'old');c.brushes.append({'name':'old49','source':'history','warnings':[],'descriptor':buildup})
            p=Path(tmp)/'old.grafetto-brushes.json';p.write_text(json.dumps({'library':c.write(),'assets':{}}));out=Catalog(Path(tmp)/'reopened');portable_bundle(p,out);self.assertEqual(out.brushes,c.brushes)

    def test_legacy_and_current_timer_choose_matching_composition(self):
        with tempfile.TemporaryDirectory() as tmp:
            for policy in ({'timed_input':True},{'_default_input_policy':DEFAULT_NATIVE_INPUT_POLICY}):
                records=[]
                for action in (None,'1','2'):
                    raw=source(action,TIMER);d=preset(raw,'p.kpp',Catalog(Path(tmp)/(str(len(list(Path(tmp).iterdir())))+'d')),{},**policy)['descriptor'];records.append(d)
                missing,buildup,wash=records
                self.assertEqual(without_id(missing),without_id(wash))
                self.assertEqual(missing['behavior']['rendering']['accumulation'],'alphaDarken')
                self.assertEqual(buildup['behavior']['rendering']['accumulation'],'directOver')
                self.assertEqual(missing['version'],166 if 'timed_input' in policy else 195)
                self.assertEqual(buildup['version'],157 if 'timed_input' in policy else 195)
                self.assertEqual(missing['behavior']['timing']['rate'],30)

    def test_existing_limits_are_not_bypassed_by_missing_action(self):
        with tempfile.TemporaryDirectory() as tmp:
            for i,extra in enumerate(('<param name="Krita/erase">true</param>',
                                      '<param name="CompositeOp">unsupported-particle-composite</param>',
                                      # 999bb902b admits wide populations on the native clock; out-of-range count is still rejected.
                                      '<param name="Particle/count">501</param>',
                                      TIMER+'<param name="PaintOpSettings/ignoreSpacing">true</param>')):
                with self.subTest(extra=extra),self.assertRaises(ValueError):
                    preset(source(None,extra),'p.kpp',Catalog(Path(tmp)/str(i)),{},timed_input=True)
            for action in ('','0','3','invalid'):
                with self.subTest(action=action),self.assertRaisesRegex(ValueError,'Particle PaintingMode'):
                    preset(source(action),'p.kpp',Catalog(Path(tmp)/('bad'+action)),{})

    def test_build_up_mask_is_ignored_and_incomplete_wash_mask_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            for timer in ('',TIMER):
                for flag in ('true','1'):
                    extra=timer+'<param name="MaskingBrush/Enabled">'+flag+'</param>'
                    options={'timed_input':True} if timer else {}
                    result=preset(source('1',extra),'p.kpp',Catalog(Path(tmp)/str(len(list(Path(tmp).iterdir())))),{},**options)
                    self.assertNotIn('dual',result['descriptor']['behavior'])
                    self.assertEqual(result['descriptor']['behavior']['rendering']['accumulation'],'directOver')
                    self.assertTrue(any(n['feature']=='nativeIgnored.particleBuildUpMask' for n in result['compatibility']))
                    plain=preset(source('1',timer),'p.kpp',Catalog(Path(tmp)/str(len(list(Path(tmp).iterdir())))),{},**options)
                    self.assertEqual(without_id(result['descriptor']),without_id(plain['descriptor']))
                    self.assertNotEqual(result['descriptor']['id'],plain['descriptor']['id'])
                    for action in (None,'2'):
                        with self.assertRaisesRegex(ValueError,'Particle mask212 requires the native host clock' if timer else 'Missing native masking component'):
                            preset(source(action,extra),'p.kpp',Catalog(Path(tmp)/str(len(list(Path(tmp).iterdir())))),{},**options)
            with self.assertRaisesRegex(ValueError,'Missing native masking component'):
                preset(source(None,TIMER+'<param name="MaskingBrush/Enabled">true</param>'),'p.kpp',Catalog(Path(tmp)/'host195'),{},_default_input_policy=DEFAULT_NATIVE_INPUT_POLICY)
            for flag in ('false','0'):
                raw=source(None,'<param name="MaskingBrush/Enabled">'+flag+'</param>')
                d=preset(raw,'p.kpp',Catalog(Path(tmp)/flag),{})['descriptor']
                self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken')
            # Build-up ignores the mask (Qt toBool makes the text true); Wash still needs a complete mask.
            bad='<param name="MaskingBrush/Enabled">not-a-boolean</param>'
            r=preset(source('1',bad),'p.kpp',Catalog(Path(tmp)/'invalid'),{})
            self.assertNotIn('dual',r['descriptor']['behavior'])
            self.assertTrue(any(n['feature']=='nativeIgnored.particleBuildUpMask' for n in r['compatibility']))
            with self.assertRaisesRegex(ValueError,'Missing native masking component'):
                preset(source('2',bad),'p.kpp',Catalog(Path(tmp)/'invalid2'),{})

if __name__=='__main__':unittest.main()
