"""Bristle Wash EraserMode: the hair request accumulates, then merges with the eraser op."""
import base64, copy, json, tempfile, unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp
from convert import portable_bundle
from bristle_wash135 import bristle_wash135_scope

WASH='<param name="PaintOpAction">2</param>'
TIMER='<param name="PaintOpSettings/isAirbrushing">true</param><param name="PaintOpSettings/rate">30</param>'
ERASE='<param name="EraserMode">true</param>'
def hairs(aa,comp):return f'<param name="HairyBristle/antialias">{aa}</param><param name="HairyBristle/useCompositing">{comp}</param>'

class BristleWashErase872(unittest.TestCase):
 def imported(self,resources):
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp)/'a.kpp';p.write_bytes(kpp(engine='hairybrush',resources=resources));c=Catalog(Path(tmp)/'o');convert_krita(p,c)
   if not c.brushes:return None,[r for s in c.skipped for r in s['reasons']]
   record=c.brushes[0]
   c.brushes[:]=[record];library=c.write();assets={a['id']:base64.b64encode((c.output/a['file']).read_bytes()).decode() for a in library['assets']}
   path=Path(tmp)/'portable.json';path.write_text(json.dumps({'library':library,'assets':assets}));out=Catalog(Path(tmp)/'valid');portable_bundle(path,out)
   self.assertEqual(out.brushes,c.brushes)
   return record['descriptor'],[]
 def test_wash_and_timed_wash_erase(self):
  for aa,comp in (('true','false'),('true','true'),('false','false')):
   with self.subTest(aa=aa,comp=comp):
    d,_=self.imported(hairs(aa,comp)+WASH+ERASE)
    self.assertEqual((d['version'],d['behavior']['erase'],d['behavior']['rendering']['accumulation']),(281,True,'alphaDarken'))
    self.assertEqual((d['bristle']['antialias'],d['bristle']['compositing']),(aa=='true',comp=='true'))
  d,_=self.imported(hairs('true','false')+WASH+TIMER+ERASE)
  self.assertEqual((d['version'],d['behavior']['erase'],d['behavior']['rendering']['accumulation'],d['behavior']['timing']['rate']),(195,True,'alphaDarken',30.0))
 def test_plain_wash_keeps_legacy_versions_and_legacy_records_reject_erase(self):
  d,_=self.imported(hairs('true','false')+WASH)
  self.assertEqual(d['version'],135);self.assertNotIn('erase',d['behavior'])
  bad=copy.deepcopy(d);bad['behavior']['erase']=True;self.assertFalse(bristle_wash135_scope(bad))
  bad=copy.deepcopy(d);bad['version']=281;bad['behavior']['erase']=False;self.assertFalse(bristle_wash135_scope(bad))
 def test_ink_mask_and_buildup_timer_erase_stay_closed(self):
  for extra in ('<param name="HairyInk/enabled">true</param>'+WASH,'<param name="MaskingBrush/Enabled">true</param>'+WASH,'<param name="PaintOpAction">1</param>'+TIMER,WASH+'<param name="AirbrushOption/isAirbrushing">true</param>'):
   with self.subTest(extra=extra):
    d,reasons=self.imported(hairs('true','false')+extra+ERASE);self.assertIsNone(d);self.assertTrue(reasons)

if __name__=='__main__':unittest.main()
