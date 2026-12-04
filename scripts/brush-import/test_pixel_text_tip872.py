"""Public Pixel text tips use a captured immutable coverage bank."""
import base64,io,json,tempfile,unittest,zipfile
from pathlib import Path
from PIL import Image
from brush_contract import Catalog,finalize_identity
from krita_import import convert_krita
from convert import portable_bundle
from test_krita import kpp

FONT='DejaVu Sans,12,-1,5,50,0,0,0,0,0'
class PixelTextTip872(unittest.TestCase):
 def test_qt6_open_type_regular_weight_matches_qt5_regular(self):
  import xml.etree.ElementTree as ET
  from native_mask190 import text_resource
  descriptions = (FONT, 'DejaVu Sans,12,-1,5,400,0,0,0,0,0,0,0,0,0,0,1',
                  'DejaVu Sans,12,-1,5,700,0,0,0,0,0,0,0,0,0,0,1')
  rasters = []
  for font in descriptions:
   external = {}
   text_resource(ET.Element('Brush', {'text': 'Grafetto', 'font': font}), external)
   rasters.append(next(iter(external.values())))
  self.assertEqual(rasters[0], rasters[1])
  self.assertNotEqual(rasters[1], rasters[2])

 def test_fontconfig_collection_selects_the_matched_face(self):
  import xml.etree.ElementTree as ET
  from unittest.mock import Mock, patch
  from native_mask190 import text_resource

  definition = ET.Element('Brush', {'text': 'A', 'font': FONT})
  match = Mock(stdout=f'{__file__}\nDejaVu Sans\n2\n')
  face = Mock()
  face.getname.return_value = ('DejaVu Sans', 'Regular')
  face.getbbox.return_value = (0, -8, 8, 2)
  face.getmetrics.return_value = (8, 2)
  with patch('native_mask190.subprocess.run', return_value=match), \
       patch('native_mask190.ImageFont.truetype', return_value=face) as font, \
       patch('native_mask190.ImageDraw.Draw'):
   text_resource(definition, {})
  font.assert_called_once_with(__file__, 16, index=2)

 def test_shared_helper_ignores_predefined_fields_and_uses_native_spacing(self):
  import xml.etree.ElementTree as ET
  from native_mask190 import text_resource
  base='<Brush type="kis_text_brush" text="AB" font="'+FONT+'"'
  plain,extra={},{}
  a,_=text_resource(ET.fromstring(base+'/>'),plain)
  b,_=text_resource(ET.fromstring(base+' scale="9" angle="2" useAutoSpacing="1" autoSpacingCoeff="7"/>'),extra)
  self.assertEqual(a.attrib,b.attrib);self.assertEqual(plain,extra);self.assertEqual(a.get('spacing'),'1.0')
  self.assertEqual(a.get('BrushVersion'),'2');self.assertEqual(a.get('scale'),'2')
 def test_filter_text_ignores_foreign_scale_and_preserves_identity(self):
  with tempfile.TemporaryDirectory() as t:
   sizes=[]
   for i,scale in enumerate(('1','9')):
    raw=kpp('<Brush type="kis_text_brush" text="AB" font="'+FONT+'" scale="'+scale+'"/>',engine='filter',mode='copy',resources='<param name="Filter/id">invert</param>')
    path=Path(t)/(str(i)+'.kpp');path.write_bytes(raw);c=Catalog(Path(t)/('filter'+str(i)));convert_krita(path,c)
    self.assertFalse(c.skipped);row=c.brushes[0];sizes.append(row['sourceDefaults']['sizePx'])
    self.assertEqual(row['descriptor']['id'],finalize_identity(dict(row['descriptor']),raw,identity_revision='text-ignored-scale-v1')['id'])
   self.assertEqual(sizes[0],sizes[1])
 def test_native_legacy_brush_version_doubles_text_size(self):
  with tempfile.TemporaryDirectory() as t:
   sizes=[]
   for i,version in enumerate((None,'1','2','')):
    attr='' if version is None else ' BrushVersion="'+version+'"'
    raw=kpp('<Brush type="kis_text_brush" text="AB" font="'+FONT+'"'+attr+'/>')
    path=Path(t)/(str(i)+'.kpp');path.write_bytes(raw);c=Catalog(Path(t)/('out'+str(i)));convert_krita(path,c)
    self.assertFalse(c.skipped);row=c.brushes[0];sizes.append(row['sourceDefaults']['sizePx'])
    revision='text-legacy-scale-v1' if version in (None,'1') else None
    self.assertEqual(row['descriptor']['id'],finalize_identity(dict(row['descriptor']),raw,identity_revision=revision)['id'])
   self.assertEqual(sizes[0],2*sizes[2]);self.assertEqual(sizes[1],sizes[0]);self.assertEqual(sizes[3],sizes[2])
 def test_last_unicode_bytearray_keeps_pipe_frames(self):
  with tempfile.TemporaryDirectory() as tmp:
   definition=f'<Brush type="kis_text_brush" text="ЯБЯ" pipe="true" font="{FONT}"/>'
   encoded=base64.b64encode(definition.encode()).decode()
   tips=[]
   for name,raw in [('plain',kpp(definition)),('typed',kpp('<Brush type="overwritten"/>',
                       resources=f'<param name="brush_definition" type="bytearray">{encoded}</param>'))]:
    path=Path(tmp)/(name+'.kpp');path.write_bytes(raw)
    catalog=Catalog(Path(tmp)/name);convert_krita(path,catalog)
    self.assertFalse(catalog.skipped);tips.append(catalog.brushes[0]['descriptor']['tip'])
   self.assertEqual(tips[0],tips[1])
   first,second,third=tips[1]['animation']['frames']
   self.assertEqual(first,third);self.assertNotEqual(first,second)
 def test_empty_pipe_fails_closed_public_pixel(self):
  with tempfile.TemporaryDirectory() as t:
   raw=kpp('<Brush type="kis_text_brush" text="" pipe="true" font="'+FONT+'"/>')
   path=Path(t)/'empty.kpp';path.write_bytes(raw);c=Catalog(Path(t)/'out');convert_krita(path,c)
   self.assertFalse(c.brushes);self.assertIn('Empty text pipe',c.skipped[0]['reasons'][0])
 def test_raster_budget_rejects_before_image_allocation(self):
  import xml.etree.ElementTree as ET
  from unittest.mock import patch
  from native_mask190 import text_resource
  definition=ET.fromstring('<Brush type="kis_text_brush" text="AB" font="'+FONT+'"/>')
  with patch('native_mask190._TEXT_RASTER_BUDGET',1),patch('native_mask190.Image.new',side_effect=AssertionError('image allocated')) as image:
   with self.assertRaisesRegex(ValueError,'Text frames exceed resource budget'):text_resource(definition,{})
   image.assert_not_called()
 def test_public_static_pipe_and_portable(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   for mode,expect_pipe in [('false',False),('TRUE',False),('true',True)]:
    with self.subTest(mode=mode):
     raw=kpp('<Brush type="kis_text_brush" text="AB" font="'+FONT+'" pipe="'+mode+'"/>')
     path=root/(mode+'.kpp');path.write_bytes(raw);c=Catalog(root/('out'+mode));convert_krita(path,c)
     self.assertEqual(c.skipped,[]);row=c.brushes[0];d=row['descriptor'];self.assertEqual(row['source'],path.name)
     self.assertEqual(d.get('tip',{}).get('animation',{}).get('mode')=='incremental',expect_pipe)
     self.assertEqual(d['id'],finalize_identity(dict(d),raw,identity_revision='text-legacy-scale-v1')['id'])
     self.assertTrue(any(n['feature']=='pixelTextTip' and n['status']=='approximate' for n in row['compatibility']))
     self.assertEqual(Image.open(io.BytesIO(base64.b64decode(row['preview'].split(',')[1]))).size,(2,2))
     data={'library':c.write(),'assets':{a:base64.b64encode((c.output/v['file']).read_bytes()).decode() for a,v in c.assets.items()}}
     portable=root/(mode+'.json');portable.write_text(json.dumps(data));reopened=Catalog(root/('round'+mode));portable_bundle(portable,reopened);self.assertEqual(reopened.brushes,c.brushes)
 def test_bundle_keeps_text_presets_with_unavailable_texture(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);p=root/'x.bundle';definition='<Brush type="kis_text_brush" text="AB" font="'+FONT+'"/>'
   with zipfile.ZipFile(p,'w') as z:
    z.writestr('paintoppresets/ok.kpp',kpp(definition));z.writestr('paintoppresets/missing.kpp',kpp(definition,resources='<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/Name">Missing</param>'))
   c=Catalog(root/'out');convert_krita(p,c)
   self.assertEqual(c.skipped,[])
   brushes={row['source']:row for row in c.brushes}
   self.assertEqual(set(brushes),{'ok.kpp','missing.kpp'})
   for row in brushes.values():
    self.assertNotIn('texture',row['descriptor'])
   self.assertTrue(any(note['feature']=='missingTexture' for note in brushes['missing.kpp']['compatibility']))
   self.assertFalse(any(note['feature']=='missingTexture' for note in brushes['ok.kpp']['compatibility']))
