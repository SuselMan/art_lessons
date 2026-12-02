"""Profile scope of the legacy DynaDraw circle mode (#872, second circle).

The historical Dyna engine of Krita 3.x can serialise a second circle
(`Dyna/useTwoCirles`, misspelled in the native preset). Its semantics come
from the source of Krita v3.1.0 (`plugins/paintops/dynadraw/dyna_brush.cpp`,
`DynaBrush::drawSegment`): the circle is drawn at the previous filtered
position and, with the flag, a second circle of the same radius at the current
filtered position. Saved v2 descriptors retain the old circle path. Fresh presets use
the canvas-aware v3 descriptor and record both circle centers.
"""
import json,tempfile,unittest
from pathlib import Path
from PIL import Image,PngImagePlugin
from brush_contract import Catalog
from convert import portable_bundle
from dyna_scope import dyna210_scope

FLAT_CURVE=[[0,1],[1,1]]

def single_circle_descriptor():
 return{'version':210,'model':'stamp','category':'paint','paperInteraction':0,'spacing':.2,'flow':1,'opacity':1,
  'sizeByPressure':FLAT_CURVE,'flowByPressure':FLAT_CURVE,'opacityByPressure':FLAT_CURVE,
  'tip':{'kind':'round','hardness':1,'aspect':1,'rotation':'fixed','angle':0},
  'dyna':{'version':1,'mass':0,'drag':.65,'diameter':3},
  'behavior':{'version':2,'rendering':{'mode':'buildUp','blendMode':'normal','accumulation':'directOver','wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'}}}

def native_preset(root,fields):
 path=root/'native.kpp';info=PngImagePlugin.PngInfo()
 info.add_text('version','5.0');info.add_text('preset','<Preset name="Dyna" paintopid="dynabrush"><param name="PaintOpAction">1</param><param name="Dyna/action">0</param><param name="Dyna/diameter">3</param><param name="Dyna/drag">0.65</param>'+fields+'</Preset>')
 Image.new('RGB',(2,2)).save(path,format='PNG',pnginfo=info)
 return path

