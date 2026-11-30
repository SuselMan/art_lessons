"""Native hatching option/preference flags are QVariant booleans."""
import base64, copy, tempfile, unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset
from test_krita import kpp

class HatchingQtFlags872(unittest.TestCase):
 def test_qt_true_flags_on_ordinary_root_preserve_source_identity(self):
  flags=('antialias','opaquebackground','subpixelprecision','nocrosshatching','perpendicular','minusthenplus','plusthenminus','moirepattern')
  for flag in flags:
   with self.subTest(flag=flag), tempfile.TemporaryDirectory() as tmp:
    baseline=None; ids=[]
    for i,(kind,value) in enumerate((('string','true'),('string','no'),('string',' false '),('bytearray','yes'),('bytearray',' 0 '))):
     extra='<param name="Hatching/bool_nocrosshatching">false</param>' if flag in ('perpendicular','minusthenplus','plusthenminus','moirepattern') else ''
     encoded=base64.b64encode(value.encode()).decode() if kind=='bytearray' else value
     extra+='<param name="Hatching/bool_'+flag+'" type="'+kind+'">'+encoded+'</param>'
     d=copy.deepcopy(preset(kpp(engine='hatchingbrush',resources=extra),'flag.kpp',Catalog(Path(tmp)/str(i)),{})['descriptor'])
     ids.append(d.pop('id'))
     if baseline is None: baseline=d
     else: self.assertEqual(d,baseline)
    self.assertEqual(len(set(ids)),len(ids))

 def test_false_flags_remain_false(self):
  with tempfile.TemporaryDirectory() as tmp:
   for i,value in enumerate(('false','FALSE','0','')):
    extra='<param name="Hatching/bool_antialias">'+value+'</param>'
    d=preset(kpp(engine='hatchingbrush',resources=extra),'false.kpp',Catalog(Path(tmp)/str(i)),{})['descriptor']
    self.assertFalse(d['hatching']['antialias'])
