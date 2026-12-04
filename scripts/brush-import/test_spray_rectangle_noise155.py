import copy,io,json,tempfile,unittest,xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image,PngImagePlugin
from test_krita_spray import SprayTest
from krita_import import preset
from brush_contract import Catalog
from convert import portable_bundle,validate_portable_profile
from spray_rectangle_noise155 import spray_rectangle_noise155_scope
# Synthetic records produced by the complete importer at 3b607ce1c.
LEGACY=json.loads((Path(__file__).parent/'fixtures/spray_rectangle_noise155_legacy_3b607ce.json').read_text())
class SprayRectangleNoise155(unittest.TestCase):
 def legacy(self,kind,tmp):
  env=copy.deepcopy(LEGACY[kind]);p=Path(tmp)/'legacy.json';p.write_text(json.dumps(env));cat=Catalog(Path(tmp)/'legacy');portable_bundle(p,cat);return cat
 def raw(self,kind='gaussian',extra=''):
  im=Image.open(io.BytesIO(SprayTest().make()));im.load();r=ET.fromstring(im.info['preset']);next(p for p in r.findall('param')if p.get('name')=='SprayShape/enabled').text='false'
  generator='<MaskGenerator id="gauss" diameter="32" ratio="0.5" type="rect" spikes="2" hfade="0.3" vfade="0.7" antialiasEdges="1"/>'if kind=='gaussian'else'<MaskGenerator id="soft" diameter="32" ratio="0.75" type="rect" spikes="2" softness_curve="0,0;0.5,0.8;1,1;" antialiasEdges="0"/>'
  ET.SubElement(r,'param',{'name':'brush_definition'}).text='<Brush type="auto_brush" density="0.5" randomness="0.4">'+generator+'</Brush>'
  for p in ET.fromstring('<r>'+extra+'</r>'):r.append(p)
  info=PngImagePlugin.PngInfo();info.add_text('version','5.0');info.add_text('preset',ET.tostring(r,encoding='unicode'));out=io.BytesIO();im.save(out,format='PNG',pnginfo=info);return out.getvalue()
 def test_native155_whole_roundtrip_gaussian_curve_andbaseversion_not96(self):
  for kind,profile in [('gaussian','gaussian2D'),('curve','curveRectangle')]:
   with self.subTest(kind=kind),tempfile.TemporaryDirectory()as t:
    cat=self.legacy(kind,t);b=cat.brushes[0];lib=cat.write();d=b['descriptor'];self.assertEqual(d['version'],155);self.assertEqual(d['tip']['profile']['kind'],profile);self.assertTrue(spray_rectangle_noise155_scope(d));self.assertEqual(d['tip']['autoNoise'],{'version':1,'density':.5,'randomness':.4});self.assertEqual(d['spray']['count'],12)
    env={'library':lib,'assets':{k:__import__('base64').b64encode((cat.output/a['file']).read_bytes()).decode()for k,a in cat.assets.items()}};p=Path(t)/'own.grafetto-brushes.json';p.write_text(json.dumps(env));out=Catalog(Path(t)/'portable');portable_bundle(p,out);self.assertEqual(out.brushes,cat.brushes);self.assertEqual(out.assets,cat.assets)
 def test_wrongrevision_andforbiddenfields_reject_beforeportableoutputs(self):
  with tempfile.TemporaryDirectory()as t:d=self.legacy('gaussian',t).brushes[0]['descriptor']
  edits=[lambda b:b.update(version=154),lambda b:b.update(version=156),lambda b:b['behavior'].update(erase=True),lambda b:b['behavior'].update(timing={}),lambda b:b['tip'].update(autoShape={'version':1,'spikes':3}),lambda b:b['spray']['color'].update(sampleInput=True),lambda b:b['spray']['particle'].update(image=True),lambda b:b.update(texture={}),lambda b:b['behavior']['rendering'].update(accumulation='alphaDarken')]
  for edit in edits:
   b=copy.deepcopy(d);edit(b);self.assertFalse(spray_rectangle_noise155_scope(b))
   with self.assertRaises(ValueError):validate_portable_profile(b)
 def test_current_scope_preserves_controls_and_native_options(self):
  for kind,profile in [('gaussian','gaussian2D'),('curve','curveRectangle')]:
   with self.subTest(kind=kind),tempfile.TemporaryDirectory() as t:
    cat=Catalog(Path(t)/'native');b=preset(self.raw(kind),'own155.kpp',cat,{});cat.brushes.append(b);d=b['descriptor']
    self.assertEqual(d['version'],194);self.assertEqual(d['tip']['profile']['kind'],profile);self.assertEqual(d['tip']['autoNoise'],{'version':1,'density':.5,'randomness':.4});self.assertEqual(d['spray']['count'],12)
    env={'library':cat.write(),'assets':{k:__import__('base64').b64encode((cat.output/a['file']).read_bytes()).decode() for k,a in cat.assets.items()}};p=Path(t)/'current.json';p.write_text(json.dumps(env));out=Catalog(Path(t)/'portable');portable_bundle(p,out);self.assertEqual(out.brushes,cat.brushes);self.assertEqual(out.assets,cat.assets)
  for extra,key in [('<param name="Krita/erase">true</param>','erase'),('<param name="ColorOption/sampleInputColor">true</param>','sampleInput')]:
   with self.subTest(key=key),tempfile.TemporaryDirectory() as t:
    cat=Catalog(Path(t)/'native');b=preset(self.raw(extra=extra),'current.kpp',cat,{});cat.brushes.append(b);d=b['descriptor'];self.assertEqual(d['version'],194);self.assertFalse(spray_rectangle_noise155_scope(d))
    if key=='erase':self.assertTrue(d['behavior']['erase'])
    else:self.assertTrue(d['spray']['color']['sampleInput']);self.assertEqual(d['spray']['color']['sourcePolicy'],'canonical-begin-v1')
    env={'library':cat.write(),'assets':{k:__import__('base64').b64encode((cat.output/a['file']).read_bytes()).decode() for k,a in cat.assets.items()}};p=Path(t)/'current.json';p.write_text(json.dumps(env));out=Catalog(Path(t)/'portable');portable_bundle(p,out);self.assertEqual(out.brushes,cat.brushes)
  with tempfile.TemporaryDirectory() as t:
   # af5908ed2: a duplicate KPP parameter is read last-wins, so this becomes Wash.
   d=preset(self.raw(extra='<param name="PaintOpAction">2</param>'),'dup.kpp',Catalog(Path(t)),{})['descriptor'];self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken')
 def test_legacy96_saved_record_remains_valid(self):
  with tempfile.TemporaryDirectory() as t:
   d=self.legacy('legacy',t).brushes[0]['descriptor'];self.assertEqual(d['version'],96);validate_portable_profile(d)
