"""Qt-invalid explicit diameter is zero; missing attribute keeps default."""
import copy,json,tempfile,unittest,xml.etree.ElementTree as ET
from pathlib import Path
from brush_contract import finalize_identity
from legacy_radius872 import auto_generator_diameter
import test_legacy_radius872 as f

class GeneratorInvalid872(unittest.TestCase):
 def test_explicit_invalid_and_missing_are_distinct(self):
  for raw in ('','  ','bad','infinity'):
   with self.subTest(raw=raw):self.assertEqual(auto_generator_diameter(ET.Element('MaskGenerator',{'diameter':raw})),0)
  self.assertEqual(auto_generator_diameter(ET.Element('MaskGenerator')),1)
  self.assertEqual(auto_generator_diameter(ET.Element('MaskGenerator',{'radius':'2','diameter':'bad'})),2)
  with self.assertRaisesRegex(ValueError,'Non-finite'):auto_generator_diameter(ET.Element('MaskGenerator',{'diameter':'nan'}))
 def test_public_root_old_identity_and_missing_default(self):
  for attrs,expected,changed in (({'diameter':'bad'},.01,True),({'diameter':''},.01,True),({},1,False),({'diameter':'2'},2,False),({'radius':'3','diameter':'bad'},3,False)):
   with self.subTest(attrs=attrs),tempfile.TemporaryDirectory() as tmp:
    definition=f.generator(**attrs);source=f.kpp(definition);brush=f.imported(tmp,definition)
    self.assertEqual(brush['sourceDefaults']['sizePx'],expected)
    legacy=finalize_identity(copy.deepcopy(brush['descriptor']),source)['id']
    self.assertEqual(brush['descriptor']['id']!=legacy,changed)
    if changed:self.assertEqual(brush['descriptor']['id'],finalize_identity(copy.deepcopy(brush['descriptor']),source,identity_revision='auto-generator-invalid-size-v1')['id'])
 def test_child_explicit_invalid_preserves_zero_diameter(self):
  with tempfile.TemporaryDirectory() as tmp:
   brush=f.LegacyRadius872Tests().masking_brush(tmp,{'diameter':'bad'})
   self.assertEqual(brush['descriptor']['behavior']['dual']['sizePolicy'],{'kind':'resource','diameter':.01})
 def test_public_portable_keeps_new_identity_and_size(self):
  from brush_contract import Catalog
  from krita_import import preset
  from convert import portable_bundle
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);source=f.kpp(f.generator(diameter='bad'));catalog=Catalog(root/'source');row=preset(source,'invalid.kpp',catalog,{})
   catalog.brushes.append(row);bundle=root/'bundle.json';bundle.write_text(json.dumps({'library':catalog.write(),'assets':{}}))
   target=Catalog(root/'copy');portable_bundle(bundle,target)
   self.assertEqual(target.brushes,[row]);self.assertEqual(target.brushes[0]['sourceDefaults']['sizePx'],.01)
