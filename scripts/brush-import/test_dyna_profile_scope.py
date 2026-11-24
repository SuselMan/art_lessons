"""Profile scope of the legacy DynaDraw circle mode (#872, second circle step).

The historical Dyna engine of Krita 3.x can serialise a second circle
(`Dyna/useTwoCirles`, misspelled in the native preset). Its dynamics are not
implemented yet, so the Dyna profile must fail closed: the importer refuses the
preset and the portable/runtime scope rejects any descriptor that claims an
unproven second circle. These tests lock that boundary so a future
implementation has to change importer, scope and engine deliberately.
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

class DynaProfileScope(unittest.TestCase):
 def test_single_circle_profile_is_the_only_admitted_shape(self):
  self.assertTrue(dyna210_scope(single_circle_descriptor()))

 def test_unproven_second_circle_is_rejected_by_the_scope(self):
  for extra in({'twoCircles':True},{'circles':2},{'secondCircle':{'mass':.5}},{'useTwoCircles':True}):
   with self.subTest(extra=extra):
    descriptor=single_circle_descriptor();descriptor['dyna']={**descriptor['dyna'],**extra}
    self.assertFalse(dyna210_scope(descriptor))

 def test_unknown_dyna_version_is_rejected(self):
  for version in(0,2,3):
   with self.subTest(version=version):
    descriptor=single_circle_descriptor();descriptor['dyna']={**descriptor['dyna'],'version':version}
    self.assertFalse(dyna210_scope(descriptor))

 def test_portable_bundle_rejects_a_second_circle_descriptor(self):
  with tempfile.TemporaryDirectory()as tmp:
   root=Path(tmp);path=root/'own.kpp'
   info=PngImagePlugin.PngInfo();info.add_text('preset','<Preset name="Dyna" paintopid="dynabrush"><param name="PaintOpAction">1</param><param name="Dyna/action">0</param><param name="Dyna/diameter">3</param><param name="Dyna/drag">0.65</param></Preset>')
   Image.new('RGB',(2,2)).save(path,format='PNG',pnginfo=info)
   catalog=Catalog(root/'native');from krita_import import convert_krita;convert_krita(path,catalog)
   self.assertFalse(catalog.skipped);env={'library':catalog.write(),'assets':{}}
   descriptor=env['library']['brushes'][0]['descriptor'];descriptor['dyna']['twoCircles']=True
   bundle=root/'portable.json';bundle.write_text(json.dumps(env))
   with self.assertRaises(ValueError)as caught:
    portable_bundle(bundle,Catalog(root/'out'))
   self.assertIn('DynaDraw210 scope',str(caught.exception))

 def test_native_two_circle_presets_stay_out_of_the_catalog(self):
  with tempfile.TemporaryDirectory()as tmp:
   root=Path(tmp)
   for index,fields in enumerate(('<param name="Dyna/useTwoCirles">true</param>','<param name="Dyna/useTwoCircles">true</param>')):
    with self.subTest(fields=fields):
     path=root/f'{index}.kpp';info=PngImagePlugin.PngInfo()
     info.add_text('preset','<Preset name="Dyna" paintopid="dynabrush"><param name="PaintOpAction">1</param><param name="Dyna/action">0</param><param name="Dyna/diameter">3</param>'+fields+'</Preset>')
     Image.new('RGB',(2,2)).save(path,format='PNG',pnginfo=info)
     catalog=Catalog(root/f'out{index}');from krita_import import convert_krita;convert_krita(path,catalog)
     self.assertFalse(catalog.brushes);self.assertTrue(catalog.skipped)
     self.assertIn('single-circle',catalog.skipped[0]['reasons'][0])
