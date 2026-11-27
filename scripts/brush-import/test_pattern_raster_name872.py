"""KoResource filename-based names for bounded bundle raster patterns."""
import base64,hashlib,json,tempfile,unittest
from pathlib import Path
from test_pattern_bundle_bmp872 import bundle,preset_file,raster
from test_pattern_name872 import pat

class PatternRasterName872(unittest.TestCase):
 def test_png_bmp_tiff_names_precede_embedded(self):
  expected=bytes([0,64,128,0,192,255,32,0]+[0]*8)
  with tempfile.TemporaryDirectory() as tmp:
   for i,(fmt,ext) in enumerate((('PNG','png'),('BMP','bmp'),('TIFF','tif'),('TIFF','tiff'))):
    with self.subTest(fmt=fmt,ext=ext):
     root=Path(tmp)/str(i);root.mkdir();name='named.'+ext
     extra='<param name="Texture/Pattern/Name">'+name+'</param><param name="Texture/Pattern/Pattern">'+base64.b64encode(raster('PNG',(255,)*6)).decode()+'</param>'
     c=bundle(root,[('paintoppresets/a.kpp',preset_file('',extra)),('patterns/'+name,raster(fmt))]);self.assertEqual(c.skipped,[])
     row=c.brushes[0];aid=row['descriptor']['texture']['id'];self.assertEqual((c.output/c.assets[aid]['file']).read_bytes(),expected);self.assertTrue(any(n['feature']=='patternNameLookup' for n in row['compatibility']))
     from brush_contract import Catalog
     from convert import portable_bundle
     payload={'library':c.write(),'assets':{a:base64.b64encode((c.output/v['file']).read_bytes()).decode() for a,v in c.assets.items()}};f=root/'out.json';f.write_text(json.dumps(payload));other=Catalog(root/'copy');portable_bundle(f,other);self.assertEqual(other.brushes,c.brushes)
 def test_md5_precedes_name_and_nonempty_filename_does_not_fall_back_to_name(self):
  first=raster('PNG');second=raster('PNG',(255,)*6);digest=hashlib.md5(first).hexdigest()
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   for i,(filename,checksum) in enumerate((('',digest),('missing.png',''))):
    p=root/str(i);p.mkdir();extra='<param name="Texture/Pattern/Name">second.png</param><param name="Texture/Pattern/PatternMD5Sum">'+checksum+'</param>'
    c=bundle(p,[('paintoppresets/a.kpp',preset_file(filename,extra)),('patterns/first.png',first),('patterns/second.png',second)])
    if i:self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
    else:
     self.assertEqual(c.skipped,[]);aid=c.brushes[0]['descriptor']['texture']['id'];self.assertEqual((c.output/c.assets[aid]['file']).read_bytes(),bytes([0,64,128,0,192,255,32,0]+[0]*8))
 def test_pat_header_and_raster_same_name_fail_closed(self):
  with tempfile.TemporaryDirectory() as tmp:
   extra='<param name="Texture/Pattern/Name">duplicate.png</param>';c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('',extra)),('patterns/a.pat',pat('duplicate.png')),('patterns/duplicate.png',raster('PNG'))])
   self.assertEqual(c.brushes,[]);self.assertIn('Ambiguous Krita pattern name',c.skipped[0]['reasons'][0])
 def test_nonmatching_file_suffix_is_not_a_valid_raster_match(self):
  with tempfile.TemporaryDirectory() as tmp:
   extra='<param name="Texture/Pattern/Name">mismatch.png</param>';c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('',extra)),('patterns/mismatch.png',raster('BMP'))])
   self.assertEqual(c.brushes,[]);self.assertIn('does not match filename',c.skipped[0]['reasons'][0])
