"""Qt getInt() is not Python float parsing on authored Grid KPPs."""
import base64,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class GridInteger872(unittest.TestCase):
 def test_noninteger_text_is_not_silently_imported(self):
  for key in ('Grid/gridWidth','Grid/gridHeight','Grid/diameter','Grid/divisionLevel','GridShape/shape'):
   for value,kind in (('4.5','string'),('1.0','string'),('1e0','bytearray')):
    with self.subTest(key=key,value=value),tempfile.TemporaryDirectory() as tmp:
     encoded=base64.b64encode(value.encode()).decode() if kind=='bytearray' else value
     raw=kpp(engine='gridbrush',resources='<param name="Grid/scale">1</param><param name="'+key+'" type="'+kind+'">'+encoded+'</param>');p=Path(tmp)/'x.kpp';p.write_bytes(raw);c=Catalog(Path(tmp)/'out');convert_krita(p,c);self.assertEqual(c.brushes,[]);self.assertIn('Unsupported non-integer Grid setting',str(c.skipped))
 def test_integral_text_and_native_zero_diameter_fallback(self):
  with tempfile.TemporaryDirectory() as tmp:
   raw=kpp(engine='gridbrush',resources='<param name="Grid/scale">1</param><param name="Grid/gridWidth"> 4 </param><param name="Grid/gridHeight">3</param><param name="Grid/diameter">0</param>');p=Path(tmp)/'x.kpp';p.write_bytes(raw);c=Catalog(Path(tmp)/'out');convert_krita(p,c);self.assertEqual(c.skipped,[]);b=c.brushes[0];self.assertEqual(b['descriptor']['grid']['width'],4);self.assertEqual(b['descriptor']['grid']['height'],3);self.assertEqual(b['sourceDefaults']['sizePx'],4)
