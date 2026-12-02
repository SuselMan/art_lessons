import unittest,tempfile,copy,json
from pathlib import Path
from test_krita import kpp
from krita_import import preset
from brush_contract import Catalog
from convert import portable_bundle
class Pattern158Tests(unittest.TestCase):
 def test_native_requirement_preserves_bytes_identity_and_old_foreground(self):
  with tempfile.TemporaryDirectory()as directory:
   c=Catalog(Path(directory));raw=kpp(engine='experimentbrush',resources='<param name="Experiment/fillType">1</param>');a=preset(raw,'pattern.kpp',c,{});self.assertEqual(a['descriptor']['version'],158);self.assertEqual(a['descriptor']['experiment']['patternPolicy'],'captured-world-repeat-v1');self.assertEqual(c.assets,{})
   old=preset(kpp(engine='experimentbrush'),'old.kpp',c,{});self.assertEqual(old['descriptor']['version'],50);self.assertNotIn('fill',old['descriptor']['experiment']);self.assertNotEqual(a['descriptor']['id'],old['descriptor']['id'])
   for field in['<param name="Experiment/fillType">2</param>','<param name="Experiment/fillType">1</param><param name="PaintOpSettings/isAirbrushing">true</param>']:
    with self.assertRaises(ValueError):preset(kpp(engine='experimentbrush',resources=field),'invalid.kpp',c,{})
 def test_eraser_mode_overrides_composite_and_keeps_native_fill(self):
  with tempfile.TemporaryDirectory() as directory:
   catalog=Catalog(Path(directory))
   for fill in (0,1):
    settings=(f'<param name="Experiment/fillType">{fill}</param>'
              '<param name="EraserMode" type="internal">TRUE</param>')
    raw=kpp(engine='experimentbrush', mode='multiply', resources=settings)
    descriptor=preset(raw,'eraser.kpp',catalog,{})['descriptor']
    self.assertEqual(descriptor['version'],292)
    self.assertIs(descriptor['behavior']['erase'],True)
    self.assertEqual(descriptor['experiment'].get('fill'),'canvasPattern' if fill else None)
   raw=kpp(engine='experimentbrush', mode='erase')
   self.assertIs(preset(raw,'erase-op.kpp',catalog,{})['descriptor']['behavior']['erase'],True)
 def test_wash_composite_survives_portable_import_with_both_fill_sources(self):
  from krita_import import convert_krita
  with tempfile.TemporaryDirectory() as directory:
   root=Path(directory)
   native=Catalog(root/'native')
   for fill in (0,1):
    settings=f'<param name="Experiment/fillType">{fill}</param>'
    path=root/f'fill-{fill}.kpp'
    path.write_bytes(kpp(engine='experimentbrush',mode='multiply',resources=settings))
    convert_krita(path,native)
   bundle=root/'bundle.json'
   bundle.write_text(json.dumps({'library':native.write(),'assets':{}}))
   out=Catalog(root/'out')
   portable_bundle(bundle,out)
   self.assertEqual(len(out.brushes),2)
   for brush in out.brushes:
    self.assertEqual(brush['descriptor']['behavior']['rendering']['blendMode'],'multiply')

 def test_native_clock_preserves_experiment_fill_and_wash_operator(self):
  from krita_import import convert_krita
  with tempfile.TemporaryDirectory() as directory:
   root=Path(directory)
   native=Catalog(root/'native')
   for fill in (0,1):
    for mode in ('erase','multiply','grain_merge'):
     path=root/f'timed-{fill}-{mode}.kpp'
     fields=(f'<param name="Experiment/fillType">{fill}</param>'
             '<param name="PaintOpSettings/isAirbrushing">true</param>'
             '<param name="PaintOpSettings/rate">20</param>')
     path.write_bytes(kpp(engine='experimentbrush',mode=mode,resources=fields))
     convert_krita(path,native)
   self.assertFalse(native.skipped)
   bundle=root/'bundle.json'
   bundle.write_text(json.dumps({'library':native.write(),'assets':{}}))
   out=Catalog(root/'out')
   portable_bundle(bundle,out)
   self.assertEqual(len(out.brushes),6)
   for brush in out.brushes:
    descriptor=brush['descriptor']
    behavior=descriptor['behavior']
    self.assertEqual(descriptor['version'],195)
    self.assertEqual(behavior['timing']['hostRate'],20)
    if descriptor['experiment'].get('composite') is not None:
     self.assertEqual(descriptor['experiment']['composite'],'grainMerge')
     self.assertNotIn('erase',behavior)
    self.assertEqual(behavior['rendering']['blendMode'],'normal' if behavior.get('erase') or descriptor['experiment'].get('composite') else 'multiply')
   self.assertEqual(sum(b['descriptor']['experiment'].get('composite')=='grainMerge' for b in out.brushes),2)

 def test_portable_policy_negatives_are_before_outputs(self):
  with tempfile.TemporaryDirectory()as directory:
   root=Path(directory);d=preset(kpp(engine='experimentbrush',resources='<param name="Experiment/fillType">1</param>'),'pattern.kpp',Catalog(root),{})['descriptor']
   for change in[lambda b:b.update(version=157),lambda b:b['experiment'].pop('patternPolicy'),lambda b:b['behavior'].update(erase=True),lambda b:b.update(model='mixer')]:
    bad=copy.deepcopy(d);change(bad);path=root/'bad.grafetto-brushes.json';path.write_text(json.dumps({'library':{'schemaVersion':1,'brushes':[{'name':'own','source':'qa','warnings':[],'descriptor':bad}],'assets':[],'skipped':[]},'assets':{}}));out=root/'out';out.mkdir(exist_ok=True)
    with self.assertRaises(ValueError):portable_bundle(path,Catalog(out))
    self.assertEqual(list(out.iterdir()),[])
