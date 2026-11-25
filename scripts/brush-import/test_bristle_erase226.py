"""Fixed-hair Bristle eraser retains request coverage and rejects ink."""
import base64, copy, json, tempfile, unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset
from test_krita import kpp
from convert import portable_bundle

class BristleErase226(unittest.TestCase):
 def test_import_and_portable_scope(self):
  with tempfile.TemporaryDirectory() as tmp:
   extra='<param name="HairyBristle/antialias">true</param><param name="HairyBristle/useCompositing">true</param>'
   catalog=Catalog(Path(tmp)/'native');record=preset(kpp(engine='hairybrush',mode='erase',resources=extra),'erase.kpp',catalog,{});d=record['descriptor']
   self.assertEqual(d['version'],226);self.assertIs(d['behavior']['erase'],True);self.assertNotIn('initialization',d['bristle'])
   catalog.brushes.append(record);library=catalog.write();assets={a['id']:base64.b64encode((catalog.output/a['file']).read_bytes()).decode() for a in library['assets']};envelope={'library':library,'assets':assets}
   path=Path(tmp)/'portable.json';path.write_text(json.dumps(envelope));out=Catalog(Path(tmp)/'valid');portable_bundle(path,out);self.assertEqual(out.brushes,catalog.brushes)
   for i,patch in enumerate((lambda x:x.update(texture={}),lambda x:x['behavior'].update(dual={}),lambda x:x['behavior'].update(erase=False),lambda x:x['bristle'].update(compositing=False))):
    bad=copy.deepcopy(d);patch(bad)
    env=copy.deepcopy(envelope);env['library']['brushes'][0]['descriptor']=bad;path.write_text(json.dumps(env));out=Catalog(Path(tmp)/('bad'+str(i)))
    with self.assertRaises(ValueError):portable_bundle(path,out)
    self.assertEqual(list(out.output.iterdir()),[])
 def test_ink_and_mask_remain_closed(self):
  with tempfile.TemporaryDirectory() as tmp:
   for i,extra in enumerate(('<param name="HairyInk/enabled">true</param>','<param name="MaskingBrush/Enabled">true</param>')):
    with self.assertRaisesRegex(ValueError,'Bristle Erase226'):
     preset(kpp(engine='hairybrush',mode='erase',resources=extra),'erase.kpp',Catalog(Path(tmp)/str(i)),{})
