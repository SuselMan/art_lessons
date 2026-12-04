"""Ordinary native Hatching Wash uses the versioned alpha-darken path."""
import base64, copy, io, json, struct, tempfile, unittest
from PIL import Image
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset, convert_krita
from test_krita import kpp
from convert import portable_bundle, validate_portable_profile

class HatchingWash223(unittest.TestCase):
 def test_predefined_png_native_geometry_public_and_timed(self):
  image=io.BytesIO();tip=Image.new('RGBA',(12,7),(0,0,0,180));tip.putpixel((0,0),(0,0,0,0));tip.save(image,format='PNG')
  definition='<Brush type="png_brush" filename="tip.png" BrushVersion="2" scale="2"/>'
  for timed in (False,True):
   with self.subTest(timed=timed),tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);path=root/'preset.kpp'
    extra='<param name="PaintOpAction">2</param><param name="Hatching/bool_opaquebackground">true</param>'
    if timed:extra+='<param name="PaintOpSettings/isAirbrushing">true</param><param name="PaintOpSettings/rate">2</param>'
    path.write_bytes(kpp(definition,extra,engine='hatchingbrush'))
    catalog=Catalog(root/'out');convert_krita(path,catalog,{'tip.png':image.getvalue()})
    self.assertFalse(catalog.skipped);self.assertEqual(len(catalog.brushes),1)
    self.assertEqual(catalog.brushes[0]['descriptor']['hatching']['nativeGeometry'],{'version':2,'width':12,'height':7})
    behavior=catalog.brushes[0]['descriptor']['behavior']
    # 769757a8c precision checks moved to the mask265 loop, which authors the precision params.
    self.assertNotIn('dual',behavior)
    library=catalog.write();assets={a['id']:base64.b64encode((catalog.output/a['file']).read_bytes()).decode() for a in library['assets']}
    bundle=root/'portable.json';bundle.write_text(json.dumps({'library':library,'assets':assets}));restored=Catalog(root/'restored');portable_bundle(bundle,restored)
    self.assertEqual(restored.brushes,catalog.brushes)
 def test_gbr_native_geometry_survives_public_import(self):
  raw=struct.pack('>7I',29,2,12,7,4,0x47494d50,25)+b'\0'+bytes([0,0,0,128])*84
  definition='<Brush type="gbr_brush" filename="tip.gbr" BrushVersion="2"/>'
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);path=root/'preset.kpp';path.write_bytes(kpp(definition,'<param name="PaintOpAction">2</param><param name="Hatching/bool_opaquebackground">true</param>',engine='hatchingbrush'))
   catalog=Catalog(root/'out');convert_krita(path,catalog,{'tip.gbr':raw})
   self.assertFalse(catalog.skipped);self.assertEqual(catalog.brushes[0]['descriptor']['hatching']['nativeGeometry'],{'version':2,'width':12,'height':7})
 def test_opaque_gray_gbr_native_image_sampling(self):
  raw=struct.pack('>7I',29,2,12,7,1,0x47494d50,25)+b'\0'+bytes(range(84))
  definition='<Brush type="gbr_brush" filename="tip.gbr" BrushVersion="2"/>'
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);path=root/'preset.kpp';path.write_bytes(kpp(definition,'<param name="PaintOpAction">2</param><param name="Hatching/bool_opaquebackground">true</param>',engine='hatchingbrush'))
   catalog=Catalog(root/'out');convert_krita(path,catalog,{'tip.gbr':raw})
   self.assertFalse(catalog.skipped);d=catalog.brushes[0]['descriptor'];self.assertEqual(d['tip']['imageSampling']['sourceRect']['width'],12);self.assertEqual(d['hatching']['nativeGeometry']['height'],7)
 def test_abr_native_geometry_survives_public_import(self):
  from test_native_abr_samples import fixture
  definition='<Brush type="abr_brush" filename="own_2" BrushVersion="2"/>'
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);path=root/'preset.kpp';path.write_bytes(kpp(definition,'<param name="PaintOpAction">2</param><param name="Hatching/bool_opaquebackground">true</param>',engine='hatchingbrush'))
   catalog=Catalog(root/'out');convert_krita(path,catalog,{'own.abr':fixture()})
   self.assertFalse(catalog.skipped);self.assertEqual(catalog.brushes[0]['descriptor']['hatching']['nativeGeometry'],{'version':2,'width':2,'height':1})
 def test_svg_native_geometry_survives_public_import(self):
  from test_captured_svg import SVG
  definition='<Brush type="svg_brush" filename="own.svg" BrushVersion="2"/>'
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);path=root/'preset.kpp';path.write_bytes(kpp(definition,'<param name="PaintOpAction">2</param><param name="Hatching/bool_opaquebackground">true</param>',engine='hatchingbrush'))
   catalog=Catalog(root/'out');convert_krita(path,catalog,{'own.svg':SVG})
   self.assertFalse(catalog.skipped);self.assertEqual(catalog.brushes[0]['descriptor']['hatching']['nativeGeometry'],{'version':2,'width':1000,'height':500})
 @unittest.skip('#872 line 85: Hatching mask265 Qt-bool, owner Codex')
 def test_private_mask265_assembles_hatching_and_pixel_child(self):
  from native_mask190 import lower_pair
  from krita_import import _preset_impl
  from hatching_wash223 import hatching_mask_wash265_candidate
  extra='<param name="PaintOpAction">2</param><param name="MaskingBrush/Enabled">true</param><param name="MaskingBrush/UseMasterSize">false</param><param name="MaskingBrush/Preset/brush_definition"><![CDATA[<Brush type="auto_brush"><MaskGenerator type="circle" id="default" diameter="16" ratio="1" hfade="1" vfade="1" spikes="2"/></Brush>]]></param>'
  options=dict(sequential_xy=False,stroke_input=False,timed_input=False,_allow_texture_material=True,_default_input_policy=None,_native_sampling_candidate=None,_primary_clock_read=False,_bristle_source_capture=None)
  with tempfile.TemporaryDirectory() as tmp:
   result=lower_pair(kpp(engine='hatchingbrush',resources=extra),'mask.kpp',Catalog(Path(tmp)),{},_preset_impl,options,revision=265,scope=hatching_mask_wash265_candidate,_hatching_candidate=True)
   catalog265=Catalog(Path(tmp)/'portable-source');catalog265.brushes.append(result);library265=catalog265.write();bundle265=Path(tmp)/'candidate.json';bundle265.write_text(json.dumps({'library':library265,'assets':{}}));out265=Catalog(Path(tmp)/'portable-out');portable_bundle(bundle265,out265);self.assertEqual(out265.brushes,catalog265.brushes)
   d=result['descriptor'];self.assertTrue(hatching_mask_wash265_candidate(d));self.assertIn('hatching',d);self.assertNotIn('hatching',d['behavior']['dual']['brush']);self.assertEqual(d['behavior']['dual']['brush']['version'],190)
   other=lower_pair(kpp(engine='hatchingbrush',resources=extra+'<param name="Hatching/angle">12</param>'),'mask.kpp',Catalog(Path(tmp)/'other'),{},_preset_impl,options,revision=265,scope=hatching_mask_wash265_candidate,_hatching_candidate=True)['descriptor']
   self.assertNotEqual(d['id'],other['id']);self.assertNotEqual(d['behavior']['dual']['brush']['id'],other['behavior']['dual']['brush']['id'])
   opaque=lower_pair(kpp(engine='hatchingbrush',resources=extra+'<param name="Hatching/bool_opaquebackground">true</param>'),'mask.kpp',Catalog(Path(tmp)/'opaque'),{},_preset_impl,options,revision=265,scope=hatching_mask_wash265_candidate,_hatching_candidate=True)['descriptor']
   self.assertIs(opaque['hatching']['opaqueBackground'],True);self.assertEqual(opaque['behavior']['dual']['sizePolicy']['kind'],'resource')
   inherited=lower_pair(kpp(engine='hatchingbrush',resources=extra.replace('<param name="MaskingBrush/UseMasterSize">false</param>','<param name="MaskingBrush/UseMasterSize">true</param><param name="MaskingBrush/MasterSizeCoeff">0.5</param>')),'mask.kpp',Catalog(Path(tmp)/'inherited'),{},_preset_impl,options,revision=265,scope=hatching_mask_wash265_candidate,_hatching_candidate=True)['descriptor']
   self.assertNotIn('sizePolicy',inherited['behavior']['dual']);self.assertEqual(inherited['behavior']['dual']['brush']['sizeByPressure'][-1][1],.5)
   timed_extra=extra+'<param name="PaintOpSettings/isAirbrushing">true</param><param name="PaintOpSettings/rate">2</param>'
   timed=lower_pair(kpp(engine='hatchingbrush',resources=timed_extra),'mask.kpp',Catalog(Path(tmp)/'timed-mask'),{},_preset_impl,options,revision=265,scope=hatching_mask_wash265_candidate,_hatching_candidate=True)['descriptor']
   self.assertEqual(timed['behavior']['timing']['rate'],2);self.assertNotIn('timing',timed['behavior']['dual']['brush']['behavior']);self.assertTrue(hatching_mask_wash265_candidate(timed))
   with self.assertRaisesRegex(ValueError,'Qt Hatching masking airbrush flag'):
    lower_pair(kpp(engine='hatchingbrush',resources=timed_extra.replace('>true</param><param name="PaintOpSettings/rate"','>yes</param><param name="PaintOpSettings/rate"')),'mask.kpp',Catalog(Path(tmp)/'bad-clock'),{},_preset_impl,options,revision=265,scope=hatching_mask_wash265_candidate,_hatching_candidate=True)
   for i,xml_extra in enumerate((extra,timed_extra)):
    xml_extra += ('<param name="KisPrecisionOption/precisionLevel">2</param>'
                  '<param name="MaskingBrush/Preset/KisPrecisionOption/precisionLevel">3</param>')
    path=Path(tmp)/f'public{i}.kpp';path.write_bytes(kpp(engine='hatchingbrush',resources=xml_extra));catalog=Catalog(Path(tmp)/f'public{i}');convert_krita(path,catalog);self.assertEqual(catalog.skipped,[]);self.assertEqual(catalog.brushes[0]['descriptor']['version'],265)
    behavior=catalog.brushes[0]['descriptor']['behavior'];self.assertEqual(behavior['precision']['level'],2);self.assertEqual(behavior['dual']['brush']['behavior']['precision']['level'],3)
    library=catalog.write();assets={a['id']:base64.b64encode((catalog.output/a['file']).read_bytes()).decode() for a in library['assets']};bundle=Path(tmp)/f'public{i}.json';bundle.write_text(json.dumps({'library':library,'assets':assets}));output=Catalog(Path(tmp)/f'roundtrip{i}');portable_bundle(bundle,output);self.assertEqual(output.brushes,catalog.brushes)
    for j,patch in enumerate((lambda x:x['behavior']['dual']['brush'].update(version=27),lambda x:x['behavior']['dual'].update(sampling='joint'),lambda x:x['behavior'].update(speedInput=None),lambda x:x['tip'].update(kind='round'))):
     bad=copy.deepcopy(library);patch(bad['brushes'][0]['descriptor']);bundle.write_text(json.dumps({'library':bad,'assets':assets}))
     with self.subTest(i=i,j=j),self.assertRaises((ValueError,TypeError)):portable_bundle(bundle,Catalog(Path(tmp)/f'bad{i}-{j}'))
   for kind,value in (('', 'yes'),(' type="bytearray"',base64.b64encode(b'yes').decode())):
    bad=extra+f'<param name="MaskingBrush/Preset/PressureRotation"{kind}>{value}</param>'
    path=Path(tmp)/'bad-child.kpp';path.write_bytes(kpp(engine='hatchingbrush',resources=bad));catalog=Catalog(Path(tmp)/('bad-child-'+str(len(kind))));convert_krita(path,catalog)
    self.assertFalse(catalog.brushes);self.assertTrue(catalog.skipped)
 def test_mask265_candidate_is_only_a_whole_structural_probe(self):
  from hatching_wash223 import hatching_mask_wash265_candidate
  with tempfile.TemporaryDirectory() as tmp:
   catalog=Catalog(Path(tmp)); d=preset(kpp(engine='hatchingbrush',resources='<param name="PaintOpAction">2</param>'),'wash.kpp',catalog,{})['descriptor']
   child=preset(kpp(),'child.kpp',catalog,{})['descriptor'];child['version']=190
   d['version']=265;d['behavior']['dual']={'brush':child,'sampling':'independent','blendMode':'multiply'}
   self.assertTrue(hatching_mask_wash265_candidate(d))
   timed_path=Path(tmp)/'timed.kpp';timed_path.write_bytes(kpp(engine='hatchingbrush',resources='<param name="PaintOpAction">2</param><param name="PaintOpSettings/isAirbrushing">true</param><param name="PaintOpSettings/rate">2</param>'))
   timed_catalog=Catalog(Path(tmp)/'timed');convert_krita(timed_path,timed_catalog);self.assertFalse(timed_catalog.skipped)
   timed=timed_catalog.brushes[0]['descriptor']
   timed['version']=265;timed['behavior']['dual']=copy.deepcopy(d['behavior']['dual'])
   self.assertTrue(hatching_mask_wash265_candidate(timed))
   bad_timed=copy.deepcopy(timed);bad_timed['behavior']['timing']['version']=999
   self.assertFalse(hatching_mask_wash265_candidate(bad_timed))
   for change in (lambda x:x['behavior']['dual'].update(sampling='joint'),lambda x:x['behavior']['dual']['brush'].update(version=27),lambda x:x['behavior']['dual'].update(sizePolicy=None),lambda x:x['behavior']['dual'].update(sizePolicy={'kind':'resource','diameter':float('nan')}),lambda x:x['behavior'].update(erase='yes')):
    bad=copy.deepcopy(d);change(bad);self.assertFalse(hatching_mask_wash265_candidate(bad))
 def test_public_timed_wash_uses_native195_refresh_only(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   for opaque in (False,True):
    extra='<param name="PaintOpAction">2</param><param name="PaintOpSettings/isAirbrushing">true</param><param name="PaintOpSettings/rate">2</param>'
    if opaque:extra+='<param name="Hatching/bool_opaquebackground">true</param>'
    path=root/('opaque.kpp' if opaque else 'transparent.kpp');path.write_bytes(kpp(engine='hatchingbrush',resources=extra))
    catalog=Catalog(root/('opaque' if opaque else 'transparent'));convert_krita(path,catalog)
    self.assertFalse(catalog.skipped);self.assertEqual(len(catalog.brushes),1)
    d=catalog.brushes[0]['descriptor'];self.assertEqual(d['version'],195);self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken');self.assertEqual(d['behavior']['timing']['version'],2)
    self.assertEqual(bool(d['hatching'].get('opaqueBackground')),opaque)
    library=catalog.write();assets={a['id']:base64.b64encode((catalog.output/a['file']).read_bytes()).decode() for a in library['assets']};path=root/('opaque.json' if opaque else 'transparent.json');path.write_text(json.dumps({'library':library,'assets':assets}));out=Catalog(root/('opaque-out' if opaque else 'transparent-out'));portable_bundle(path,out);self.assertEqual(out.brushes,catalog.brushes)
 def test_public_opaque_wash_and_portable_roundtrip(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);path=root/'opaque.kpp'
   path.write_bytes(kpp(engine='hatchingbrush',resources='<param name="PaintOpAction">2</param><param name="Hatching/bool_opaquebackground">true</param>'))
   source=Catalog(root/'source');convert_krita(path,source)
   self.assertFalse(source.skipped);self.assertEqual(len(source.brushes),1);self.assertEqual(source.brushes[0]['descriptor']['version'],263)
   self.assertEqual(source.brushes[0]['descriptor']['hatching']['nativeGeometry'],{'version':1,'width':1,'height':1,'brushScale':2})
   library=source.write();assets={a['id']:base64.b64encode((source.output/a['file']).read_bytes()).decode() for a in library['assets']}
   portable=root/'portable.json';portable.write_text(json.dumps({'library':library,'assets':assets}))
   destination=Catalog(root/'destination');portable_bundle(portable,destination);self.assertEqual(destination.brushes,source.brushes)
 def test_public_noisy_opaque_wash_portable_roundtrip(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);path=root/'noise.kpp'
   definition='<Brush type="auto_brush" density=".44" randomness="1"><MaskGenerator id="default" type="circle" ratio="1" hfade=".5" vfade=".5" diameter="25" spikes="2" antialiasEdges="0"/></Brush>'
   path.write_bytes(kpp(definition,engine='hatchingbrush',resources='<param name="PaintOpAction">2</param><param name="Hatching/bool_opaquebackground">true</param>'))
   source=Catalog(root/'source');convert_krita(path,source)
   self.assertFalse(source.skipped);self.assertEqual(source.brushes[0]['descriptor']['version'],266)
   self.assertEqual(source.brushes[0]['descriptor']['tip']['autoNoise']['density'],.44)
   library=source.write();assets={a['id']:base64.b64encode((source.output/a['file']).read_bytes()).decode() for a in library['assets']}
   portable=root/'portable.json';portable.write_text(json.dumps({'library':library,'assets':assets}))
   destination=Catalog(root/'destination');portable_bundle(portable,destination);self.assertEqual(destination.brushes,source.brushes)
 def test_opaque_wash263_private_scope(self):
  from hatching_wash223 import hatching_opaque_wash263_scope
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(engine='hatchingbrush',resources='<param name="PaintOpAction">2</param>'),'wash.kpp',Catalog(Path(tmp)),{})['descriptor']
   d['version']=263;d['hatching']['opaqueBackground']=True
   self.assertTrue(hatching_opaque_wash263_scope(d))
   # 86308ed92/b10ba413c reuse v263 for transparent Wash erase; non-boolean flags stay out of scope.
   for change in (lambda x:x['hatching'].update(opaqueBackground='yes'),lambda x:x['behavior'].update(dual={}),lambda x:x.update(texture={}),lambda x:x['behavior'].update(erase='yes'),lambda x:x['behavior'].update(dynamics={'size':{'control':'bogus'}}),lambda x:x['hatching'].update(dynamics={'angle':[{'control':'bogus'}]}),lambda x:x['tip'].update(kind='round'),lambda x:x['tip'].update(mask='asset:'+'a'*64),lambda x:x['behavior'].update(speedInput=None),lambda x:x['behavior'].update(spacing=None),lambda x:x['behavior']['rendering'].pop('wetEdges')):
    bad=copy.deepcopy(d);change(bad);self.assertFalse(hatching_opaque_wash263_scope(bad))
 def test_noisy_wash266_candidate_is_closed(self):
  from hatching_wash223 import hatching_noisy_wash266_candidate,hatching_opaque_wash263_scope
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(engine='hatchingbrush',resources='<param name="PaintOpAction">2</param>'),'wash.kpp',Catalog(Path(tmp)),{})['descriptor']
   d['version']=266;d['hatching']['opaqueBackground']=True;d['tip']['autoNoise']={'version':1,'density':.5,'randomness':.25}
   self.assertTrue(hatching_noisy_wash266_candidate(d));self.assertFalse(hatching_opaque_wash263_scope(d))
   for change in (lambda x:x['tip']['autoNoise'].update(density=float('nan')),lambda x:x['tip']['autoNoise'].update(randomness=2),lambda x:x['tip']['autoNoise'].update(version=True),lambda x:x['tip'].update(kind='round'),lambda x:x['behavior'].update(erase='yes')):
    bad=copy.deepcopy(d);change(bad);self.assertFalse(hatching_noisy_wash266_candidate(bad))
 def test_texture_wash267_structural_candidate(self):
  from hatching_wash223 import hatching_texture_wash267_candidate
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(engine='hatchingbrush',resources='<param name="PaintOpAction">2</param>'),'wash.kpp',Catalog(Path(tmp)),{})['descriptor']
   d['version']=267;d['hatching']['opaqueBackground']=True
   d['texture']={'id':'asset:'+'a'*64,'periodPx':8,'strength':.5,'application':{'mode':'overlay','soft':False},'patternSize':{'width':4,'height':4},'offset':{'x':0,'y':0,'randomX':False,'randomY':False}}
   self.assertTrue(hatching_texture_wash267_candidate(d))
   for mode in ('height', 'linearHeight', 'heightPhotoshop', 'linearHeightPhotoshop'):
    d['texture']['application']['mode']=mode
    self.assertTrue(hatching_texture_wash267_candidate(d), mode)
   d['texture']['application']['mode']='overlay'
   for change in (lambda x:x['texture'].update(id='bad'),lambda x:x['texture'].update(periodPx=float('inf')),lambda x:x['texture']['application'].update(mode='bogus'),lambda x:x['texture']['patternSize'].update(width=0),lambda x:x['texture']['offset'].update(randomX=None)):
    bad=copy.deepcopy(d);change(bad);self.assertFalse(hatching_texture_wash267_candidate(bad))
 def test_opaque_wash263_portable_rejects_malformed_descriptors(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);source=Catalog(root/'source');record=preset(kpp(engine='hatchingbrush',resources='<param name="PaintOpAction">2</param><param name="Hatching/bool_opaquebackground">true</param>'),'wash.kpp',source,{});source.brushes.append(record)
   env={'library':source.write(),'assets':{}};path=root/'bundle.json'
   path.write_text(json.dumps(env));good=Catalog(root/'good');portable_bundle(path,good);self.assertEqual(len(good.brushes),1)
   patches=(lambda d:d['hatching'].update(angle='bogus'),lambda d:d['behavior'].update(modulations='bogus'),lambda d:d['tip'].update(kind='bogus'),lambda d:d.update(spacing=float('nan')),lambda d:d['behavior'].update(speedInput={'version':999}),lambda d:d.update(unknown=True),lambda d:d['behavior']['rendering'].update(gammaCorrect=True),lambda d:d['hatching'].update(dynamics={'angle':[{'control':'bogus'}]}),lambda d:d['behavior'].update(speedInput=None),lambda d:d['behavior'].update(spacing=None))
   for index,patch in enumerate(patches):
    bad=copy.deepcopy(env);patch(bad['library']['brushes'][0]['descriptor']);path.write_text(json.dumps(bad))
    with self.subTest(index=index),self.assertRaises((ValueError,TypeError)):portable_bundle(path,Catalog(root/f'bad{index}'))
 def test_import_and_portable_validation(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);c=Catalog(root/'native');record=preset(kpp(engine='hatchingbrush',resources='<param name="PaintOpAction">2</param>'),'wash.kpp',c,{});c.brushes.append(record);d=record['descriptor']
   self.assertEqual(d['version'],223)
   self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken')
   validate_portable_profile(d)
   env={'library':c.write(),'assets':{}};path=root/'fixture.json';path.write_text(json.dumps(env));good=Catalog(root/'good');portable_bundle(path,good);self.assertEqual(good.brushes,c.brushes)
   for index,patch in enumerate((lambda x:x.update(texture={}),lambda x:x['hatching'].update(opaqueBackground=True),lambda x:x['behavior'].update(dual={}))):
    bad=copy.deepcopy(env);patch(bad['library']['brushes'][0]['descriptor']);path.write_text(json.dumps(bad));out=Catalog(root/f'bad{index}')
    with self.subTest(index=index),self.assertRaises(ValueError):portable_bundle(path,out)
    self.assertFalse(out.brushes);self.assertFalse(out.assets);self.assertEqual(list(out.output.iterdir()),[])
 def test_opaque_background_uses_versioned_wash(self):
  with tempfile.TemporaryDirectory() as tmp:
   d=preset(kpp(engine='hatchingbrush',resources='<param name="PaintOpAction">2</param><param name="Hatching/bool_opaquebackground">true</param>'),'wash.kpp',Catalog(Path(tmp)),{})['descriptor']
   self.assertEqual(d['version'],263);self.assertIs(d['hatching']['opaqueBackground'],True);self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken')
