"""Qt QByteArray checked Strength on ordinary root Pixel textures."""
import base64,copy,io,json,tempfile,unittest,zipfile
from pathlib import Path
from PIL import Image
from brush_contract import Catalog,finalize_identity
from convert import portable_bundle
from krita_import import convert_krita
from test_krita import kpp

def png():
 out=io.BytesIO();Image.new('L',(2,2),128).save(out,format='PNG');return out.getvalue()
def source(value,typed=True,texture=True):
 v=base64.b64encode(value.encode()).decode() if typed else value
 kind=' type="bytearray"' if typed else ''
 extra='<param name="Texture/Pattern/Enabled">'+str(texture).lower()+'</param><param name="Texture/Pattern/PatternFileName">grain.png</param><param name="Texture/Strength/UseCurve">false</param><param name="Texture/Strength/Value">.25</param><param name="PressureTexture/Strength/"'+kind+'>'+v+'</param>'
 return kpp(resources=extra)
class TextureStrengthBytearray872(unittest.TestCase):
 def test_typed_yes_no_match_true_false_and_portable(self):
  with tempfile.TemporaryDirectory() as tmp:
   for i,value in enumerate(('true','false','yes','no')):
    root=Path(tmp)/str(i);root.mkdir();path=root/'x.bundle';raw=source(value)
    with zipfile.ZipFile(path,'w') as z:z.writestr('paintoppresets/x.kpp',raw);z.writestr('patterns/grain.png',png())
    c=Catalog(root/'out');convert_krita(path,c);self.assertEqual(c.skipped,[]);record=c.brushes[0];d=record['descriptor'];self.assertEqual(d['texture']['strength'],1 if value=='false' else .25);self.assertEqual(finalize_identity(copy.deepcopy(d),raw)['id'],d['id'])
    env={'library':c.write(),'assets':{a:base64.b64encode((c.output/v['file']).read_bytes()).decode() for a,v in c.assets.items()}};file=root/'portable.json';file.write_text(json.dumps(env));out=Catalog(root/'portable');portable_bundle(file,out);self.assertEqual(out.brushes,c.brushes)
 def test_typed_no_enables_pressure_curve(self):
  extra='<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">grain.png</param><param name="Texture/Strength/UseCurve">true</param><param name="Texture/Strength/Sensor"><![CDATA[<params id="pressure"><curve>0,0;1,1;</curve></params>]]></param><param name="Texture/Strength/Value">.25</param><param name="PressureTexture/Strength/" type="bytearray">bm8=</param>'
  with tempfile.TemporaryDirectory() as tmp:
   path=Path(tmp)/'x.kpp';path.write_bytes(kpp(resources=extra));c=Catalog(Path(tmp)/'out');convert_krita(path,c,{'grain.png':png()});self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertEqual(d['texture']['strength'],.25);self.assertEqual(d['behavior']['modulations']['grainDepth'][0]['control'],'pressure')
 def test_explicit_qstring_yes_no_enable_strength(self):
  for value,kind in ((v,k) for v in ('yes','no') for k in ('string','internal','color','unknown')):
   with self.subTest(value=value,kind=kind),tempfile.TemporaryDirectory() as tmp:
    raw=source(value,typed=False)
    from PIL import PngImagePlugin
    import xml.etree.ElementTree as ET
    im=Image.open(io.BytesIO(raw));root=ET.fromstring(im.info['preset']);node=next(p for p in root.findall('param') if p.get('name')=='PressureTexture/Strength/');node.set('type',kind)
    meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',ET.tostring(root,encoding='unicode'));out=io.BytesIO();im.save(out,format='PNG',pnginfo=meta)
    path=Path(tmp)/'x.kpp';path.write_bytes(out.getvalue());c=Catalog(Path(tmp)/'out');convert_krita(path,c,{'grain.png':png()});self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['texture']['strength'],.25)
 def test_qstring_yes_no_and_inactive_texture(self):
  for typed,active,value in ((False,True,'yes'),(False,True,'no'),(True,False,'no')):
   with self.subTest(typed=typed,active=active),tempfile.TemporaryDirectory() as tmp:
    p=Path(tmp)/'x.kpp';p.write_bytes(source(value,typed,active));c=Catalog(Path(tmp)/'out');convert_krita(p,c,{'grain.png':png()});self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor']
    if active:self.assertEqual(d['texture']['strength'],.25)
    else:self.assertNotIn('texture',d)
if __name__=='__main__':unittest.main()
