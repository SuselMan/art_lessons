import base64,hashlib,io,json,tempfile,unittest,zipfile
from pathlib import Path
from PIL import Image
from brush_contract import Catalog
from convert import portable_bundle
from krita_import import convert_krita
from test_krita import kpp

def raster(fmt,values=(0,64,128,192,255,32)):
 im=Image.new('L',(3,2));im.putdata(values);out=io.BytesIO();im.save(out,format=fmt);return out.getvalue()
def preset_file(name,ref=''):
 return kpp(resources='<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">'+name+'</param>'+ref)
def bundle(root,entries):
 path=root/'test.bundle'
 with zipfile.ZipFile(path,'w') as z:
  for name,data in entries:z.writestr(name,data)
 c=Catalog(root/'out');convert_krita(path,c);return c
class PatternBundleBMP(unittest.TestCase):
 def test_bitmap_formats_match_png_and_portable(self):
  with tempfile.TemporaryDirectory() as tmp:
   samples=[]
   for fmt,ext in [('PNG','png'),('BMP','bmp'),('TIFF','tif'),('TIFF','tiff')]:
    root=Path(tmp)/ext;root.mkdir();name='own.'+ext;c=bundle(root,[('paintoppresets/a.kpp',preset_file(name)),('patterns/'+name,raster(fmt))]);self.assertEqual(c.skipped,[]);self.assertEqual(len(c.brushes),1)
    rec=c.brushes[0];t=rec['descriptor']['texture'];samples.append((t,(c.output/c.assets[t['id']]['file']).read_bytes()));self.assertEqual(any(x['feature']=='patternRasterFormat' and x['status']=='approximate' for x in rec['compatibility']),ext!='png')
    payload={'library':c.write(),'assets':{a:base64.b64encode((c.output/v['file']).read_bytes()).decode() for a,v in c.assets.items()}};p=root/'brushes.grafetto-brushes.json';p.write_text(json.dumps(payload));out=Catalog(root/'portable');portable_bundle(p,out);self.assertEqual(out.brushes,c.brushes);self.assertEqual(out.assets,c.assets)
   for item in samples[1:]:self.assertEqual(item,samples[0])
 def test_reference_md5_and_conflicts(self):
  good=raster('BMP');bad=raster('BMP',(255,)*6);md5=hashlib.md5(good).hexdigest()
  with tempfile.TemporaryDirectory() as tmp:
   ref='<resources><resource type="patterns" filename="own.bmp" md5sum="'+md5+'"/></resources>';c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('own.bmp',ref)),('patterns/a/own.bmp',bad),('patterns/b/own.bmp',good)]);self.assertEqual(c.skipped,[]);self.assertEqual(len(c.brushes),1)
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('own.bmp')),('patterns/a/own.bmp',bad),('patterns/b/own.bmp',good)]);self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
 def test_new_formats_do_not_satisfy_other_resource_references(self):
  data=raster('BMP');md5=hashlib.md5(data).hexdigest();ref='<resources><resource type="brushes" filename="missing.png" md5sum="'+md5+'"/></resources>'
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',kpp(resources=ref)),('patterns/renamed.bmp',data)]);self.assertEqual(c.brushes,[]);self.assertIn('Missing Krita resource reference',c.skipped[0]['reasons'][0])
 def test_corrupt_and_oversize_are_rejected(self):
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('x.bmp')),('patterns/x.bmp',b'not a bitmap')]);self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
  data=bytearray(raster('BMP'));data[18:22]=(100000).to_bytes(4,'little');data[22:26]=(100000).to_bytes(4,'little')
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('x.bmp')),('patterns/x.bmp',bytes(data))]);self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
if __name__=='__main__':unittest.main()
