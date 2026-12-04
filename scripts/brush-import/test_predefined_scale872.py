"""Legacy predefined size on public KPP/bundle imports."""
import copy,io,json,tempfile,unittest,zipfile
from pathlib import Path
from PIL import Image,PngImagePlugin
from brush_contract import Catalog,finalize_identity
from convert import portable_bundle
from krita_import import convert_krita
from test_krita import kpp

def image():
 out=io.BytesIO();Image.new('RGBA',(10,6),(0,0,0,255)).save(out,format='PNG');return out.getvalue()
def source(version,scale='1'):
 attr='' if version is None else ' BrushVersion="'+version+'"'
 return kpp('<Brush type="png_brush" filename="own.png" scale="'+scale+'"'+attr+'/>')
class PredefinedScale872(unittest.TestCase):
 def test_png_version_and_scale_in_public_kpp_and_bundle(self):
  with tempfile.TemporaryDirectory() as tmp:
   for i,(version,scale,expected) in enumerate(((None,'1',40),('1','1',40),('2','1',10),('3','1',10),('1','.25',10),('2','.25',2.5))):
    for bundle in (False,True):
     root=Path(tmp)/(str(i)+str(bundle));root.mkdir();path=root/('a.bundle' if bundle else 'a.kpp');raw=source(version,scale)
     if bundle:
      with zipfile.ZipFile(path,'w') as z:z.writestr('paintoppresets/a.kpp',raw);z.writestr('brushes/own.png',image())
      external=None
     else:path.write_bytes(raw);external={'own.png':image()}
     c=Catalog(root/'out');convert_krita(path,c,external);self.assertEqual(c.skipped,[]);rec=c.brushes[0];self.assertEqual(rec['sourceDefaults']['sizePx'],expected);self.assertEqual(finalize_identity(copy.deepcopy(rec['descriptor']),raw,identity_revision='predefined-effective-scale-v2' if version in (None,'1') else None)['id'],rec['descriptor']['id']);
     if version in (None,'1'):self.assertNotEqual(finalize_identity(copy.deepcopy(rec['descriptor']),raw)['id'],rec['descriptor']['id'])
     payload={'library':c.write(),'assets':{a:__import__('base64').b64encode((c.output/v['file']).read_bytes()).decode() for a,v in c.assets.items()}};f=root/'portable.json';f.write_text(json.dumps(payload));reopened=Catalog(root/'reopened');portable_bundle(f,reopened);self.assertEqual(reopened.brushes,c.brushes)
 def test_public_hatching_adapter_cannot_overwrite_revision(self):
  raw=kpp(engine='hatchingbrush',definition='<Brush type="png_brush" filename="own.png" scale="1"/>')
  with tempfile.TemporaryDirectory() as tmp:
   path=Path(tmp)/'a.kpp';path.write_bytes(raw);catalog=Catalog(Path(tmp)/'out');convert_krita(path,catalog,{'own.png':image()})
   self.assertEqual(catalog.skipped,[]);row=catalog.brushes[0];self.assertIn('hatching',row['descriptor'])
   self.assertEqual(row['sourceDefaults']['sizePx'],40)
   self.assertNotEqual(finalize_identity(copy.deepcopy(row['descriptor']),raw)['id'],row['descriptor']['id'])
   self.assertEqual(finalize_identity(copy.deepcopy(row['descriptor']),raw,identity_revision='predefined-effective-scale-v2')['id'],row['descriptor']['id'])
 def test_ignored_invalid_definition_does_not_change_particle_import(self):
  raw=kpp(engine='particlebrush',definition='<not-well-formed')
  with tempfile.TemporaryDirectory() as tmp:
   path=Path(tmp)/'a.kpp';path.write_bytes(raw);catalog=Catalog(Path(tmp)/'out');convert_krita(path,catalog)
   self.assertEqual(catalog.skipped,[]);row=catalog.brushes[0]
   self.assertEqual(finalize_identity(copy.deepcopy(row['descriptor']),raw)['id'],row['descriptor']['id'])
 def test_public_adapters_preserving_legacy_defaults(self):
  for engine in ('hairybrush','duplicate','filter','tangentnormal','sketchbrush','colorsmudge'):
   with self.subTest(engine=engine),tempfile.TemporaryDirectory() as tmp:
    raw=kpp(engine=engine,mode='copy' if engine=='filter' else 'normal',definition='<Brush type="png_brush" filename="own.png" scale="1"/>',resources='<param name="Filter/id">gaussian blur</param>' if engine=='filter' else '')
    path=Path(tmp)/'a.kpp';path.write_bytes(raw);catalog=Catalog(Path(tmp)/'out');convert_krita(path,catalog,{'own.png':image()})
    self.assertEqual(catalog.skipped,[]);row=catalog.brushes[0]
    self.assertEqual(row['sourceDefaults']['sizePx'],40)
    self.assertNotEqual(finalize_identity(copy.deepcopy(row['descriptor']),raw)['id'],row['descriptor']['id'])
 def test_typed_definition_kpp_and_bundle(self):
  import base64,xml.etree.ElementTree as ET
  original=Image.open(io.BytesIO(source(None)));root=ET.fromstring(original.info['preset']);node=next(p for p in root.findall('param') if p.get('name')=='brush_definition')
  node.set('type','bytearray');node.text=base64.b64encode(node.text.encode()).decode();meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',ET.tostring(root,encoding='unicode'));out=io.BytesIO();original.save(out,format='PNG',pnginfo=meta);raw=out.getvalue()
  with tempfile.TemporaryDirectory() as tmp:
   for bundle in (False,True):
    folder=Path(tmp)/str(bundle);folder.mkdir();path=folder/('x.bundle' if bundle else 'x.kpp')
    if bundle:
     with zipfile.ZipFile(path,'w') as z:z.writestr('paintoppresets/x.kpp',raw);z.writestr('brushes/own.png',image())
    else:path.write_bytes(raw)
    catalog=Catalog(folder/'out');convert_krita(path,catalog,None if bundle else {'own.png':image()});self.assertEqual(catalog.skipped,[]);row=catalog.brushes[0];self.assertEqual(row['sourceDefaults']['sizePx'],40)
    self.assertNotEqual(finalize_identity(copy.deepcopy(row['descriptor']),raw)['id'],row['descriptor']['id'])
 def test_independent_child_uses_corrected_resource_diameter(self):
  from test_independent_mask190 import PARAMS
  from test_krita_size_strength import authored
  with tempfile.TemporaryDirectory() as tmp:
   for ver,expected in (('1',40),('2',10)):
    root=Path(tmp)/ver;root.mkdir();tip='<Brush type="png_brush" filename="own.png" scale="1" BrushVersion="'+ver+'"/>'
    raw=authored({**PARAMS,'MaskingBrush/Preset/brush_definition':tip,'MaskingBrush/UseMasterSize':'false'});path=root/'a.bundle'
    with zipfile.ZipFile(path,'w') as z:z.writestr('paintoppresets/a.kpp',raw);z.writestr('brushes/own.png',image())
    c=Catalog(root/'out');convert_krita(path,c);self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertEqual(d['behavior']['dual']['sizePolicy']['diameter'],expected)
 def test_last_root_definition_wins_before_resource_lookup(self):
  raw=kpp('<Brush type="png_brush" filename="overwritten.png"/>',resources='<param name="brush_definition"><![CDATA[<Brush type="png_brush" filename="own.png" scale="0,25"/>]]></param>')
  with tempfile.TemporaryDirectory() as tmp:
   path=Path(tmp)/'duplicate.kpp';path.write_bytes(raw)
   catalog=Catalog(Path(tmp)/'out');convert_krita(path,catalog,{'own.png':image()})
   self.assertEqual(catalog.skipped,[])
   self.assertEqual(catalog.brushes[0]['sourceDefaults']['sizePx'],10)
 def test_empty_version_is_not_legacy_and_missing_scale_defaults_to_one(self):
  for version,expected in ((None,40),('',10),('1',40),('2',10)):
   attr='' if version is None else ' BrushVersion="'+version+'"'
   raw=kpp('<Brush type="png_brush" filename="own.png"'+attr+'/>')
   with tempfile.TemporaryDirectory() as tmp:
    p=Path(tmp)/'a.kpp';p.write_bytes(raw);c=Catalog(Path(tmp)/'out');convert_krita(p,c,{'own.png':image()});self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['sourceDefaults']['sizePx'],expected)
if __name__=='__main__':unittest.main()
