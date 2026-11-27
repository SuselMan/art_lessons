"""Name-only JPEG patterns use their KoResource basename."""
import base64,hashlib,json,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from convert import portable_bundle
from test_pattern_bundle_bmp872 import bundle,preset_file,raster
from test_pattern_name872 import pat

class PatternJpegName872(unittest.TestCase):
 def test_name_matches_jpeg_and_matches_filename_control(self):
  data=raster('JPEG');embedded=raster('PNG',(255,)*6)
  with tempfile.TemporaryDirectory() as tmp:
   for ext in ('jpg','jpeg'):
    for i,named in enumerate((False,True)):
     root=Path(tmp)/(ext+str(i));root.mkdir();filename='selected.'+ext
     extra=('<param name="Texture/Pattern/Name">'+filename+'</param><param name="Texture/Pattern/Pattern">'+base64.b64encode(embedded).decode()+'</param>') if named else ''
     c=bundle(root,[('paintoppresets/a.kpp',preset_file('' if named else filename,extra)),('patterns/'+filename,data)]);self.assertEqual(c.skipped,[]);row=c.brushes[0];aid=row['descriptor']['texture']['id']
     self.assertEqual(sum(n['feature']=='patternJpegCodec' for n in row['compatibility']),1)
     if not named:control=(c.output/c.assets[aid]['file']).read_bytes()
     else:
      self.assertEqual((c.output/c.assets[aid]['file']).read_bytes(),control)
      env={'library':c.write(),'assets':{a:base64.b64encode((c.output/v['file']).read_bytes()).decode() for a,v in c.assets.items()}};p=root/'portable.json';p.write_text(json.dumps(env));out=Catalog(root/'copy');portable_bundle(p,out);self.assertEqual(out.brushes,c.brushes)
 def test_md5_priority_collision_and_wrong_content_fail_closed(self):
  data=raster('JPEG');digest=hashlib.md5(data).hexdigest()
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   for name in ('a','b','c','control'):(root/name).mkdir()
   extra='<param name="Texture/Pattern/Name">other.jpg</param><param name="Texture/Pattern/PatternMD5Sum">'+digest+'</param>'
   c=bundle(root/'a',[('paintoppresets/a.kpp',preset_file('',extra)),('patterns/wanted.jpg',data),('patterns/other.jpg',raster('JPEG',(255,)*6))]);self.assertEqual(c.skipped,[])
   self.assertEqual(sum(n['feature']=='patternJpegCodec' for n in c.brushes[0]['compatibility']),1)
   control=bundle(root/'control',[('paintoppresets/a.kpp',preset_file('wanted.jpg')),('patterns/wanted.jpg',data)]);self.assertEqual(control.skipped,[])
   self.assertEqual(c.brushes[0]['descriptor']['texture']['id'],control.brushes[0]['descriptor']['texture']['id'])
   extra='<param name="Texture/Pattern/Name">other.jpg</param>'
   c=bundle(root/'b',[('paintoppresets/a.kpp',preset_file('',extra)),('patterns/other.jpg',data),('patterns/x.pat',pat('other.jpg'))]);self.assertEqual(c.brushes,[]);self.assertIn('Ambiguous Krita pattern name',c.skipped[0]['reasons'][0])
   c=bundle(root/'c',[('paintoppresets/a.kpp',preset_file('',extra)),('patterns/other.jpg',raster('PNG'))]);self.assertEqual(c.brushes,[]);self.assertIn('does not match filename',c.skipped[0]['reasons'][0])
 def test_typed_codec_is_checked_for_filename_and_md5_selection(self):
  wrong=raster('PNG');digest=hashlib.md5(wrong).hexdigest()
  with tempfile.TemporaryDirectory() as tmp:
   for i,(ext,md5) in enumerate((('jpg',''),('jpeg',digest),('bmp',digest),('tif',''))):
    with self.subTest(ext=ext,md5=bool(md5)):
     root=Path(tmp)/str(i);root.mkdir();name='wrong.'+ext;extra='<param name="Texture/Pattern/PatternMD5Sum">'+md5+'</param>' if md5 else ''
     c=bundle(root,[('paintoppresets/a.kpp',preset_file(name,extra)),('patterns/'+name,wrong)])
     self.assertEqual(c.brushes,[]);self.assertIn('does not match filename',c.skipped[0]['reasons'][0])
