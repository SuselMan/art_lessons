"""KPP 5 side-loaded PAT names are available before linked texture lookup."""
import base64,hashlib,io,tempfile,unittest,xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image,PngImagePlugin
from test_pattern_bundle_bmp872 import bundle,preset_file,raster
from test_pattern_name872 import pat

def ref(payload,kind='patterns',filename='embedded.pat',md5=''):
 return '<resources><resource type="'+kind+'" filename="'+filename+'" md5sum="'+md5+'">'+base64.b64encode(payload).decode()+'</resource></resources>'

class EmbeddedPatternName872(unittest.TestCase):
 def test_kpp5_side_loaded_pat_name_beats_embedded_texture(self):
  data=pat('Target');fallback=raster('PNG',(255,)*6)
  extra='<param name="Texture/Pattern/Name">Target</param><param name="Texture/Pattern/Pattern">'+base64.b64encode(fallback).decode()+'</param>'+ref(data)
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('',extra))]);self.assertEqual(c.skipped,[])
   row=c.brushes[0];aid=row['descriptor']['texture']['id'];self.assertEqual((c.output/c.assets[aid]['file']).read_bytes(),bytes([0,64,128,255]));self.assertTrue(any(n['feature']=='patternNameLookup' for n in row['compatibility']))
 def test_kpp5_side_loaded_pattern_reads_lenient_qt_base64(self):
  data = pat('Target')
  canonical = base64.b64encode(data).decode()
  noncanonical = canonical[:5] + '!' + canonical[5:].rstrip('=')
  resource = ref(data).replace(canonical, noncanonical)
  extra = '<param name="Texture/Pattern/Name">Target</param>' + resource
  with tempfile.TemporaryDirectory() as tmp:
   result = bundle(Path(tmp), [('paintoppresets/a.kpp', preset_file('', extra))])
   self.assertEqual(result.skipped, [])
   asset_id = result.brushes[0]['descriptor']['texture']['id']
   self.assertEqual((result.output / result.assets[asset_id]['file']).read_bytes(), bytes([0,64,128,255]))
 def test_failed_link_loads_embedded_gimp_pattern(self):
  data = pat('Embedded PAT')
  extra = '<param name="Texture/Pattern/Pattern">' + base64.b64encode(data).decode() + '</param>'
  with tempfile.TemporaryDirectory() as tmp:
   result = bundle(Path(tmp), [
    ('paintoppresets/a.kpp', preset_file('absent.pat', extra)),
   ])
   self.assertEqual(result.skipped, [])
   asset_id = result.brushes[0]['descriptor']['texture']['id']
   self.assertEqual((result.output / result.assets[asset_id]['file']).read_bytes(), bytes([0,64,128,255]))
 def test_nonpattern_and_unstable_empty_name_are_not_inferred(self):
  with tempfile.TemporaryDirectory() as tmp:
   for i,(data,kind,name) in enumerate(((pat('Target'),'brushes','Target'),(pat(''),'patterns','embedded.pat'))):
    root=Path(tmp)/str(i);root.mkdir();extra='<param name="Texture/Pattern/Name">'+name+'</param>'+ref(data,kind)
    c=bundle(root,[('paintoppresets/a.kpp',preset_file('',extra))]);self.assertEqual(c.brushes,[]);self.assertIn('Unsupported unresolved Krita pattern name',c.skipped[0]['reasons'][0])
 def test_existing_exact_bundle_reference_does_not_duplicate_candidate(self):
  data=pat('Target');digest=hashlib.md5(data).hexdigest()
  extra='<param name="Texture/Pattern/Name">Target</param>'+ref(data,filename='same.pat',md5=digest)
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('',extra)),('patterns/same.pat',data)]);self.assertEqual(c.skipped,[])
 def test_sideloaded_checksum_precedes_different_bundle_name(self):
  data=pat('Different',(255,)*4);digest=hashlib.md5(data).hexdigest()
  extra='<param name="Texture/Pattern/Name">Target</param><param name="Texture/Pattern/PatternMD5Sum">'+digest+'</param>'+ref(data)
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('',extra)),('patterns/other.pat',pat('Target'))]);self.assertEqual(c.skipped,[])
   row=c.brushes[0];aid=row['descriptor']['texture']['id'];self.assertEqual((c.output/c.assets[aid]['file']).read_bytes(),bytes([255]*4));self.assertFalse(any(n['feature']=='patternNameLookup' for n in row['compatibility']))
 def test_different_same_name_is_ambiguous(self):
  extra='<param name="Texture/Pattern/Name">Target</param>'+ref(pat('Target'))
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('',extra)),('patterns/other.pat',pat('Target',(255,)*4))]);self.assertEqual(c.brushes,[]);self.assertIn('Ambiguous Krita pattern name',c.skipped[0]['reasons'][0])
 def test_legacy_22_does_not_read_sideloaded_5_resources(self):
  raw=preset_file('','<param name="Texture/Pattern/Name">Target</param>'+ref(pat('Target')));im=Image.open(io.BytesIO(raw))
  meta=PngImagePlugin.PngInfo();meta.add_text('version','2.2');meta.add_text('preset',im.info['preset'],zip=True);out=io.BytesIO();Image.new('RGB',(2,2)).save(out,format='PNG',pnginfo=meta)
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',out.getvalue())]);self.assertEqual(c.brushes,[]);self.assertIn('Unsupported unresolved Krita pattern name',c.skipped[0]['reasons'][0])
