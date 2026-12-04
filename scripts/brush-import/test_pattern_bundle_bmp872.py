import base64,hashlib,io,json,struct,tempfile,unittest,zipfile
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
 def test_texture_md5_precedes_filename_and_unknown_md5_falls_back(self):
  good=raster('BMP');wrong=raster('BMP',(255,)*6);md5=hashlib.md5(good).hexdigest()
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);outputs=[]
   for i,(digest,selected) in enumerate(((md5,good),('0'*32,wrong))):
    base=root/str(i);base.mkdir();extra='<param name="Texture/Pattern/PatternMD5Sum">'+digest+'</param>';c=bundle(base,[('paintoppresets/a.kpp',preset_file('own.bmp',extra)),('patterns/own.bmp',wrong),('patterns/renamed.bmp',good)])
    self.assertEqual(c.skipped,[]);asset=c.brushes[0]['descriptor']['texture']['id'];outputs.append((c.output/c.assets[asset]['file']).read_bytes())
   self.assertEqual(outputs[0],bytes([0,64,128,0,192,255,32,0]+[0]*8));self.assertEqual(outputs[1],bytes([255,255,255,0,255,255,255,0]+[0]*8))
 def test_base64_md5_can_select_png_from_pattern_pool(self):
  wanted=raster('PNG');wrong=raster('BMP',(255,)*6);digest=base64.b64encode(hashlib.md5(wanted).digest()).decode()
  with tempfile.TemporaryDirectory() as tmp:
   extra='<param name="Texture/Pattern/PatternMD5">'+digest+'</param>';c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('own.bmp',extra)),('patterns/own.bmp',wrong),('patterns/renamed.png',wanted)])
   self.assertEqual(c.skipped,[]);asset=c.brushes[0]['descriptor']['texture']['id'];self.assertEqual((c.output/c.assets[asset]['file']).read_bytes(),bytes([0,64,128,0,192,255,32,0]+[0]*8))
 def test_rgb_pat_selected_by_checksum_uses_actual_format(self):
  pattern=struct.pack('>6I',24,1,2,2,3,0x47504154)+bytes([0,0,0,64,64,64,128,128,128,255,255,255]);digest=hashlib.md5(pattern).hexdigest()
  with tempfile.TemporaryDirectory() as tmp:
   outputs=[]
   for filename in ('missing.bmp','wanted.pat'):
    root=Path(tmp)/filename;root.mkdir();extra='<param name="Texture/Pattern/PatternMD5Sum">'+digest+'</param>';c=bundle(root,[('paintoppresets/a.kpp',preset_file(filename,extra)),('patterns/wanted.pat',pattern)]);self.assertEqual(c.skipped,[]);asset=c.brushes[0]['descriptor']['texture']['id'];outputs.append((c.output/c.assets[asset]['file']).read_bytes())
   self.assertEqual(outputs[0],outputs[1]);self.assertEqual(outputs[0],bytes([0,64,128,255]))
 def test_rgb_pat_selected_by_exact_reference_keeps_actual_format(self):
  pattern=struct.pack('>6I',24,1,2,2,3,0x47504154)+bytes([0,0,0,64,64,64,128,128,128,255,255,255]);digest=hashlib.md5(pattern).hexdigest()
  ref='<resources><resource type="patterns" filename="missing.bmp" md5sum="'+digest+'"/></resources>'
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('missing.bmp',ref)),('patterns/wanted.pat',pattern)]);self.assertEqual(c.skipped,[]);asset=c.brushes[0]['descriptor']['texture']['id'];self.assertEqual((c.output/c.assets[asset]['file']).read_bytes(),bytes([0,64,128,255]))
 def test_md5_finds_scoped_bitmap_without_matching_filename(self):
  data=raster('BMP');digest=hashlib.md5(data).hexdigest()
  with tempfile.TemporaryDirectory() as tmp:
   for i,filename in enumerate(('', 'wanted.png')):
    root=Path(tmp)/str(i);root.mkdir();extra='<param name="Texture/Pattern/PatternMD5Sum">'+digest+'</param>';c=bundle(root,[('paintoppresets/a.kpp',preset_file(filename,extra)),('patterns/wanted.bmp',data),('patterns/wanted.png',raster('PNG',(255,)*6))]);self.assertEqual(c.skipped,[]);asset=c.brushes[0]['descriptor']['texture']['id'];self.assertEqual((c.output/c.assets[asset]['file']).read_bytes(),bytes([0,64,128,0,192,255,32,0]+[0]*8))
 def test_untyped_external_bmp_is_not_a_checksum_candidate(self):
  from krita_import import preset
  good=raster('BMP');bad=raster('BMP',(255,)*6);digest=hashlib.md5(good).hexdigest()
  extra='<param name="Texture/Pattern/PatternMD5Sum">'+digest+'</param>'
  def forbidden():raise AssertionError('untyped unrelated resource read')
  with tempfile.TemporaryDirectory() as tmp:
   c=Catalog(Path(tmp));result=preset(preset_file('own.bmp',extra),'test.kpp',c,{'own.bmp':bad,'brushes/unrelated.bmp':forbidden});aid=result['descriptor']['texture']['id'];self.assertEqual((c.output/c.assets[aid]['file']).read_bytes(),bytes([255,255,255,0,255,255,255,0]+[0]*8))
 def test_mask190_keeps_scoped_patterns(self):
  from test_independent_mask190 import AUTO
  from test_krita_size_strength import authored
  from test_child_drawing_angle120 import P
  with tempfile.TemporaryDirectory() as tmp:
   outputs=[]
   for fmt,ext in [('PNG','png'),('BMP','bmp')]:
    root=Path(tmp)/ext;root.mkdir();name='own.'+ext
    params={**P,'PaintOpAction':'2','MaskingBrush/UseMasterSize':'false','MaskingBrush/Preset/brush_definition':AUTO,'MaskingBrush/Preset/PressureRotation':'true','MaskingBrush/Preset/RotationSensor':'<params id="drawingangle" lockedAngleMode="0" fanCornersEnabled="1" fanCornersStep="30"/>','Texture/Pattern/Enabled':'true','Texture/Pattern/PatternFileName':name}
    c=bundle(root,[('paintoppresets/a.kpp',authored(params)),('patterns/'+name,raster(fmt))]);self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertIn('dual',d['behavior']);asset=d['texture']['id'];outputs.append((c.output/c.assets[asset]['file']).read_bytes())
   self.assertEqual(outputs[0],outputs[1])
 def test_native_texture191_and_smudge193_keep_scoped_patterns(self):
  from test_color_smudge193 import native193
  with tempfile.TemporaryDirectory() as tmp:
   for family in ('texture191','smudge193'):
    outputs=[]
    for fmt,ext in [('PNG','png'),('BMP','bmp')]:
     root=Path(tmp)/(family+ext);root.mkdir();name='own.'+ext
     extra='<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">'+name+'</param>'
     source=kpp(resources=extra+'<param name="Texture/Pattern/TexturingMode">12</param>') if family=='texture191' else native193(extra=extra)
     c=bundle(root,[('paintoppresets/a.kpp',source),('patterns/'+name,raster(fmt))]);self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertEqual(d['version'],191 if family=='texture191' else 193);asset=d['texture']['id'];outputs.append((c.output/c.assets[asset]['file']).read_bytes())
    self.assertEqual(outputs[0],outputs[1])
 def test_corrupt_and_oversize_are_rejected(self):
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('x.bmp')),('patterns/x.bmp',b'not a bitmap')]);self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
  data=bytearray(raster('BMP'));data[18:22]=(100000).to_bytes(4,'little');data[22:26]=(100000).to_bytes(4,'little')
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('x.bmp')),('patterns/x.bmp',bytes(data))]);self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
if __name__=='__main__':unittest.main()
