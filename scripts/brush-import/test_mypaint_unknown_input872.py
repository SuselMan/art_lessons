"""Pinned libmypaint applies known input prefixes before rejecting a setting."""
import base64, copy, json, tempfile, unittest
from pathlib import Path
from brush_contract import Catalog, finalize_identity
from convert import portable_bundle
from krita_import import preset
from mypaint_import import SETTINGS, could_register_raw_myb, mypaint_preset
from test_krita import kpp

def raw(settings):
    return json.dumps({'version':3,'settings':settings}).encode()

def embedded(data,catalog):
    b64=base64.b64encode(data).decode()
    source=kpp(engine='mypaintbrush',resources='<param name="MyPaint/json" type="bytearray">'+b64+'</param>')
    return preset(source,'own.kpp',catalog,{}),source

class MyPaintUnknownInput872(unittest.TestCase):
 def test_prefix_and_later_settings_are_retained_in_both_source_contexts(self):
  settings={'radius_logarithmic':{'base_value':2.5,'inputs':{'pressure':[[0,-1],[1,0]],'future':[[0,0],[1,1]],'speed1':[[0,0],[1,2]]}},'hardness':{'base_value':.6,'inputs':{}}}
  data=raw(settings)
  with tempfile.TemporaryDirectory() as tmp:
   for is_embedded in (False,True):
    c=Catalog(Path(tmp)/str(is_embedded))
    if is_embedded:record,source=embedded(data,c)
    else:record=mypaint_preset(data,'own.myb',c);source=data
    rows=record['descriptor']['mypaint']['settings']
    radius=next(x for x in rows if x['id']==3)
    self.assertEqual(radius,{'id':3,'base':2.5,'inputs':[{'id':0,'points':[[0,-1],[1,0]]}]})
    self.assertTrue(any(n['feature']=='mypaintUnknownInput' and n['status']=='approximate' for n in record['compatibility']))
    self.assertEqual(finalize_identity(copy.deepcopy(record['descriptor']),source)['id'],record['descriptor']['id'])
    c.brushes.append(record);p=Path(tmp)/('portable'+str(is_embedded)+'.json');p.write_text(json.dumps({'library':c.write(),'assets':{}}))
    reopened=Catalog(Path(tmp)/('restored'+str(is_embedded)));portable_bundle(p,reopened);self.assertEqual(reopened.brushes,c.brushes)
 def test_incomplete_only_fails_standalone_but_kpp_keeps_base_and_default_mappings(self):
  data=raw({'opaque_multiply':{'base_value':.7,'inputs':{'future':[], 'pressure':[[0,1],[1,1]]}}})
  with tempfile.TemporaryDirectory() as tmp:
   with self.assertRaisesRegex(ValueError,'processed completely'):mypaint_preset(data,'own.myb',Catalog(Path(tmp)/'raw'))
   record,_=embedded(data,Catalog(Path(tmp)/'embedded'))
   row=next(x for x in record['descriptor']['mypaint']['settings'] if x['id']==1)
   # No mapping update is emitted: grafetto_create uses from_defaults, so
   # opaque_multiply's default pressure mapping remains intact.
   self.assertEqual(row,{'id':1,'base':.7,'inputs':[]})
 def test_success_requires_one_fully_processed_setting_and_ignores_later_input(self):
  for settings in ({'hardness':{'base_value':.4,'inputs':{'future':[]}}},
                   {'hardness':{'base_value':.4,'inputs':{'future':[]}},'future_setting':{}}):
   with tempfile.TemporaryDirectory() as tmp,self.assertRaisesRegex(ValueError,'processed completely'):
    mypaint_preset(raw(settings),'own.myb',Catalog(Path(tmp)))
  settings={'hardness':{'base_value':.4,'inputs':{'future':[], 'pressure':'not inspected'}},'opaque':{'base_value':.5,'inputs':{}}}
  with tempfile.TemporaryDirectory() as tmp:
   result=mypaint_preset(raw(settings),'own.myb',Catalog(Path(tmp)))
   self.assertEqual(len(result['descriptor']['mypaint']['settings']),2)
 def test_unknown_rate_input_does_not_start_timer(self):
  settings={'dabs_per_second':{'base_value':0,'inputs':{'future':[], 'pressure':[[0,0],[1,30]]}},'hardness':{'base_value':.5,'inputs':{}}}
  with tempfile.TemporaryDirectory() as tmp:
   r=mypaint_preset(raw(settings),'own.myb',Catalog(Path(tmp)))
   self.assertNotIn('timing',r['descriptor']['behavior'])
 def test_rate_mapping_before_unknown_enables_timer_but_after_is_ignored(self):
  curve=[[0,0],[1,30]]
  for mappings,expected in (({'pressure':curve,'future':[]},True),({'future':[],'pressure':curve},False)):
   with self.subTest(expected=expected),tempfile.TemporaryDirectory() as tmp:
    settings={'dabs_per_second':{'base_value':0,'inputs':mappings},'hardness':{'base_value':.5,'inputs':{}}}
    r=mypaint_preset(raw(settings),'own.myb',Catalog(Path(tmp)))
    row=next(s for s in r['descriptor']['mypaint']['settings'] if s['id']==8)
    self.assertEqual(row['inputs'],[{'id':0,'points':curve}] if expected else [])
    self.assertEqual('timing' in r['descriptor']['behavior'],expected)
 def test_paint_mode_prefix_and_krita_legacy_policy(self):
  curve=[[0,0],[1,.5]]
  for mappings,active in (({'pressure':curve,'future':[]},True),({'future':[],'pressure':curve},False)):
   settings={'paint_mode':{'base_value':0,'inputs':mappings},'hardness':{'base_value':.5,'inputs':{}}}
   with self.subTest(active=active),tempfile.TemporaryDirectory() as tmp:
    if active:
     with self.assertRaisesRegex(ValueError,'Unsupported MyPaint mode'):
      mypaint_preset(raw(settings),'own.myb',Catalog(Path(tmp)/'standalone'))
    else:
     result=mypaint_preset(raw(settings),'own.myb',Catalog(Path(tmp)/'standalone'))
     self.assertEqual(result['descriptor']['version'],55)
    result,_=embedded(raw(settings),Catalog(Path(tmp)/'embedded'))
    row=next(s for s in result['descriptor']['mypaint']['settings'] if s['id']==63)
    self.assertEqual(row['inputs'],[{'id':0,'points':curve}] if active else [])
    self.assertEqual(result['descriptor']['mypaint'].get('surfacePolicy'),'krita-legacy-v1' if active else None)
    # 8f0c47698: an untimed root KPP v55 record carries the native tilt policy as v244.
    self.assertEqual(result['descriptor']['version'],156 if active else 244)
 def test_explicit_empty_pressure_mapping_before_unknown_clears_default(self):
  for mappings,expected in (({'pressure':[],'future':[]},[{'id':0,'points':[]}]),({'future':[],'pressure':[]},[])):
   with self.subTest(mappings=mappings),tempfile.TemporaryDirectory() as tmp:
    settings={'opaque_multiply':{'base_value':.7,'inputs':mappings},'hardness':{'base_value':.5,'inputs':{}}}
    for is_embedded in (False,True):
     c=Catalog(Path(tmp)/str(is_embedded))
     r=embedded(raw(settings),c)[0] if is_embedded else mypaint_preset(raw(settings),'own.myb',c)
     row=next(s for s in r['descriptor']['mypaint']['settings'] if s['id']==1)
     # MyPaintStrokePainter emits grafetto_mapping(..., 0) for the explicit
     # empty array; omitted pressure leaves from_defaults' mapping untouched.
     self.assertEqual(row['inputs'],expected)

 def test_krita_continues_after_malformed_setting_and_keeps_prior_writes(self):
  settings = {
      'radius_logarithmic': False,
      'dabs_per_second': {'base_value': 1},
      'hardness': {'base_value': .5, 'inputs': {'pressure': [[0, 0], [1, .2]], 'speed1': 'invalid'}},
      'opaque': {'base_value': .25, 'inputs': {}},
  }
  with tempfile.TemporaryDirectory() as tmp:
   catalog = Catalog(Path(tmp))
   for record in (embedded(raw(settings), catalog)[0],
                  mypaint_preset(raw(settings), 'own.myb', catalog, surface_policy='krita-legacy-v1')):
    rows = {row['id']: row for row in record['descriptor']['mypaint']['settings']}
    self.assertNotIn(SETTINGS['radius_logarithmic']['id'], rows)
    self.assertEqual(rows[SETTINGS['dabs_per_second']['id']]['base'], 1)
    self.assertEqual(len(rows[SETTINGS['hardness']['id']]['inputs']), 1)
    self.assertEqual(rows[SETTINGS['opaque']['id']]['base'], .25)
    self.assertIn('timing', record['descriptor']['behavior'])
  self.assertTrue(could_register_raw_myb(raw(settings)))
  self.assertFalse(could_register_raw_myb(raw({'dabs_per_second': {'base_value': 1}})))
