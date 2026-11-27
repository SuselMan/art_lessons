"""Krita bestMatch checksum applies to scoped PNG/PAT patterns too."""
import base64,hashlib,struct,tempfile,unittest
from pathlib import Path
from test_pattern_bundle_bmp872 import raster,preset_file,bundle

class PatternMd5Legacy872(unittest.TestCase):
 def test_scoped_png_checksum_precedes_filename_and_embedded(self):
  good=raster('PNG');wrong=raster('PNG',(255,)*6);digest=hashlib.md5(good).hexdigest();results=[]
  with tempfile.TemporaryDirectory() as tmp:
   for i,(name,checksum) in enumerate((('own.png',digest),('',digest),('own.png','0'*32))):
    root=Path(tmp)/str(i);root.mkdir()
    extra='<param name="Texture/Pattern/PatternMD5Sum">'+checksum+'</param><param name="Texture/Pattern/Pattern">'+base64.b64encode(wrong).decode()+'</param>'
    c=bundle(root,[('paintoppresets/a.kpp',preset_file(name,extra)),('patterns/own.png',wrong),('patterns/renamed.png',good)])
    self.assertEqual(c.skipped,[]);asset=c.brushes[0]['descriptor']['texture']['id'];results.append((asset,(c.output/c.assets[asset]['file']).read_bytes()))
   self.assertEqual(results[0],results[1]);self.assertNotEqual(results[0],results[2]);self.assertEqual(results[0][1],bytes([0,64,128,0,192,255,32,0]+[0]*8))
 def test_same_kpp_different_selected_pattern_changes_identity(self):
  good=raster('PNG');wrong=raster('PNG',(255,)*6);digest=hashlib.md5(good).hexdigest()
  extra='<param name="Texture/Pattern/PatternMD5Sum">'+digest+'</param>';source=preset_file('own.png',extra)
  with tempfile.TemporaryDirectory() as tmp:
   ids=[]
   for i,members in enumerate(([],[('patterns/renamed.png',good)])):
    root=Path(tmp)/str(i);root.mkdir();c=bundle(root,[('paintoppresets/a.kpp',source),('patterns/own.png',wrong),*members]);self.assertEqual(c.skipped,[]);ids.append(c.brushes[0]['descriptor']['id'])
   self.assertNotEqual(*ids)
 def test_pat_checksum_uses_matched_resource_format_not_requested_extension(self):
  pattern=struct.pack('>6I',25,1,2,2,3,0x47504154)+b'\0'+bytes([0,0,0,64,64,64,128,128,128,255,255,255]);digest=hashlib.md5(pattern).hexdigest()
  with tempfile.TemporaryDirectory() as tmp:
   extra='<param name="Texture/Pattern/PatternMD5Sum">'+digest+'</param>';c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('wrong.png',extra)),('patterns/wrong.png',raster('PNG')),('patterns/actual.pat',pattern)])
   self.assertEqual(c.skipped,[]);asset=c.brushes[0]['descriptor']['texture']['id'];self.assertEqual((c.output/c.assets[asset]['file']).read_bytes(),bytes([0,64,128,255]))
 def test_checksum_search_never_reads_other_resource_types(self):
  from brush_contract import Catalog
  from krita_import import preset
  good=raster('PNG');digest=hashlib.md5(good).hexdigest();wrong=raster('PNG',(255,)*6)
  def unrelated():raise AssertionError('non-pattern resource was read')
  extra='<param name="Texture/Pattern/PatternMD5Sum">'+digest+'</param>'
  with tempfile.TemporaryDirectory() as tmp:
   c=Catalog(Path(tmp));row=preset(preset_file('own.png',extra),'a.kpp',c,{'own.png':wrong,'brushes/other.png':unrelated,'patterns/other.gbr':unrelated,'patterns/other.svg':unrelated})
   asset=row['descriptor']['texture']['id'];self.assertEqual((c.output/c.assets[asset]['file']).read_bytes(),bytes([255,255,255,0,255,255,255,0]+[0]*8))
 def test_gbr_inside_patterns_folder_is_not_pattern_candidate(self):
  payload=struct.pack('>7I',30,2,1,1,1,0x47494d50,25)+b'x\0'+b'\xff';digest=hashlib.md5(payload).hexdigest();wrong=raster('PNG',(255,)*6)
  with tempfile.TemporaryDirectory() as tmp:
   extra='<param name="Texture/Pattern/PatternMD5Sum">'+digest+'</param>';c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('own.png',extra)),('patterns/own.png',wrong),('patterns/other.gbr',payload)])
   self.assertEqual(c.skipped,[]);asset=c.brushes[0]['descriptor']['texture']['id'];self.assertEqual((c.output/c.assets[asset]['file']).read_bytes(),bytes([255,255,255,0,255,255,255,0]+[0]*8))
 def test_png_bytes_are_not_preferred_under_pat_suffix(self):
  data=raster('PNG');digest=hashlib.md5(data).hexdigest()
  with tempfile.TemporaryDirectory() as tmp:
   extra='<param name="Texture/Pattern/PatternMD5Sum">'+digest+'</param>';c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('actual.png',extra)),('patterns/invalid.pat',data),('patterns/actual.png',data)])
   self.assertEqual(c.skipped,[]);asset=c.brushes[0]['descriptor']['texture']['id'];self.assertEqual((c.output/c.assets[asset]['file']).read_bytes(),bytes([0,64,128,0,192,255,32,0]+[0]*8))
 def test_embedded_brush_named_under_patterns_is_not_a_pattern(self):
  data=raster('PNG');wrong=raster('PNG',(255,)*6);digest=hashlib.md5(data).hexdigest()
  with tempfile.TemporaryDirectory() as tmp:
   for i,name in enumerate(('patterns/not-pattern.png','patterns/not-pattern')):
    root=Path(tmp)/str(i);root.mkdir();ref='<resources><resource type="brushes" filename="'+name+'">'+base64.b64encode(data).decode()+'</resource></resources>'
    extra='<param name="Texture/Pattern/PatternMD5Sum">'+digest+'</param>'+ref
    c=bundle(root,[('paintoppresets/a.kpp',preset_file('own.png',extra)),('patterns/own.png',wrong)])
    self.assertEqual(c.skipped,[]);asset=c.brushes[0]['descriptor']['texture']['id'];self.assertEqual((c.output/c.assets[asset]['file']).read_bytes(),bytes([255,255,255,0,255,255,255,0]+[0]*8))
 def test_filename_fallback_rejects_explicit_brush_reference(self):
  data=raster('PNG');ref='<resources><resource type="brushes" filename="not-pattern.png">'+base64.b64encode(data).decode()+'</resource></resources>'
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('not-pattern.png',ref))]);self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
 def test_scoped_bundle_pattern_survives_brush_reference_overlay(self):
  data=raster('PNG');wrong=raster('PNG',(255,)*6);digest=hashlib.md5(data).hexdigest()
  ref='<resources><resource type="brushes" filename="patterns/shared.png">'+base64.b64encode(wrong).decode()+'</resource></resources>'
  extra='<param name="Texture/Pattern/PatternMD5Sum">'+digest+'</param>'+ref
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('missing.png',extra)),('patterns/shared.png',data)])
   self.assertEqual(c.skipped,[]);asset=c.brushes[0]['descriptor']['texture']['id'];self.assertEqual((c.output/c.assets[asset]['file']).read_bytes(),bytes([0,64,128,0,192,255,32,0]+[0]*8))
 def test_linked_pattern_md5_does_not_resolve_to_bundle_brush(self):
  data=raster('PNG');digest=hashlib.md5(data).hexdigest()
  ref='<resources><resource type="patterns" filename="missing.png" md5sum="'+digest+'"/></resources>'
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',preset_file('missing.png',ref)),('brushes/other.png',data)])
   self.assertEqual(c.brushes,[]);self.assertIn('Missing Krita resource reference',c.skipped[0]['reasons'][0])
 def test_filename_fallback_does_not_resolve_to_bundle_brush(self):
  with tempfile.TemporaryDirectory() as tmp:
   for i,namespace in enumerate(('brushes','workspaces')):
    root=Path(tmp)/str(i);root.mkdir();c=bundle(root,[('paintoppresets/a.kpp',preset_file('other.png')),(namespace+'/other.png',raster('PNG'))])
    self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
 def test_mask_component_keeps_zip_origin_for_bare_names(self):
  from test_independent_mask190 import AUTO
  from test_krita_size_strength import authored
  from test_child_drawing_angle120 import P
  params={**P,'PaintOpAction':'2','MaskingBrush/UseMasterSize':'false','MaskingBrush/Preset/brush_definition':AUTO,'MaskingBrush/Preset/PressureRotation':'true','MaskingBrush/Preset/RotationSensor':'<params id="drawingangle" lockedAngleMode="0" fanCornersEnabled="1" fanCornersStep="30"/>','Texture/Pattern/Enabled':'true','Texture/Pattern/PatternFileName':'other.png'}
  with tempfile.TemporaryDirectory() as tmp:
   c=bundle(Path(tmp),[('paintoppresets/a.kpp',authored(params)),('other.png',raster('PNG'))]);self.assertEqual(c.brushes,[]);self.assertIn('Missing Krita resource',c.skipped[0]['reasons'][0])
 def test_explicit_chainmap_override_keeps_its_own_provenance(self):
  from collections import ChainMap
  from krita_import import _ArchiveResource,_archive_resource_keys
  archive={'chosen.png':_ArchiveResource(None,'chosen.png'),'untouched.png':_ArchiveResource(None,'untouched.png')}
  self.assertEqual(_archive_resource_keys(ChainMap({'chosen.png':raster('PNG')},archive)),{'untouched.png'})
