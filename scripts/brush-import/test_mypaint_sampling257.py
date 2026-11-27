import base64,copy,json,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from convert import validate_portable_profile
from krita_import import preset
from test_krita import kpp

def source(settings,extra=''):
 raw=json.dumps({'version':3,'settings':settings}).encode()
 return kpp(engine='mypaintbrush',resources='<param name="MyPaint/json" type="bytearray">'+base64.b64encode(raw).decode()+'</param>'+extra)
def setting(value,inputs=None):return {'base_value':value,'inputs':inputs or {}}

class MyPaintSampling257(unittest.TestCase):
 def test_bounded_smudge_remains_historical_and_wip_descriptor_is_rejected(self):
  raw=source({'smudge':setting(.8)})
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(raw,'x.kpp',Catalog(Path(tmp)),{})['descriptor'];self.assertEqual(d['version'],244);self.assertNotIn('kritaSampling',d['mypaint']);validate_portable_profile(d)
   from mypaint_sampling257 import sampling257_candidate
   self.assertTrue(sampling257_candidate(d));bad=copy.deepcopy(d);bad['version']=257;bad['mypaint']['kritaSampling']='rectangle-v1'
   with self.assertRaisesRegex(ValueError,'WIP'):validate_portable_profile(bad)
 def test_unsupported_dynamics_stay_historical_with_warning(self):
  variants=[{'smudge':setting(.8),'offset_by_random':setting(.1)}, {'smudge':setting(.8),'radius_logarithmic':setting(2,{'pressure':[[0,-1],[1,0]]})}, {'smudge':setting(.8),'radius_logarithmic':setting(5)}]
  for settings in variants:
   with self.subTest(settings=settings),tempfile.TemporaryDirectory() as tmp:
    row=preset(source(settings),'x.kpp',Catalog(Path(tmp)),{});self.assertEqual(row['descriptor']['version'],244);self.assertTrue(any(n['feature']=='mypaintSamplingLegacy' for n in row['compatibility']))
 def test_inactive_smudge_retains_historical_identity(self):
  with tempfile.TemporaryDirectory() as tmp:
   row=preset(source({'smudge':setting(0)}),'x.kpp',Catalog(Path(tmp)),{});self.assertEqual(row['descriptor']['version'],244);self.assertNotIn('kritaSampling',row['descriptor']['mypaint'])
