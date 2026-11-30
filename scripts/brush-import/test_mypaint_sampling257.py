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
 def test_smudge_import_preserves_dynamic_radius_and_omits_active_lock_alpha(self):
  variants=[{}, {'offset_by_random':setting(.1)}, {'radius_logarithmic':setting(2,{'pressure':[[0,-1],[1,0]]})}, {'radius_logarithmic':setting(5)}]
  for variant in variants:
   with self.subTest(variant=variant),tempfile.TemporaryDirectory() as tmp:
    row=preset(source({'smudge':setting(.8),'lock_alpha':setting(1),**variant}),'x.kpp',Catalog(Path(tmp)),{})
    d=row['descriptor'];self.assertEqual(d['version'],257);self.assertEqual(d['mypaint']['kritaSampling'],'rectangle-v1')
    validate_portable_profile(d)
    from mypaint_import import SETTINGS
    self.assertFalse(any(s['id']==SETTINGS['lock_alpha']['id'] for s in d['mypaint']['settings']))
    bad=copy.deepcopy(d);del bad['mypaint']['kritaSampling']
    with self.assertRaisesRegex(ValueError,'sampling257'):validate_portable_profile(bad)
 def test_inactive_smudge_retains_historical_identity(self):
  with tempfile.TemporaryDirectory() as tmp:
   row=preset(source({'smudge':setting(0)}),'x.kpp',Catalog(Path(tmp)),{});self.assertEqual(row['descriptor']['version'],244);self.assertNotIn('kritaSampling',row['descriptor']['mypaint'])
