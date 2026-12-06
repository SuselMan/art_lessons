"""Public KPP regression for Deform's legacy host timer setting."""
import tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class DeformHostOnly872(unittest.TestCase):
 def test_legacy_true_and_explicit_airbrush_override(self):
  for value in (None,'false','true'):
   with self.subTest(value=value),tempfile.TemporaryDirectory() as tmp:
    setting='<param name="Deform/useMovementPaint">true</param>'
    if value is not None:setting+='<param name="PaintOpSettings/isAirbrushing">'+value+'</param>'
    path=Path(tmp)/'x.kpp';path.write_bytes(kpp(engine='deformbrush',mode='copy',resources=setting));catalog=Catalog(Path(tmp)/'out');convert_krita(path,catalog)
    self.assertEqual(catalog.skipped,[]);d=catalog.brushes[0]['descriptor'];timing=d['behavior'].get('timing')
    if value is None:self.assertEqual(timing,{'version':2,'rate':0,'hostRate':1,'ignoreDistanceSpacing':False,'updateSpacingBetweenDabs':False,'hostOnly':True})
    elif value=='false':self.assertIsNone(timing)
    else:self.assertEqual(timing,{'version':2,'rate':20,'hostRate':1,'ignoreDistanceSpacing':False,'updateSpacingBetweenDabs':False})
 def test_qt_flags_and_unused_engine_interval(self):
  legacy='Deform/useMovementPaint'
  modern='PaintOpSettings/isAirbrushing'
  for params,expected in [
      ([(legacy,'/w==','bytearray')], 'host'),
      ([(legacy,'false',None),(modern,' no ',None)], 'engine'),
      ([(legacy,'true',None),(modern,'MA==','bytearray'),('AirbrushOption/isAirbrushing','true',None)], 'off'),
      ([(legacy,'1',None),('PaintOpSettings/rate','0.0000003',None)], 'host'),
  ]:
   with self.subTest(params=params),tempfile.TemporaryDirectory() as tmp:
    options=''.join('<param name="'+key+'"'+(' type="'+kind+'"' if kind else '')+'>'+value+'</param>' for key,value,kind in params)
    path=Path(tmp)/'timer.kpp';path.write_bytes(kpp(engine='deformbrush',mode='copy',resources=options))
    catalog=Catalog(Path(tmp)/'out');convert_krita(path,catalog);self.assertEqual(catalog.skipped,[])
    timing=catalog.brushes[0]['descriptor']['behavior'].get('timing')
    if expected=='off':self.assertIsNone(timing)
    elif expected=='host':
     self.assertTrue(timing['hostOnly']);self.assertEqual(timing['rate'],0)
     self.assertEqual(timing['hostRate'],float(dict((key,value) for key,value,_ in params).get('PaintOpSettings/rate',1)))
    else:self.assertNotIn('hostOnly',timing);self.assertEqual(timing['rate'],20)
 def test_rgb_composite_retains_native_timer_with_old_data(self):
  with tempfile.TemporaryDirectory() as tmp:
   settings='<param name="PaintOpSettings/isAirbrushing">true</param><param name="Deform/useOldData">true</param>'
   path=Path(tmp)/'timer.kpp'
   path.write_bytes(kpp(engine='deformbrush',mode='destination-atop',resources=settings))
   catalog=Catalog(Path(tmp)/'out')
   convert_krita(path,catalog)
   self.assertEqual(catalog.skipped,[])
   brush=catalog.brushes[0]['descriptor']
   self.assertEqual(brush['deform']['composite'],'pixelDestinationAtop')
   self.assertEqual(brush['deform']['sourcePolicy'],'canonical-begin-v1')
   self.assertEqual(brush['behavior']['timing']['version'],2)
if __name__=='__main__':unittest.main()
