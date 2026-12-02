"""Pixel184/185 old portable records survive the canonical curve correction.

Pinned Krita: KisStandardOptionData marks Opacity and Flow NotCheckable;
KisKritaSensorPack::read enables them, defaults UseCurve to true and activates
pressure if no sensor is serialized. This applies to each Pixel component.
The historical importer below is loaded with present dependencies, so this
is a targeted portable-compatibility witness, not an isolated old checkout.
"""
import base64, json, subprocess, tempfile, unittest
from pathlib import Path
from brush_contract import Catalog
from convert import portable_bundle
from krita_import import preset
import test_animated_alpha_child184 as fixture184
from test_sketch_gih174 import pipe174
BUILDUP_MASK_872='#872 line 138: Krita never paints the masking brush in Build-up, so this historical Build-up dual scope is unreachable'

class AnimatedLegacyCurves872(unittest.TestCase):
 @unittest.skip(BUILDUP_MASK_872)
 def test_new_kpp_pressure_and_existing_portable_records(self):
  ns={'__name__':'historical_import'}
  source=subprocess.check_output(['git','show','d125af03c:scripts/brush-import/krita_import.py'])
  exec(compile(source,'historical_import.py','exec'),ns)
  for selector,version in (('constant',184),('random',185)):
   with self.subTest(selector=selector),tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);raw=fixture184.AnimatedAlphaChild184Tests().raw();resources={'own184.gih':pipe174(selector)}
    old_catalog=Catalog(root/'old');old=ns['preset'](raw,'Old.kpp',old_catalog,resources);old_catalog.brushes.append(old)
    new=preset(raw,'Old.kpp',Catalog(root/'new'),resources)
    self.assertEqual(old['descriptor']['version'],version);self.assertEqual(new['descriptor']['version'],version)
    for record,curve in ((old,[[0,1],[1,1]]),(new,[[0,0],[1,1]])):
     d=record['descriptor']
     for component in (d,d['behavior']['dual']['brush']):
      for key in ('opacityByPressure','flowByPressure'):self.assertEqual(component[key],curve)
    self.assertNotEqual(old['descriptor']['id'],new['descriptor']['id'])
    library=old_catalog.write();assets={a['id']:base64.b64encode((old_catalog.output/a['file']).read_bytes()).decode() for a in library['assets']}
    path=root/'legacy.json';path.write_text(json.dumps({'library':library,'assets':assets}));out=Catalog(root/'portable')
    portable_bundle(path,out);self.assertEqual(out.write(),library)
