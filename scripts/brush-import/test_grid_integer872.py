"""Qt getInt() is not Python float parsing on authored Grid KPPs."""
import base64,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class GridInteger872(unittest.TestCase):
 def test_noninteger_text_follows_native_qt_zero_and_grid_fallback(self):
  for key in ('Grid/gridWidth','Grid/gridHeight','Grid/diameter','Grid/divisionLevel','GridShape/shape'):
   for value,kind in (('4.5','string'),('1.0','string'),('1e0','bytearray'),('bad','bytearray')):
    with self.subTest(key=key,value=value),tempfile.TemporaryDirectory() as tmp:
     records=[]
     for index,text in enumerate((value,'1' if key in ('Grid/gridWidth','Grid/gridHeight') else '0')):
      encoded=base64.b64encode(text.encode()).decode() if kind=='bytearray' else text
      width='' if key=='Grid/gridWidth' else '<param name="Grid/gridWidth">7</param>'
      raw=kpp(engine='gridbrush',resources='<param name="Grid/scale">1</param>'+width+'<param name="'+key+'" type="'+kind+'">'+encoded+'</param>');p=Path(tmp)/(str(index)+'.kpp');p.write_bytes(raw);c=Catalog(Path(tmp)/('out'+str(index)));convert_krita(p,c);self.assertEqual(c.skipped,[]);b=c.brushes[0];d=b['descriptor'];records.append((d.pop('id'),d,b['sourceDefaults']))
     self.assertNotEqual(records[0][0],records[1][0]);self.assertEqual(records[0][1:],records[1][1:])
     if key=='Grid/diameter':self.assertEqual(records[0][2]['sizePx'],7)
 def test_integral_text_and_native_zero_diameter_fallback(self):
  with tempfile.TemporaryDirectory() as tmp:
   raw=kpp(engine='gridbrush',resources='<param name="Grid/scale">1</param><param name="Grid/gridWidth"> 4 </param><param name="Grid/gridHeight">3</param><param name="Grid/diameter">0</param>');p=Path(tmp)/'x.kpp';p.write_bytes(raw);c=Catalog(Path(tmp)/'out');convert_krita(p,c);self.assertEqual(c.skipped,[]);b=c.brushes[0];self.assertEqual(b['descriptor']['grid']['width'],4);self.assertEqual(b['descriptor']['grid']['height'],3);self.assertEqual(b['sourceDefaults']['sizePx'],4)
 def test_nonpositive_dimensions_and_negative_diameter_match_native_clamp(self):
  for key,value,kind,expected in (('Grid/gridWidth','0','string','1'),('Grid/gridWidth','-2','bytearray','1'),('Grid/gridHeight','-2147483648','string','1'),('Grid/diameter','-2','bytearray','1'),('Grid/diameter','0','string','0')):
   with self.subTest(key=key,value=value),tempfile.TemporaryDirectory() as tmp:
    rows=[]
    for index,text in enumerate((value,expected)):
     encoded=base64.b64encode(text.encode()).decode() if kind=='bytearray' else text
     width='' if key=='Grid/gridWidth' else '<param name="Grid/gridWidth">7</param>'
     raw=kpp(engine='gridbrush',resources='<param name="Grid/scale">1</param>'+width+'<param name="'+key+'" type="'+kind+'">'+encoded+'</param>');p=Path(tmp)/(str(index)+'.kpp');p.write_bytes(raw);c=Catalog(Path(tmp)/('out'+str(index)));convert_krita(p,c);self.assertEqual(c.skipped,[]);record=c.brushes[0];d=record['descriptor'];rows.append((d.pop('id'),d,record['sourceDefaults']))
    self.assertEqual(rows[0][1:],rows[1][1:])
    if value!=expected:self.assertNotEqual(rows[0][0],rows[1][0])
    if key=='Grid/diameter':self.assertEqual(rows[0][2]['sizePx'],7 if value=='0' else 1)
