"""KisDomUtils C-locale first, then bounded German fallback for diameter."""
import tempfile,unittest,xml.etree.ElementTree as ET
from legacy_radius872 import auto_generator_diameter
import test_legacy_radius872 as fixtures

class GeneratorDomDouble872(unittest.TestCase):
 def test_native_c_first_and_german_fallback(self):
  for text,expected in (('1.234',1.234),('1,234',1.234),('1.234,5',1234.5),('1.234.567',1234567),('1,5e2',150),('+,5',.5),(' 1,5 ',1.5),('bad',0),('1_0',0),('١٢',0)):
   with self.subTest(text=text):self.assertEqual(auto_generator_diameter(ET.fromstring('<MaskGenerator radius="'+text+'" diameter="9"/>')),expected)
 def test_public_pixel_radius_and_diameter_match_decimal_controls(self):
  for key in ('radius','diameter'):
   with self.subTest(key=key),tempfile.TemporaryDirectory() as tmp:
    from pathlib import Path
    root=Path(tmp);(root/'comma').mkdir();(root/'plain').mkdir()
    a=fixtures.imported(root/'comma',fixtures.generator(**{key:'1,5'}));b=fixtures.imported(root/'plain',fixtures.generator(**{key:'1.5'}))
    self.assertEqual(a['sourceDefaults']['sizePx'],1.5);self.assertEqual(b['sourceDefaults']['sizePx'],1.5)
    da=dict(a['descriptor']);db=dict(b['descriptor']);self.assertNotEqual(da.pop('id'),db.pop('id'));self.assertEqual(da,db)
 def test_public_mask_resource_diameter_matches_native(self):
  with tempfile.TemporaryDirectory() as tmp:
   brush=fixtures.LegacyRadius872Tests().masking_brush(tmp,{'radius':'1,5','diameter':'9'})
   self.assertEqual(brush['descriptor']['behavior']['dual']['sizePolicy'],{'kind':'resource','diameter':1.5})
 def test_invalid_radius_has_priority_and_changed_identity(self):
  import copy
  from brush_contract import finalize_identity
  with tempfile.TemporaryDirectory() as tmp:
   definition=fixtures.generator(radius='1_0',diameter='30')
   brush=fixtures.imported(tmp,definition)
   self.assertEqual(brush['sourceDefaults']['sizePx'],0)
   self.assertEqual(brush['descriptor']['tip']['generatorSize'],{'version':1,'authoredDiameter':0})
   self.assertNotEqual(brush['descriptor']['id'],finalize_identity(copy.deepcopy(brush['descriptor']),fixtures.kpp(definition))['id'])
 def test_zero_generator_scatter_carries_axis_random_policy(self):
  with tempfile.TemporaryDirectory() as tmp:
   params='<param name="PressureScatter">true</param><param name="Scattering/AxisX">true</param><param name="Scattering/AxisY">false</param><param name="ScatterValue">1</param>'
   brush=fixtures.imported(tmp,fixtures.generator(radius='0'),params)['descriptor']
   self.assertEqual(brush['behavior']['scatter']['placement'],'pathUniform')
   self.assertEqual(brush['behavior']['sequentialRandom'],{'version':1,'kind':'qt5Taus88','policy':'scatterAxes'})
 def test_authored_zero_changes_identity_even_without_numeric_change(self):
  import copy
  from brush_contract import finalize_identity
  with tempfile.TemporaryDirectory() as tmp:
   definition=fixtures.generator(radius='0');seed=fixtures.kpp(definition)
   brush=fixtures.imported(tmp,definition);old=copy.deepcopy(brush['descriptor'])
   self.assertEqual(old['tip'].pop('generatorSize'),{'version':1,'authoredDiameter':0})
   self.assertNotEqual(brush['descriptor']['id'],finalize_identity(old,seed)['id'])
 def test_invalid_radius_is_used_in_masking_child(self):
  with tempfile.TemporaryDirectory() as tmp:
   brush=fixtures.LegacyRadius872Tests().masking_brush(tmp,{'radius':'1_0','diameter':'30'})
   self.assertEqual(brush['descriptor']['behavior']['dual']['sizePolicy'],{'kind':'resource','diameter':.01})
   self.assertEqual(brush['descriptor']['behavior']['dual']['brush']['tip']['generatorSize'],{'version':1,'authoredDiameter':0})
 def test_zero_child_preserves_native_master_coefficient(self):
  with tempfile.TemporaryDirectory() as tmp:
   resources=('<param name="PaintOpAction">2</param><param name="MaskingBrush/Enabled">true</param><param name="MaskingBrush/UseMasterSize">true</param>'
    '<param name="MaskingBrush/MasterSizeCoeff">2</param><param name="MaskingBrush/Preset/brush_definition"><![CDATA['+fixtures.generator(radius='0')+']]></param>')
   brush=fixtures.imported(tmp,fixtures.generator(diameter='20'),resources)
   child=brush['descriptor']['behavior']['dual']['brush']
   self.assertEqual(child['tip']['generatorSize'],{'version':1,'authoredDiameter':0,'masterCoefficient':2,'maxDiameter':3000})
 def test_invalid_diameter_root_and_mask(self):
  with tempfile.TemporaryDirectory() as tmp:
   brush=fixtures.imported(tmp,fixtures.generator(diameter='1_0'))
   self.assertEqual(brush['sourceDefaults']['sizePx'],0)
  with tempfile.TemporaryDirectory() as tmp:
   brush=fixtures.LegacyRadius872Tests().masking_brush(tmp,{'diameter':'1_0'})
   self.assertEqual(brush['descriptor']['behavior']['dual']['sizePolicy'],{'kind':'resource','diameter':.01})
 def test_outside_runtime_diameter_is_explicitly_rejected(self):
  from pathlib import Path
  from brush_contract import Catalog
  from krita_import import preset
  for text in ('-1','10001'):
   with self.subTest(value=text),tempfile.TemporaryDirectory() as tmp:
    with self.assertRaisesRegex(ValueError,'outside supported'):
     preset(fixtures.kpp(fixtures.generator(radius=text)),'radius.kpp',Catalog(Path(tmp)/'out'),{})
 def test_sketch_closed_scope_accepts_german_diameter(self):
  with tempfile.TemporaryDirectory() as tmp:
   brush=fixtures.LegacyRadius872Tests().sketch_import(tmp,radius='1,5')
   self.assertEqual(brush['sourceDefaults']['sizePx'],1.5)
 def test_changed_default_gets_new_identity_and_unchanged_defaults_keep_it(self):
  import copy
  from brush_contract import finalize_identity
  for attrs,revised in (({'radius':'1,5'},True),({'diameter':'1,5'},True),({'radius':'0,0'},False),({'diameter':'1,0'},False),({'radius':'1.5'},False)):
   with self.subTest(attrs=attrs),tempfile.TemporaryDirectory() as tmp:
    definition=fixtures.generator(**attrs); seed=fixtures.kpp(definition)
    brush=fixtures.imported(tmp,definition); descriptor=brush['descriptor']
    old_id=finalize_identity(copy.deepcopy(descriptor),seed)['id']
    self.assertEqual(descriptor['id'] != old_id,revised)
    if revised:
     self.assertEqual(descriptor['id'],finalize_identity(copy.deepcopy(descriptor),seed,identity_revision='auto-generator-german-size-v1')['id'])
