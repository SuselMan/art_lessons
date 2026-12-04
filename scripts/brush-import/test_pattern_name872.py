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
 def test_empty_pat_header_uses_filename_as_name_before_embedded(self):
  extra='<param name="Texture/Pattern/Name">empty.pat</param><param name="Texture/Pattern/Pattern">'+base64.b64encode(raster('PNG',(255,)*6)).decode()+'</param>'
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('',extra)),('patterns/empty.pat',pat(''))]);self.assertEqual(c.skipped,[])
   row=c.brushes[0];aid=row['descriptor']['texture']['id'];self.assertEqual((c.output/c.assets[aid]['file']).read_bytes(),bytes([0,64,128,255]))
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
 def test_duplicate_name_fails_before_any_full_pat_read(self):
  from unittest.mock import patch
  from krita_import import _ArchiveResource
  extra='<param name="Texture/Pattern/Name">Target</param>'
  def forbidden(_):raise AssertionError('ambiguous PAT body was read')
  with tempfile.TemporaryDirectory() as tmp,patch.object(_ArchiveResource,'__call__',forbidden):
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('',extra)),('patterns/a.pat',pat('Target')),('patterns/b.pat',pat('Target'))])
   self.assertEqual(c.brushes,[]);self.assertIn('Ambiguous Krita pattern name',c.skipped[0]['reasons'][0])
 def test_unresolved_name_falls_back_to_embedded(self):
  extra='<param name="Texture/Pattern/Name">Target</param><param name="Texture/Pattern/Pattern">'+base64.b64encode(raster('PNG',(255,)*6)).decode()+'</param>';source=preset_file('',extra)
  # 3a80b5e0c: Krita falls back to the embedded payload on a name-only miss.
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',source)]);self.assertEqual(c.skipped,[]);self.assertEqual(len(c.brushes),1);t=c.brushes[0]['descriptor']['texture'];self.assertEqual(t['patternSize'],{'width':3,'height':2});self.assertIn(t['id'],c.assets)
 def test_name_does_not_scan_brush_namespace(self):
  extra='<param name="Texture/Pattern/Name">Target</param>'
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('',extra)),('brushes/a.pat',pat('Target'))]);self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
 def test_unmatched_and_invalid_pat_names_are_cached_across_presets(self):
  from unittest.mock import patch
  from zipfile import ZipFile
  from krita_import import _ArchiveResource
  counts={};opens={};original=_ArchiveResource.__call__;open_original=ZipFile.open
  def counted(value):counts[value.name]=counts.get(value.name,0)+1;return original(value)
  def opened(archive,name,*args,**kwargs):
   if isinstance(name,str) and name.startswith('patterns/'):opens[name]=opens.get(name,0)+1
   return open_original(archive,name,*args,**kwargs)
  extra='<param name="Texture/Pattern/Name">Target</param>';source=preset_file('',extra)
  with tempfile.TemporaryDirectory() as tmp,patch.object(_ArchiveResource,'__call__',counted),patch.object(ZipFile,'open',opened):
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',source),('paintoppresets/b.kpp',source),('patterns/wanted.pat',pat('Target')),('patterns/unmatched.pat',pat('Other')),('patterns/bad.pat',b'invalid')])
   self.assertEqual(c.skipped,[]);self.assertEqual(len(c.brushes),2)
   self.assertIsNone(counts.get('patterns/unmatched.pat'));self.assertIsNone(counts.get('patterns/bad.pat'));self.assertEqual(counts.get('patterns/wanted.pat'),2)
   self.assertEqual(opens.get('patterns/unmatched.pat'),1);self.assertEqual(opens.get('patterns/bad.pat'),1)
 def test_long_header_name_does_not_enter_bounded_index(self):
  from krita_import import _valid_pat_header_name
  data=pat('x'*4097);self.assertIsNone(_valid_pat_header_name(data,len(data)))
 def test_unrepresentable_name_lookup_fails_before_embedded_fallback(self):
  for requested in ('x'*4097,'\ufffd'):
   with self.subTest(requested=requested[:4]),tempfile.TemporaryDirectory() as tmp:
    extra='<param name="Texture/Pattern/Name">'+requested+'</param><param name="Texture/Pattern/Pattern">'+base64.b64encode(raster('PNG')).decode()+'</param>'
    c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('',extra)),('patterns/wanted.pat',pat('Target'))])
    self.assertEqual(c.brushes,[]);self.assertIn('Unsupported Krita PAT name lookup',c.skipped[0]['reasons'][0])
