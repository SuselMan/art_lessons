"""Grid option read defaults differ from the Grid editor's struct defaults."""
import json,tempfile,unittest,zipfile
from pathlib import Path
from brush_contract import Catalog
from convert import portable_bundle
from krita_import import convert_krita
from test_krita import kpp

def data(params):
    return kpp(engine='gridbrush',resources=''.join('<param name="Grid/'+k+'">'+v+'</param>' for k,v in params.items()))

class GridMissingDefaults872(unittest.TestCase):
 def test_missing_dimensions_and_division_follow_krita_read(self):
  # getInt missing -> 0; qMax(1,width/height), diameter=width, division=0.
  for supplied,expected in (({},(1,1,1)),({'gridWidth':'12'},(12,1,12)),({'gridHeight':'7'},(1,7,1)),({'gridWidth':'12','gridHeight':'7','diameter':'9'},(12,7,9))):
   with self.subTest(supplied=supplied),tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);f=root/'g.kpp';f.write_bytes(data({'scale':'1',**supplied}));c=Catalog(root/'out');convert_krita(f,c)
    self.assertEqual(c.skipped,[]);record=c.brushes[0];d=record['descriptor']
    self.assertEqual((d['grid']['width'],d['grid']['height'],record['sourceDefaults']['sizePx']),expected)
    self.assertEqual(d['grid']['division'],0)
    p=root/'portable.json';p.write_text(json.dumps({'library':c.write(),'assets':{}}));reopened=Catalog(root/'reopened');portable_bundle(p,reopened);self.assertEqual(reopened.brushes,c.brushes)
 def test_missing_scale_preserves_empty_grid_for_kpp_and_bundle(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);raw=data({});single=root/'g.kpp';single.write_bytes(raw);bundle=root/'g.bundle'
   with zipfile.ZipFile(bundle,'w') as z:z.writestr('paintoppresets/g.kpp',raw)
   for i,path in enumerate((single,bundle)):
    c=Catalog(root/str(i));convert_krita(path,c)
    self.assertEqual(c.skipped,[])
    record=c.brushes[0];grid=record['descriptor']['grid']
    self.assertEqual((grid['width'],grid['height'],grid['division'],grid['scale']),(1,1,0,0))
    self.assertEqual(record['sourceDefaults']['sizePx'],1)
    portable=root/'portable.json';portable.write_text(json.dumps({'library':c.write(),'assets':{}}))
    reopened=Catalog(root/'reopened');portable_bundle(portable,reopened);self.assertEqual(reopened.brushes,c.brushes)
 def test_explicit_zero_and_invalid_scale(self):
  for scale in ('0','','bad','nan','-1','.001'):
   with self.subTest(scale=scale),tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);f=root/'g.kpp';f.write_bytes(data({'scale':scale,'gridWidth':'12'}));c=Catalog(root/'out');convert_krita(f,c)
    if scale in ('0',''):
     self.assertEqual(c.skipped,[])
     self.assertEqual(c.brushes[0]['descriptor']['grid']['scale'],0)
     self.assertEqual(c.brushes[0]['sourceDefaults']['sizePx'],12)
    else:
     self.assertEqual(c.brushes,[]);self.assertIn('scale',c.skipped[0]['reasons'][0])
