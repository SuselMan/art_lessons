import base64,copy,io,json,tempfile,unittest,xml.etree.ElementTree as ET
from pathlib import Path
from brush_contract import Catalog,finalize_identity
from convert import portable_bundle,validate_portable_profile
from krita_import import preset
from test_mypaint_timer177 import MyPaintTimer177

class MyPaintTimedErase256(unittest.TestCase):
 def test_non_qt_rate_fails_closed_for_text_and_bytearray(self):
  from PIL import Image,PngImagePlugin
  for kind,rate in (('QString','1_0'),('bytearray','1_0'),('QString','١٢'),('QString','１２')):
   with self.subTest(kind=kind,rate=rate),tempfile.TemporaryDirectory() as tmp:
    source=Image.open(io.BytesIO(MyPaintTimer177().raw(erase=True,rate=rate)));root=ET.fromstring(source.info['preset'])
    node=next(p for p in root.findall('param') if p.get('name')=='PaintOpSettings/rate');node.set('type',kind)
    if kind=='bytearray':node.text=base64.b64encode(b'1_0').decode()
    meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',ET.tostring(root,encoding='unicode'),zip=True)
    out=io.BytesIO();Image.new('RGB',(2,2)).save(out,format='PNG',pnginfo=meta)
    with self.assertRaisesRegex(ValueError,'Qt host rate'):preset(out.getvalue(),'x.kpp',Catalog(Path(tmp)),{})
 def test_qt_ignore_spacing_for_text_and_bytearray(self):
  from PIL import Image,PngImagePlugin
  for flag,expected in (('yes',True),('no',True),('false',False),('0',False)):
   for kind in ('QString','bytearray'):
    with self.subTest(flag=flag,kind=kind),tempfile.TemporaryDirectory() as tmp:
     source=Image.open(io.BytesIO(MyPaintTimer177().raw(erase=True,ignore=flag)));root=ET.fromstring(source.info['preset'])
     node=next(p for p in root.findall('param') if p.get('name')=='PaintOpSettings/ignoreSpacing');node.set('type',kind)
     if kind=='bytearray':node.text=base64.b64encode(flag.encode()).decode()
     meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',ET.tostring(root,encoding='unicode'),zip=True)
     out=io.BytesIO();Image.new('RGB',(2,2)).save(out,format='PNG',pnginfo=meta)
     row=preset(out.getvalue(),'x.kpp',Catalog(Path(tmp)),{})
     self.assertEqual(row['descriptor']['version'],256);self.assertIs(row['descriptor']['behavior']['timing']['ignoreDistanceSpacing'],expected)
 def test_public_flags_and_portable_guards(self):
  f=MyPaintTimer177()
  for erase,extra,reset in ((True,'',False),(False,'<param name="EraserMode">true</param>',True)):
   with self.subTest(reset=reset),tempfile.TemporaryDirectory() as tmp:
    source=f.raw(erase=erase,extra=extra);root=Path(tmp);catalog=Catalog(root/'source');row=preset(source,'x.kpp',catalog,{});d=row['descriptor']
    self.assertEqual(d['version'],256);self.assertIs(d['mypaint']['kritaEraseResetBase'],reset);self.assertEqual(d['behavior']['timing']['rate'],20)
    old=copy.deepcopy(d);old['version']=177;del old['mypaint']['kritaEraseResetBase'];finalize_identity(old,source);self.assertNotEqual(d['id'],old['id']);validate_portable_profile(old)
    catalog.brushes.append(row);bundle=root/'brush.json';bundle.write_text(json.dumps({'library':catalog.write(),'assets':{}}));other=Catalog(root/'out');portable_bundle(bundle,other);self.assertEqual(other.brushes,[row])
    for change in ('kernel','setting','blend','child','flag'):
     bad=copy.deepcopy(d)
     if change=='kernel':bad['mypaint']['kernel']='bogus'
     if change=='setting':bad['mypaint']['settings']='bogus'
     if change=='blend':bad['behavior']['rendering']['blendMode']='multiply'
     if change=='flag':del bad['mypaint']['kritaEraseResetBase']
     with self.subTest(change=change),self.assertRaises(ValueError):validate_portable_profile(bad,parent={} if change=='child' else None)