class DynaProfileScope(unittest.TestCase):
 def test_single_circle_profile_is_admitted(self):
  self.assertTrue(dyna210_scope(single_circle_descriptor()))

 def test_two_circle_profile_is_admitted(self):
  descriptor=single_circle_descriptor();descriptor['dyna']={'version':2,'mass':0,'drag':.65,'diameter':3,'twoCircles':True}
  self.assertTrue(dyna210_scope(descriptor))
  descriptor['dyna']['twoCircles']=False;self.assertTrue(dyna210_scope(descriptor))

 def test_unproven_second_circle_shapes_are_rejected_by_the_scope(self):
  for extra in({'circles':2},{'secondCircle':{'mass':.5}},{'useTwoCircles':True}):
   with self.subTest(extra=extra):
    descriptor=single_circle_descriptor();descriptor['dyna']={**descriptor['dyna'],**extra}
    self.assertFalse(dyna210_scope(descriptor))

 def test_single_circle_version_cannot_claim_a_second_circle(self):
  descriptor=single_circle_descriptor();descriptor['dyna']['twoCircles']=True
  self.assertFalse(dyna210_scope(descriptor))

 def test_unknown_dyna_version_is_rejected(self):
  for version in(0,2,3):
   with self.subTest(version=version):
    descriptor=single_circle_descriptor();descriptor['dyna']={**descriptor['dyna'],'version':version}
    self.assertFalse(dyna210_scope(descriptor))

 def test_portable_bundle_keeps_a_two_circle_descriptor(self):
  with tempfile.TemporaryDirectory()as tmp:
   root=Path(tmp);path=native_preset(root,'<param name="Dyna/useTwoCirles">true</param>')
   catalog=Catalog(root/'native');from krita_import import convert_krita;convert_krita(path,catalog)
   self.assertFalse(catalog.skipped);self.assertTrue(catalog.brushes)
   env={'library':catalog.write(),'assets':{}}
   bundle=root/'portable.json';bundle.write_text(json.dumps(env))
   out=Catalog(root/'out');portable_bundle(bundle,out)
   descriptor=out.brushes[0]['descriptor']
   self.assertEqual(descriptor,catalog.brushes[0]['descriptor'])
   self.assertEqual((descriptor['version'],descriptor['dyna']['version'],descriptor['dyna']['twoCircles']),(278,3,True))

 def test_native_eraser_retains_buildup_and_wash(self):
  from krita_import import preset
  from test_krita import kpp
  with tempfile.TemporaryDirectory() as tmp:
   catalog=Catalog(Path(tmp))
   for action,accumulation in ((1,'directOver'),(2,'alphaDarken')):
    fields=(f'<param name="PaintOpAction">{action}</param>'
            '<param name="EraserMode" type="internal">TRUE</param>')
    raw=kpp(engine='dynabrush',mode='multiply',resources=fields)
    descriptor=preset(raw,'eraser.kpp',catalog,{})['descriptor']
    self.assertTrue(dyna210_scope(descriptor))
    self.assertIs(descriptor['behavior']['erase'],True)
    self.assertEqual(descriptor['behavior']['rendering']['accumulation'],accumulation)
   old=single_circle_descriptor()
   old['behavior']['erase']=True
   self.assertFalse(dyna210_scope(old))

 def test_legacy_airbrush_and_wash_composite_survive_portable_import(self):
  from krita_import import convert_krita
  from test_krita import kpp
  fields=('<param name="PaintOpAction">2</param>'
          '<param name="AirbrushOption/isAirbrushing">true</param>'
          '<param name="AirbrushOption/rate" type="bytearray">NDA=</param>')
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   path=root/'airbrush.kpp'
   path.write_bytes(kpp(engine='dynabrush',mode='soft_light',resources=fields))
   catalog=Catalog(root/'native')
   convert_krita(path,catalog)
   self.assertFalse(catalog.skipped)
   bundle=root/'portable.json'
   bundle.write_text(json.dumps({'library':catalog.write(),'assets':{}}))
   out=Catalog(root/'out')
   portable_bundle(bundle,out)
   behavior=out.brushes[0]['descriptor']['behavior']
   self.assertEqual(behavior['timing'],{'version':1,'rate':25,'ignoreDistanceSpacing':True})
   self.assertEqual(behavior['rendering']['blendMode'],'softLightPhotoshop')
   self.assertEqual(behavior['rendering']['accumulation'],'alphaDarken')

 def test_legacy_composites_survive_portable_import(self):
  from krita_import import convert_krita
  from test_krita import kpp
  modes={'behind':'pixelBehind','grain_merge':'grainMerge',
         'grain_extract':'grainExtract','parallel':'parallel'}
  for mode,blend in modes.items():
   for action,accumulation in ((1,'directOver'),(2,'alphaDarken')):
    with self.subTest(mode=mode,action=action), tempfile.TemporaryDirectory() as tmp:
     root=Path(tmp)
     path=root/'dyna.kpp'
     fields=f'<param name="PaintOpAction">{action}</param>'
     path.write_bytes(kpp(engine='dynabrush',mode=mode,resources=fields))
     native=Catalog(root/'native')
     convert_krita(path,native)
     self.assertFalse(native.skipped)
     bundle=root/'portable.json'
     bundle.write_text(json.dumps({'library':native.write(),'assets':{}}))
     out=Catalog(root/'out')
     portable_bundle(bundle,out)
     render=out.brushes[0]['descriptor']['behavior']['rendering']
     self.assertEqual((render['blendMode'],render['accumulation']),(blend,accumulation))

 def test_portable_bundle_rejects_an_unproven_second_circle(self):
  with tempfile.TemporaryDirectory()as tmp:
   root=Path(tmp);path=native_preset(root,'')
   catalog=Catalog(root/'native');from krita_import import convert_krita;convert_krita(path,catalog)
   self.assertFalse(catalog.skipped);env={'library':catalog.write(),'assets':{}}
   descriptor=env['library']['brushes'][0]['descriptor'];descriptor['dyna']['twoCircles']=1
   bundle=root/'portable.json';bundle.write_text(json.dumps(env))
   with self.assertRaises(ValueError)as caught:
    portable_bundle(bundle,Catalog(root/'out'))
   self.assertIn('DynaDraw210 scope',str(caught.exception))

 def test_native_two_circle_presets_reach_the_catalog(self):
  with tempfile.TemporaryDirectory()as tmp:
   root=Path(tmp)
   for index,fields in enumerate(('<param name="Dyna/useTwoCirles">true</param>',)):
    with self.subTest(fields=fields):
     path=root/f'{index}.kpp';info=PngImagePlugin.PngInfo()
     info.add_text('version','5.0');info.add_text('preset','<Preset name="Dyna" paintopid="dynabrush"><param name="PaintOpAction">1</param><param name="Dyna/action">0</param><param name="Dyna/diameter">3</param>'+fields+'</Preset>')
     Image.new('RGB',(2,2)).save(path,format='PNG',pnginfo=info)
     catalog=Catalog(root/f'out{index}');from krita_import import convert_krita;convert_krita(path,catalog)
     self.assertFalse(catalog.skipped);self.assertTrue(catalog.brushes)
     self.assertEqual(catalog.brushes[0]['descriptor']['dyna']['version'],3)
     self.assertTrue(catalog.brushes[0]['descriptor']['dyna']['twoCircles'])
