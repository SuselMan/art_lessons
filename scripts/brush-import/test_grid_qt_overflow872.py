"""Qt5 QVariant::toInt narrowing tested through genuine Grid KPP imports."""
import base64,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class GridQtOverflow872(unittest.TestCase):
 def test_qstring_and_bytearray_unicode_space_have_distinct_qt_results(self):
  for whitespace in ('\u00a0','\u2003','\u202f','\u0085'):
   for kind,expected in (('string',2),('bytearray',1)):
    with self.subTest(whitespace=ascii(whitespace),kind=kind),tempfile.TemporaryDirectory() as tmp:
     value=whitespace+'2'+whitespace;value=base64.b64encode(value.encode()).decode() if kind=='bytearray' else value
     raw=kpp(engine='gridbrush',resources='<param name="Grid/scale">1</param><param name="Grid/gridWidth" type="'+kind+'">'+value+'</param>');p=Path(tmp)/'x.kpp';p.write_bytes(raw);c=Catalog(Path(tmp)/'out');convert_krita(p,c);self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['grid']['width'],expected)
 def test_narrowing_and_int64_overflow_keep_original_identity(self):
  for key in ('Grid/gridWidth','Grid/gridHeight','Grid/diameter','Grid/divisionLevel','GridShape/shape'):
   for value,kind,normalized in (('4294967296','string','0'),('4294967298','bytearray','2'),('9223372036854775808','string','0'),('-9223372036854775809','bytearray','0')):
    with self.subTest(key=key,value=value),tempfile.TemporaryDirectory() as tmp:
     rows=[]
     for i,text in enumerate((value,normalized)):
      encoded=base64.b64encode(text.encode()).decode() if kind=='bytearray' else text
      width='' if key=='Grid/gridWidth' else '<param name="Grid/gridWidth">7</param>'
      raw=kpp(engine='gridbrush',resources='<param name="Grid/scale">1</param>'+width+'<param name="'+key+'" type="'+kind+'">'+encoded+'</param>');p=Path(tmp)/(str(i)+'.kpp');p.write_bytes(raw);c=Catalog(Path(tmp)/('out'+str(i)));convert_krita(p,c);self.assertEqual(c.skipped,[]);b=c.brushes[0];d=b['descriptor'];rows.append((d.pop('id'),d,b['sourceDefaults']))
     self.assertNotEqual(rows[0][0],rows[1][0]);self.assertEqual(rows[0][1:],rows[1][1:])
 def test_signed_narrowing_clamps_or_rejects_according_to_result(self):
  for key,value,expected in (('Grid/gridWidth','2147483648',1),('Grid/diameter','4294967295',1),('Grid/diameter','4294967296',7),('Grid/gridWidth','-2147483649',None)):
   with self.subTest(key=key,value=value),tempfile.TemporaryDirectory() as tmp:
    width='' if key=='Grid/gridWidth' else '<param name="Grid/gridWidth">7</param>'
    raw=kpp(engine='gridbrush',resources='<param name="Grid/scale">1</param>'+width+'<param name="'+key+'">'+value+'</param>');p=Path(tmp)/'x.kpp';p.write_bytes(raw);c=Catalog(Path(tmp)/'out');convert_krita(p,c)
    if expected is None:self.assertTrue(c.skipped);self.assertEqual(c.brushes,[])
    else:self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['sourceDefaults']['sizePx'],expected)
