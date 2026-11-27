"""Bounded PAT-header names after Krita checksum/filename lookup."""
import base64,hashlib,json,struct,tempfile,unittest
from pathlib import Path
from test_pattern_bundle_bmp872 import bundle,preset_file,raster

def pat(name,values=(0,64,128,255)):
 name=name.encode('utf-8')+b'\0'
 return struct.pack('>6I',24+len(name),1,2,2,1,0x47504154)+name+bytes(values)

class PatternName872(unittest.TestCase):
 def test_name_only_uses_pat_header_before_embedded(self):
  wanted=pat('Натуральная');embedded=raster('PNG',(255,)*6)
  extra='<param name="Texture/Pattern/Name">Натуральная</param><param name="Texture/Pattern/Pattern">'+base64.b64encode(embedded).decode()+'</param>'
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('',extra)),('patterns/unrelated-filename.pat',wanted)])
   self.assertEqual(c.skipped,[]);row=c.brushes[0];self.assertTrue(any(n['feature']=='patternNameLookup' for n in row['compatibility']))
   aid=row['descriptor']['texture']['id'];self.assertEqual((c.output/c.assets[aid]['file']).read_bytes(),bytes([0,64,128,255]))
   from brush_contract import Catalog
   from convert import portable_bundle
   envelope={'library':c.write(),'assets':{a:base64.b64encode((c.output/v['file']).read_bytes()).decode() for a,v in c.assets.items()}};f=Path(tmp)/'portable.json';f.write_text(json.dumps(envelope));target=Catalog(Path(tmp)/'copy');portable_bundle(f,target);self.assertEqual(target.brushes,c.brushes)
 def test_md5_wins_and_filename_precludes_name_fallback(self):
  named=pat('Target');other=pat('Other',(255,)*4);digest=hashlib.md5(other).hexdigest()
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);outputs=[]
   for i,(filename,md5) in enumerate((('',digest),('missing.pat',''))):
    p=root/str(i);p.mkdir();extra='<param name="Texture/Pattern/Name">Target</param><param name="Texture/Pattern/PatternMD5Sum">'+md5+'</param>'
    c=bundle(p,[('paintoppresets/a.kpp',preset_file(filename,extra)),('patterns/a.pat',named),('patterns/b.pat',other)])
    if i==1:self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped);continue
    self.assertEqual(c.skipped,[]);row=c.brushes[0];self.assertFalse(any(n['feature']=='patternNameLookup' for n in row['compatibility']));aid=row['descriptor']['texture']['id'];self.assertEqual((c.output/c.assets[aid]['file']).read_bytes(),bytes([255]*4))
 def test_different_patterns_with_same_name_fail_closed(self):
  extra='<param name="Texture/Pattern/Name">Target</param>'
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('',extra)),('patterns/a.pat',pat('Target')),('patterns/b.pat',pat('Target',(255,)*4))])
   self.assertEqual(c.brushes,[]);self.assertIn('Ambiguous Krita pattern name',c.skipped[0]['reasons'][0])
 def test_name_does_not_scan_brush_namespace(self):
  extra='<param name="Texture/Pattern/Name">Target</param>'
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('',extra)),('brushes/a.pat',pat('Target'))]);self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
