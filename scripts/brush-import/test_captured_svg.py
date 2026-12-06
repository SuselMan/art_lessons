import xml.etree.ElementTree as ET
import io
import json
import base64
import copy
import hashlib
import tempfile
import zipfile
import unittest
from pathlib import Path
from unittest import mock
from PIL import Image
from captured_svg import captured_svg,sanitize_svg,MAX_INPUT

SVG=b'<svg xmlns="http://www.w3.org/2000/svg" width="4" height="2" viewBox="0 0 4 2"><rect width="2" height="2" fill="#ff0000"/></svg>'

def stock_records(case, root):
 from brush_contract import Catalog
 from convert import portable_bundle
 fixtures=Path(__file__).parent/'fixtures'
 historical_bytes=(fixtures/'svg_stock_fallback.json').read_bytes()
 historical=json.loads(historical_bytes)
 expected=json.loads((fixtures/'svg_stock_793d_expected.json').read_text())
 raw=base64.b64decode(historical['sourceKppBase64'])
 resource=base64.b64decode(historical['resourcePngBase64'])
 case.assertEqual(hashlib.sha256(historical_bytes).hexdigest(),'336fb03b9a878ddd48f82585bc1c6f137be276833611a48002449b81a334baa0')
 case.assertEqual(hashlib.sha256(raw).hexdigest(),'2d9d66f34a3f8d0b93a739478ce35d79ec9716c4bad859d04d5d51096b11feb7')
 case.assertEqual(hashlib.sha256(resource).hexdigest(),'a93c17028d894827813ce3f52be4c7f70b5e33571bd9e51ca8fd2975ef03a1a9')
 case.assertEqual(expected['historicFixtureSha256'],hashlib.sha256(historical_bytes).hexdigest())
 case.assertEqual(expected['sourceKppSha256'],hashlib.sha256(raw).hexdigest())
 case.assertEqual(expected['resourcePngSha256'],hashlib.sha256(resource).hexdigest())
 old=historical['descriptor']; new=expected['record']['descriptor']
 case.assertEqual(old['id'],'imported-f638a148129d80e986fa5ccc')
 case.assertEqual(new['id'],'imported-c8cbb622f65163be5b48b529')
 def reference_id(d):
  seed={'schemaVersion':1,'importerRenderingVersion':3,'sourceSettingsSha256':hashlib.sha256(raw).hexdigest(),'rendering':{k:v for k,v in d.items() if k!='id'}}
  return 'imported-'+hashlib.sha256(json.dumps(seed,sort_keys=True,separators=(',',':'),allow_nan=False).encode()).hexdigest()[:24]
 case.assertEqual(reference_id(old),old['id']);case.assertEqual(reference_id(new),new['id'])
 updated=copy.deepcopy(old);updated['opacityByPressure']=[[0,0],[1,1]];updated['flowByPressure']=[[0,0],[1,1]];updated['id']=new['id']
 case.assertEqual(updated,new)
 old_record=copy.deepcopy(expected['record']);old_record['descriptor']=copy.deepcopy(old);old_record['compatibility']=copy.deepcopy(historical['compatibility']);old_record['warnings']=[n['feature']+': '+n['detail'] for n in historical['compatibility'] if n['status']!='supported']
 portable=root/'historical.grafetto-brushes.json';portable.write_text(json.dumps({'library':{'schemaVersion':1,'brushes':[old_record],'assets':expected['assets'],'skipped':[]},'assets':expected['assetDataBase64']}))
 restored=Catalog(root/'historical');portable_bundle(portable,restored)
 case.assertEqual(restored.brushes,[old_record]);case.assertEqual(list(restored.assets.values()),expected['assets'])
 for asset in expected['assets']:
  data=(restored.output/asset['file']).read_bytes();case.assertEqual(hashlib.sha256(data).hexdigest(),asset['id'][6:]);case.assertEqual(base64.b64encode(data).decode(),expected['assetDataBase64'][asset['id']])
 for payload in ({},{expected['assets'][0]['id']:base64.b64encode(b'bad!').decode()}):
  portable.write_text(json.dumps({'library':{'schemaVersion':1,'brushes':[old_record],'assets':expected['assets'],'skipped':[]},'assets':payload}))
  with case.assertRaises(ValueError):portable_bundle(portable,Catalog(root/('invalid-'+str(len(payload)))))
 # Preserve the historical fixture for replay above; new imports apply the
 # native legacy predefined scale to the same source defaults.
 expected=copy.deepcopy(expected);case.assertEqual(expected['record']['sourceDefaults']['sizePx'],2)
 # a2904f349: legacy scale 4 and the effective-scale identity revision.
 expected['record']['sourceDefaults']['sizePx']=8
 # The preserved old input predates mandatory KPP version metadata. Keep its
 # bytes and hash above for replay; re-encode a valid public input separately.
 from krita_import import preset
 with case.assertRaisesRegex(ValueError,'Unsupported or missing Krita KPP version'):
  preset(raw,'historical.kpp',Catalog(root/'unversioned'),{'own.svg':resource})
 from PIL import Image, PngImagePlugin
 from brush_contract import finalize_identity
 source=Image.open(io.BytesIO(raw));info=PngImagePlugin.PngInfo()
 info.add_text('version','5.0');info.add_text('preset',source.info['preset'])
 stream=io.BytesIO();source.save(stream,format='PNG',pnginfo=info);raw=stream.getvalue()
 # KisPredefinedBrushFactory uses 0.25 when the source does not specify spacing.
 current = expected['record']['descriptor']
 current['spacing'] = 0.25
 current['behavior']['spacing']['coefficient'] = 0.25
 expected['record']['descriptor']=finalize_identity(current,raw,identity_revision='predefined-effective-scale-v2')
 return historical, expected, raw, resource

class CapturedSvgTests(unittest.TestCase):
 def test_rgba_image_preserves_size_color_transparency(self):
  im=captured_svg(SVG,'captured-image-v1');self.assertEqual(im.size,(4,2));self.assertEqual(im.getpixel((0,0)),(255,0,0,255));self.assertEqual(im.getpixel((3,0)),(0,0,0,0))
 def test_native_mask_policy_white_gray1000(self):
  im=captured_svg(SVG,'krita-mask-v1');self.assertEqual(im.size,(1000,500));r,g,b,a=im.getpixel((100,100));self.assertEqual((r,g),(g,b));self.assertEqual(a,255);self.assertEqual(im.getpixel((900,100)),(255,255,255,255))
 def test_local_gradient_clip_and_style(self):
  data=b'<svg width="4" height="2"><defs><linearGradient id="a"><stop offset="0" stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient><linearGradient id="b" href="#a"/><clipPath id="c"><rect width="2" height="2"/></clipPath></defs><rect width="4" height="2" style="fill:url(#b);clip-path:url(#c)"/></svg>'
  im=captured_svg(data,'captured-image-v1');self.assertEqual(im.getpixel((3,0))[3],0);self.assertEqual(im.getpixel((0,0))[3],255)
 def test_krita_svg_uses_local_mask_without_applying_clip_path(self):
  data = (b'<svg width="4" height="2"><defs>'
          b'<clipPath id="crop"><rect width="1" height="2"/></clipPath>'
          b'<mask id="keep" maskUnits="userSpaceOnUse" x="0" y="0" width="4" height="2">'
          b'<rect width="2" height="2" fill="white"/></mask></defs>'
          b'<rect width="4" height="2" style="clip-path:url(#crop);mask:url(#keep)"/></svg>')
  captured, _ = sanitize_svg(data, 'krita-mask-v1')
  self.assertNotIn(b'clip-path=', captured)
  self.assertIn(b'mask="url(#keep)"', captured)
  image = captured_svg(data, 'krita-mask-v1')
  self.assertEqual(image.getpixel((375, 245)), (0, 0, 0, 255))
  self.assertEqual(image.getpixel((750, 245)), (255, 255, 255, 255))

  cyclic = data.replace(b'<mask id="keep"', b'<mask id="keep" mask="url(#keep)"')
  with self.assertRaisesRegex(ValueError, 'Cyclic/deep'):
   sanitize_svg(cyclic, 'krita-mask-v1')
  external = data.replace(b'url(#keep)', b'url(https://example.invalid/mask.svg)')
  with self.assertRaisesRegex(ValueError, 'External SVG reference'):
   sanitize_svg(external, 'krita-mask-v1')

 def test_krita_svg_local_marker_and_polyline_mid_uses_start(self):
  data = (b'<svg viewBox="0 0 10 5"><defs>'
          b'<marker id="arrow" markerUnits="userSpaceOnUse" markerWidth="2" markerHeight="2" '
          b'refX="1" refY="1" orient="0.5turn"><path d="M0 0 L2 0 L1 2 Z"/></marker>'
          b'<marker id="other" viewBox="0 0 2 2"><circle cx="1" cy="1" r="1"/></marker></defs>'
          b'<polyline points="2 2 4 2 6 2" fill="none" stroke="black" '
          b'style="marker-start:url(#arrow);marker-mid:url(#other)"/></svg>')
  captured, _ = sanitize_svg(data, 'krita-mask-v1')
  self.assertIn(b'marker-mid="url(#arrow)"', captured)
  self.assertIn(b'orient="180.0"', captured)
  self.assertIn(b'viewBox="0 0 2 2" markerWidth="2.0" markerHeight="2.0"', captured)
  invalid = data.replace(b'marker-start:url(#arrow)', b'marker-start:url(https://example.invalid/marker.svg)')
  with self.assertRaisesRegex(ValueError, 'External SVG reference'):
   sanitize_svg(invalid, 'krita-mask-v1')

 def test_krita_svg_supported_local_filter(self):
  data = (b'<svg viewBox="0 0 10 5"><defs>'
          b'<filter id="offset" x="0%" y="0%" width="200%" height="100%">'
          b'<feOffset dx="2"/></filter></defs>'
          b'<rect x="1" y="1" width="2" height="3" style="filter:url(#offset)"/></svg>')
  captured, _ = sanitize_svg(data, 'krita-mask-v1')
  self.assertIn(b'color-interpolation-filters="sRGB"', captured)
  self.assertIn(b'filter="url(#offset)"', captured)
  image = captured_svg(data, 'krita-mask-v1')
  self.assertEqual(image.getpixel((150, 200))[:3], (255, 255, 255))
  self.assertEqual(image.getpixel((350, 200))[:3], (0, 0, 0))
  forbidden = data.replace(b'url(#offset)', b'url(https://example.invalid/filter.svg)')
  with self.assertRaisesRegex(ValueError, 'External SVG reference'):
   sanitize_svg(forbidden, 'krita-mask-v1')

 def test_krita_svg_ignores_whole_filter_with_unsupported_primitive(self):
  data = (b'<svg viewBox="0 0 10 5"><defs><filter id="ignored">'
          b'<feOffset dx="2"/><feImage href="https://example.invalid/img.png"/>'
          b'</filter></defs><rect width="2" height="3" filter="url(#ignored)"/></svg>')
  captured, _ = sanitize_svg(data, 'krita-mask-v1')
  self.assertNotIn(b'filter', captured)
  self.assertNotIn(b'example.invalid', captured)
  with self.assertRaisesRegex(ValueError, 'Unsupported SVG element'):
   sanitize_svg(data, 'captured-image-v1')

 def test_inline_style_overrides_presentation_attribute(self):
  data=SVG.replace(b'fill="#ff0000"',b'fill="#ff0000" style="fill:#0000ff"')
  im=captured_svg(data,'captured-image-v1')
  self.assertEqual(im.getpixel((0,0)),(0,0,255,255))
  external=data.replace(b'fill:#0000ff',b'fill:url(https://example.invalid/a)')
  with self.assertRaises(ValueError):sanitize_svg(external,'captured-image-v1')
 def test_stylesheet_cascade_follows_qt_document_order(self):
  data = (b'<svg width="4" height="2"><rect width="1" height="2" fill="red"/>'
          b'<style>rect{fill:blue}.paint{fill:yellow}#accent{fill:purple}.paint{fill:orange}</style>'
          b'<rect x="1" width="1" height="2" class="paint" fill="red"/>'
          b'<rect x="2" width="1" height="2" id="accent" class="paint" fill="red"/>'
          b'<rect x="3" width="1" height="2" id="inline" class="paint" style="fill:green"/>'
          b'</svg>')
  sanitized, _ = sanitize_svg(data, 'krita-mask-v1')
  self.assertNotIn(b'<style', sanitized)
  image = captured_svg(data, 'captured-image-v1')
  self.assertEqual(list(image.crop((0, 0, 4, 1)).getdata()),
                   [(255, 0, 0, 255), (255, 165, 0, 255), (128, 0, 128, 255), (0, 128, 0, 255)])
  external = data.replace(b'fill:orange', b'fill:url(https://example.invalid/a)')
  with self.assertRaisesRegex(ValueError, 'External SVG reference'):
   sanitize_svg(external, 'krita-mask-v1')

 def test_stylesheet_matches_parent_and_ancestor_selectors(self):
  data = (b'<svg width="4" height="2"><style>'
          b'/* global paint */ .paint, .other{fill:red}'
          b'g.outer RECT.paint{fill:blue}'
          b'g.outer > rect.paint{fill:green}'
          b'linearGradient .gradientStop{stop-color:red}'
          b'.gradientStop{stop-color:blue}'
          b'</style><defs><linearGradient id="r"><stop class="gradientStop"/></linearGradient></defs>'
          b'<g class="outer"><rect width="1" height="2" class="paint"/>'
          b'<g><rect x="1" width="1" height="2" class="paint"/></g></g>'
          b'<rect x="2" width="1" height="2" class="other"/></svg>')
  sanitized, _ = sanitize_svg(data, 'krita-mask-v1')
  self.assertIn(b'stop-color="blue"', sanitized)
  image = captured_svg(data, 'captured-image-v1')
  self.assertEqual(list(image.crop((0, 0, 3, 1)).getdata()),
                   [(0, 128, 0, 255), (0, 0, 255, 255), (255, 0, 0, 255)])

 def test_stylesheet_matches_qt_graphics_siblings(self):
  data = (b'<svg width="4" height="2"><style>'
          b'.start~.paint{fill:blue}.start+.paint{fill:green}'
          b'</style><rect class="start" width="1" height="2"/>'
          b'<linearGradient id="gradient"><stop/></linearGradient>'
          b'<rect class="paint" x="1" width="1" height="2"/>'
          b'<rect class="paint" x="2" width="1" height="2"/>'
          b'<g><rect class="paint" x="3" width="1" height="2"/></g></svg>')
  image = captured_svg(data, 'captured-image-v1')
  self.assertEqual(list(image.crop((1, 0, 4, 1)).getdata()),
                   [(0, 128, 0, 255), (0, 0, 255, 255), (0, 0, 0, 255)])

 def test_stylesheet_matches_universal_and_attribute_presence(self):
  data = (b'<svg width="4" height="2"><style>'
          b'*{fill:red}.paint{fill:blue}*[id]{fill:green}rect[xml\\:id]{fill:purple}'
          b'</style><rect width="1" height="2"/>'
          b'<rect class="paint" x="1" width="1" height="2"/>'
          b'<rect id="paint" class="paint" x="2" width="1" height="2"/></svg>')
  image = captured_svg(data, 'captured-image-v1')
  self.assertEqual(list(image.crop((0, 0, 3, 1)).getdata()),
                   [(255, 0, 0, 255), (0, 0, 255, 255), (128, 0, 128, 255)])

 def test_stylesheet_matches_qualified_local_id_used_by_svg_reference(self):
  data = (b'<svg width="4" height="2"><style>.paint{fill:blue}'
          b'rect#shape.paint.bright{fill:red}</style>'
          b'<defs><rect xml:id="shape" class="paint bright" width="1" height="2"/></defs>'
          b'<use href="#shape" x="1"/></svg>')
  sanitized, _ = sanitize_svg(data, 'krita-mask-v1')
  self.assertIn(b'id="shape"', sanitized)
  image = captured_svg(data, 'captured-image-v1')
  self.assertEqual(image.getpixel((1, 0)), (255, 0, 0, 255))

 def test_local_use_renders_referenced_geometry_in_both_policies(self):
  data=b'<svg xmlns:xlink="http://www.w3.org/1999/xlink" width="4" height="2"><defs><g id="a"><rect width="1" height="2" fill="black"/></g></defs><use href="#a" x="1"/><use xlink:href="#a" x="3"/></svg>'
  im=captured_svg(data,'captured-image-v1')
  self.assertEqual([im.getpixel((x,0))[3]for x in range(4)],[0,255,0,255])
  mask=captured_svg(data,'krita-mask-v1')
  self.assertEqual([mask.getpixel((x,50))[0]for x in (125,375,625,875)],[255,0,255,0])
 def test_local_symbol_uses_its_own_viewport_for_krita_mask(self):
  data = (b'<svg width="4" height="2"><defs>'
          b'<symbol id="tip" width="2" height="2" viewBox="0 0 1 1">'
          b'<rect width="1" height="1" fill="black"/></symbol>'
          b'</defs><use href="#tip" x="1" width="1" height="1"/></svg>')
  captured = captured_svg(data, 'captured-image-v1')
  self.assertEqual([captured.getpixel((x, 0))[3] for x in range(4)], [0, 255, 0, 0])
  mask = captured_svg(data, 'krita-mask-v1')
  self.assertEqual([mask.getpixel((x, 50))[0] for x in (125, 375, 625, 875)], [255, 0, 0, 255])

 def test_embedded_png_image_uses_krita_image_rectangle(self):
  png = io.BytesIO()
  Image.new('RGBA', (1, 1), (0, 0, 0, 255)).save(png, 'PNG')
  data = (b'<svg width="4" height="4"><image x="1" width="1" height="3" '
          b'href="data:image/png;base64,' + base64.b64encode(png.getvalue()) + b'"/></svg>')
  captured = captured_svg(data, 'captured-image-v1')
  self.assertEqual(captured.getpixel((1, 0))[3], 0)
  self.assertEqual(captured.getpixel((1, 1))[3], 255)
  mask = captured_svg(data, 'krita-mask-v1')
  self.assertEqual([mask.getpixel((x, 50))[0] for x in (125, 375, 625, 875)], [255, 0, 255, 255])

 def test_krita_svg_embedded_gif_uses_only_the_first_frame(self):
  gif = io.BytesIO()
  first = Image.new('RGB', (2, 1), 'black')
  second = Image.new('RGB', (2, 1), 'white')
  first.save(gif, 'GIF', save_all=True, append_images=[second], duration=100)
  data = (b'<svg width="2" height="1"><image width="2" height="1" '
          b'href="data:image/gif;base64,' + base64.b64encode(gif.getvalue()) + b'"/></svg>')
  mask = captured_svg(data, 'krita-mask-v1')
  self.assertEqual(mask.getpixel((250, 250)), (0, 0, 0, 255))
  with self.assertRaisesRegex(ValueError, 'Unsupported embedded SVG image format'):
   sanitize_svg(data, 'captured-image-v1')

 def test_krita_svg_embedded_tiff_uses_only_the_first_page(self):
  image = io.BytesIO()
  first = Image.new('RGB', (2, 1), 'black')
  second = Image.new('RGB', (2, 1), 'white')
  first.save(image, 'TIFF', save_all=True, append_images=[second])
  data = (b'<svg width="2" height="1"><image width="2" height="1" '
          b'href="data:image/tiff;base64,' + base64.b64encode(image.getvalue()) + b'"/></svg>')
  mask = captured_svg(data, 'krita-mask-v1')
  self.assertEqual(mask.getpixel((250, 250)), (0, 0, 0, 255))
  with self.assertRaisesRegex(ValueError, 'Unsupported embedded SVG image format'):
   sanitize_svg(data, 'captured-image-v1')

 def test_krita_svg_image_uses_qt_dimensions_and_unscaled_origin(self):
  png = io.BytesIO()
  Image.new('RGBA', (1, 1), 'black').save(png, 'PNG')
  data = (b'<svg width="20" height="10"><image x="2mm" y="3%" width="4pt" height="6pc" '
          b'href="data:image/png;base64,' + base64.b64encode(png.getvalue()) + b'"/></svg>')
  sanitized, _ = sanitize_svg(data, 'krita-mask-v1')
  self.assertIn(b'x="2.0" y="3.0" width="5.0" height="6.0"', sanitized)

 def test_krita_svg_xlink_href_takes_precedence(self):
  data = (b'<svg xmlns:xlink="http://www.w3.org/1999/xlink" width="4" height="2">'
          b'<defs><rect id="tip" width="1" height="2"/></defs>'
          b'<use href="#ignored" xlink:href="#tip"/></svg>')
  sanitized, _ = sanitize_svg(data, 'krita-mask-v1')
  self.assertIn(b'<use href="#tip"', sanitized)
  fallback, _ = sanitize_svg(data.replace(b'href="#ignored" xlink:href="#tip"', b'href="#tip" xlink:href=""'),
                             'krita-mask-v1')
  self.assertIn(b'<use href="#tip"', fallback)

 def test_embedded_jpeg_and_bmp_normalize_to_png(self):
  for mime, image_format in (('jpeg', 'JPEG'), ('bmp', 'BMP')):
   raster = io.BytesIO()
   Image.new('RGB', (1, 1), 'black').save(raster, image_format)
   data = (b'<svg width="4" height="2"><image width="1" height="2" href="data:image/'
           + mime.encode() + b';base64,' + base64.b64encode(raster.getvalue()) + b'"/></svg>')
   with self.subTest(mime=mime):
    sanitized, _ = sanitize_svg(data, 'krita-mask-v1')
    self.assertIn(b'href="data:image/png;base64,', sanitized)

 def test_svg_images_reject_external_and_mislabeled_resources(self):
  for href in (b'local.png', b'#local', b'data:image/svg+xml;base64,PHN2Zy8+', b'data:image/png;base64,PHN2Zy8+'):
   data = b'<svg width="4" height="2"><image width="1" height="2" href="' + href + b'"/></svg>'
   with self.subTest(href=href), self.assertRaises(ValueError):
    sanitize_svg(data, 'krita-mask-v1')

 def test_krita_svg_symbol_viewbox_supplies_unspecified_dimensions(self):
  data = (b'<svg width="4" height="2"><defs><symbol id="tip" viewBox="0 0 2 2">'
          b'<rect width="2" height="2"/></symbol></defs>'
          b'<use href="#tip" width="1" height="1"/></svg>')
  sanitized, _ = sanitize_svg(data, 'krita-mask-v1')
  self.assertIn(b'<use href="#tip" width="2.0" height="2.0"', sanitized)

 def test_krita_svg_symbol_uses_viewbox_extent_and_explicit_aspect(self):
  data = (b'<svg width="4" height="4"><defs>'
          b'<symbol id="tip" width="4" height="2" viewBox="7 9 2 2" preserveAspectRatio="xMaxYMin meet">'
          b'<rect width="2" height="2"/></symbol></defs><use href="#tip"/></svg>')
  sanitized, _ = sanitize_svg(data, 'krita-mask-v1')
  self.assertIn(b'viewBox="0.0 0.0 2.0 2.0"', sanitized)
  mask = captured_svg(data, 'krita-mask-v1')
  self.assertEqual([mask.getpixel((x, 250))[0] for x in (125, 375, 625, 875)], [255, 255, 0, 0])

 def test_krita_svg_symbol_origin_moves_clip_without_moving_paint(self):
  data = (b'<svg width="4" height="4"><defs>'
          b'<symbol id="tip" x="1" width="2" height="2" viewBox="7 9 2 2">'
          b'<rect width="2" height="2"/></symbol></defs><use x="2" href="#tip"/></svg>')
  mask = captured_svg(data, 'krita-mask-v1')
  self.assertEqual([mask.getpixel((x, 250))[0] for x in (125, 375, 625, 875)], [255, 255, 0, 255])

 def test_svg_text_inherits_local_group_font(self):
  raw = (b'<svg width="48" height="24"><style>g.words{font-family:"DejaVu Sans";font-size:16}</style>'
         b'<g class="words"><text x="2" y="19" font-size="inherit">Ink</text></g></svg>')
  sanitized, _ = sanitize_svg(raw, 'captured-image-v1')
  group = ET.fromstring(sanitized).find('{http://www.w3.org/2000/svg}g')
  self.assertEqual(group.get('font-family'), 'DejaVu Sans')
  self.assertEqual(float(group.get('font-size')), 16)
  self.assertNotIn(b'font-size="inherit"', sanitized)

 def test_krita_svg_font_weight_clamps_numeric_values_and_keeps_small_caps(self):
  raw = (b'<svg width="48" height="24"><style>g.words{font-variant:small-caps;font-weight:950}</style>'
         b'<g class="words"><text x="2" y="19"><tspan font-weight="50">Ink</tspan></text></g></svg>')
  sanitized, _ = sanitize_svg(raw, 'krita-mask-v1')
  self.assertIn(b'<g font-variant="small-caps" font-weight="900">', sanitized)
  self.assertIn(b'<tspan font-weight="100">', sanitized)

 def test_krita_svg_relative_font_weight_uses_native_steps(self):
  raw = (b'<svg width="48" height="24"><defs><text id="sample" font-weight="bolder">Ink</text></defs>'
         b'<g font-weight="550"><use href="#sample"/><text font-weight="lighter">Dot</text></g></svg>')
  sanitized, _ = sanitize_svg(raw, 'krita-mask-v1')
  self.assertIn(b'id="sample" font-weight="650"', sanitized)
  self.assertIn(b'font-weight="450">Dot', sanitized)
  extreme = raw.replace(b'font-weight="550"', b'font-weight="950"').replace(b'font-weight="lighter"', b'font-weight="-1"')
  self.assertIn(b'font-weight="850">Dot', sanitize_svg(extreme, 'krita-mask-v1')[0])
  conflicting = raw.replace(b'</svg>', b'<use href="#sample"/></svg>')
  with self.assertRaisesRegex(ValueError, 'depends on use context'):
   sanitize_svg(conflicting, 'krita-mask-v1')

 def test_krita_embedded_font_uses_glyph_advances_and_missing_glyph(self):
  raw = (b'<svg width="48" height="24"><defs><font id="font" horiz-adv-x="500">'
         b'<font-face font-family="Local" units-per-em="1000"><font-face-src>'
         b'<font-face-uri href="file:///ignored.font"/></font-face-src></font-face>'
         b'<glyph unicode="AB" horiz-adv-x="601" d="M0 0 L400 0 L400 800 Z"/>'
         b'<missing-glyph d="M0 0 L300 0 L300 500 Z"/></font></defs>'
         b'<g font-family="Local" font-size="12"><text x="24" y="12" text-anchor="middle">A<tspan>Z</tspan></text></g></svg>')
  sanitized, _ = sanitize_svg(raw, 'krita-mask-v1')
  self.assertIn(b'translate(24.0 12.0) scale(0.012 -0.012)', sanitized)
  self.assertIn(b'd="M0 0 L400 0 L400 800 Z" transform="translate(-550 0)"', sanitized)
  self.assertIn(b'd="M0 0 L300 0 L300 500 Z" transform="translate(51.0 0)"', sanitized)
  self.assertNotIn(b'ignored.font', sanitized)
  self.assertNotIn(b'<text', sanitized)

 def test_krita_embedded_font_keeps_inherited_stroke_in_text_coordinates(self):
  raw = (b'<svg width="48" height="24"><defs><font id="Local" horiz-adv-x="500">'
         b'<font-face units-per-em="1000"/><glyph unicode="A" d="M0 0 L400 800"/></font></defs>'
         b'<g font-family="Local" font-size="10" stroke="black" stroke-width="2">'
         b'<text x="2" y="12">A</text></g></svg>')
  sanitized, _ = sanitize_svg(raw, 'krita-mask-v1')
  self.assertIn(b'<g stroke-width="200.0" transform="translate(2.0 12.0) scale(0.01 -0.01)">', sanitized)

  dashed = raw.replace(b'stroke-width="2"', b'stroke-width="2" stroke-dasharray="4,2" stroke-dashoffset="1"')
  sanitized, _ = sanitize_svg(dashed, 'krita-mask-v1')
  self.assertIn(b'<g stroke-width="200.0" stroke-dasharray="400.0 200.0" stroke-dashoffset="100.0"', sanitized)

 def test_krita_direct_uses_can_choose_different_embedded_font_sizes(self):
  raw = (b'<svg viewBox="0 0 80 40"><defs>'
         b'<font id="Local" horiz-adv-x="500"><glyph unicode="A" d="M0 0 L5 5 Z"/></font>'
         b'<text id="word">A</text></defs>'
         b'<use href="#word" font-family="Local" font-size="12"/>'
         b'<use href="#word" x="30" font-family="Local" font-size="24"/></svg>')
  captured, _ = sanitize_svg(raw, 'krita-mask-v1')
  self.assertIn(b'scale(0.012 -0.012)', captured)
  self.assertIn(b'scale(0.024 -0.024)', captured)
  self.assertIn(b'href="#grafetto-font-1"', captured)

 def test_krita_nested_uses_inherit_font_from_each_outer_use(self):
  raw = (b'<svg viewBox="0 0 80 40"><defs>'
         b'<font id="Local" horiz-adv-x="500"><glyph unicode="A" d="M0 0 L5 5 Z"/></font>'
         b'<text id="word">A</text><g id="label"><use href="#word"/></g></defs>'
         b'<use href="#label" font-family="Local" font-size="12"/>'
         b'<use href="#label" x="30" font-family="Local" font-size="24"/>'
         b'<use href="#label" x="60" font-family="Local" font-size="12"/></svg>')
  captured, _ = sanitize_svg(raw, 'krita-mask-v1')
  self.assertEqual(captured.count(b'scale(0.012 -0.012)'), 1)
  self.assertEqual(captured.count(b'scale(0.024 -0.024)'), 1)
  self.assertEqual(captured.count(b'href="#grafetto-font-1"'), 2)
  self.assertEqual(captured.count(b'id="label"'), 1)
  self.assertEqual(captured.count(b'id="word"'), 1)

 def test_krita_embedded_font_must_be_registered_before_style_declaration(self):
  raw = (b'<svg viewBox="0 0 80 40"><text id="early" font-family="Local" font-size="12">A</text>'
         b'<defs><font id="Local"><glyph unicode="A" d="M0 0 L5 5 Z"/></font></defs>'
         b'<text id="late" font-family="Local" font-size="12">A</text>'
         b'<text id="quoted" font-family="&quot;Local&quot;" font-size="12">A</text>'
         b'<text id="padded" font-family=" Local " font-size="12">A</text></svg>')
  captured, _ = sanitize_svg(raw, 'krita-mask-v1')
  self.assertIn(b'<text id="early"', captured)
  self.assertIn(b'<g id="late"', captured)
  self.assertIn(b'<text id="quoted"', captured)
  self.assertIn(b'<text id="padded"', captured)

 def test_krita_pattern_font_uses_definition_styles(self):
  raw = (b'<svg viewBox="0 0 80 40"><defs>'
         b'<font id="Local" horiz-adv-x="500"><glyph unicode="A" d="M0 0 L5 5 Z"/></font>'
         b'<pattern id="grid" patternUnits="userSpaceOnUse" width="10" height="10" '
         b'font-family="Local" font-size="12">'
         b'<text>A</text></pattern></defs>'
         b'<rect width="80" height="40" fill="url(#grid)" font-size="24"/></svg>')
  captured, _ = sanitize_svg(raw, 'krita-mask-v1')
  self.assertIn(b'scale(0.012 -0.012)', captured)
  self.assertNotIn(b'<text', captured)

 def test_krita_embedded_font_retains_gradient_across_individual_glyphs(self):
  raw = (b'<svg width="48" height="24"><defs><font id="Local" horiz-adv-x="500">'
         b'<font-face units-per-em="1000"/><glyph unicode="A" d="M0 0 L400 0 L400 800 Z"/></font>'
         b'<linearGradient id="paint" gradientUnits="userSpaceOnUse" x1="0" x2="400">'
         b'<stop offset="0" stop-color="transparent"/><stop offset="1" stop-color="black"/>'
         b'</linearGradient></defs><text font-family="Local" font-size="12" '
         b'fill="url(#paint)" stroke="url(#paint)" y="18">AA</text></svg>')
  captured, _ = sanitize_svg(raw, 'krita-mask-v1')
  self.assertIn(b'fill="url(#paint)" stroke="url(#paint)"', captured)
  self.assertIn(b'd="M0 0 L400 0 L400 800 Z" transform="translate(0 0)"', captured)
  self.assertIn(b'd="M0 0 L400 0 L400 800 Z" transform="translate(500.0 0)"', captured)

 def test_krita_svg_local_tile_uses_document_percentages_and_rejects_cycles(self):
  raw = (b'<svg viewBox="0 0 80 40"><defs><pattern id="grid" patternUnits="userSpaceOnUse" '
         b'x="5%" width="25%" height="50%" viewBox="0 0 10 5">'
         b'<rect width="8" height="4"/></pattern></defs>'
         b'<rect width="80" height="40" fill="url(#grid)"/></svg>')
  captured, _ = sanitize_svg(raw, 'krita-mask-v1')
  self.assertIn(b'x="4.0" width="20.0" height="20.0"', captured)
  self.assertIn(b'preserveAspectRatio="none"', captured)
  cyclic = raw.replace(b'width="8" height="4"', b'width="8" height="4" fill="url(#grid)"')
  with self.assertRaisesRegex(ValueError, 'Cyclic/deep SVG references'):
   sanitize_svg(cyclic, 'krita-mask-v1')

 def test_simple_local_text_and_tspan_render(self):
  data=b'<svg width="48" height="24"><text x="2" y="19" font-family="sans-serif" font-size="16"><tspan>Graf</tspan>etto</text></svg>'
  sanitized,size=sanitize_svg(data,'captured-image-v1')
  self.assertEqual(size,(48,24));self.assertIn(b'<tspan>Graf</tspan>etto',sanitized)
  im=captured_svg(data,'captured-image-v1')
  self.assertIsNotNone(im.getchannel('A').getbbox())
 def test_use_expansion_is_bounded_before_rasterization(self):
  defs=[b'<rect id="s0" width="1" height="1"/>']
  for index in range(1,16):
   defs.append(f'<g id="s{index}"><use href="#s{index-1}"/><use href="#s{index-1}"/></g>'.encode())
  data=b'<svg width="2" height="2"><defs>'+b''.join(defs)+b'</defs><use href="#s15"/></svg>'
  with mock.patch('captured_svg.subprocess.run',side_effect=AssertionError('unexpected decoder')):
   with self.assertRaisesRegex(ValueError,'expansion limit'):captured_svg(data,'captured-image-v1')
 def test_xml_declaration(self):self.assertEqual(sanitize_svg(b'<?xml version="1.0"?>'+SVG,'captured-image-v1')[1],(4,2))
 def test_dangerous_inputs_never_spawn_decoder(self):
  # Plain local <text> is supported since b8c21e2f2; font-family styling stays rejected.
  bad=[b'<!DOCTYPE svg [<!ENTITY a SYSTEM "file:///etc/passwd">]>'+SVG,SVG.replace(b'<rect',b'<script'),SVG.replace(b'<rect',b'<image href="file:///etc/passwd"'),SVG.replace(b'<rect',b'<foreignObject'),SVG.replace(b'<rect',b'<use href="#a"'),SVG.replace(b'fill="#ff0000"',b'fill="url(https://x)"'),SVG.replace(b'fill="#ff0000"',b'style="font-family:serif"'),SVG.replace(b'fill="#ff0000"',b'fill="u\\72l(file:///x)"'),SVG.replace(b'<rect',b'<filter'),SVG.decode().encode('utf-16')]
  with mock.patch('captured_svg.subprocess.run',side_effect=AssertionError('unsafe spawn')):
   for data in bad:
    with self.subTest(data=data[:40]),self.assertRaises(ValueError):captured_svg(data,'captured-image-v1')
 def test_cycles_and_unknown_local_refs(self):
  for defs in [b'<linearGradient id="a" href="#b"/><linearGradient id="b" href="#a"/>',b'<linearGradient id="a" href="#absent"/>']:
   with self.assertRaises(ValueError):sanitize_svg(b'<svg width="2" height="2"><defs>'+defs+b'</defs></svg>','captured-image-v1')
 def test_bounds_before_decoder(self):
  cases=[SVG+b' '*(MAX_INPUT+1),SVG.replace(b'width="4"',b'width="9000"'),b'<svg width="4096" height="4096"/>',b'<svg width="2" height="2">'+b'<g/>'*4096+b'</svg>',SVG.replace(b'viewBox="0 0 4 2"',b'viewBox="0 0 0 2"')]
  for data in cases:
   with self.subTest(length=len(data)),self.assertRaises(ValueError):sanitize_svg(data,'captured-image-v1')
 def test_native_fractional_viewbox_uses_qt_rect_extents(self):
  raw = b'<svg viewBox=".4 0 4.4 2.4"><rect width="4" height="2"/></svg>'
  sanitized, size = sanitize_svg(raw, 'krita-mask-v1')
  self.assertEqual(size, (1000, 400))
  self.assertIn(b'viewBox=".4 0 4.4 2.4"', sanitized)
  with self.assertRaisesRegex(ValueError, 'Empty Krita SVG viewBox'):
   sanitize_svg(raw.replace(b'.4 0 4.4 2.4', b'0 0 .4 .4'), 'krita-mask-v1')

 def test_native_zero_height_is_rejected(self):
  with self.assertRaises(ValueError):sanitize_svg(b'<svg viewBox="0 0 1000000 1"/>','krita-mask-v1')
 def test_sanitizer_rejects_namespace_base_and_duplicate_id(self):
  for data in [SVG.replace(b'<rect',b'<rect xml:base="file:///x"'),b'<svg width="2" height="2"><g id="a"/><g id="a"/></svg>']:
   with self.assertRaises(ValueError):sanitize_svg(data,'captured-image-v1')
 def test_selfcontained_historical_stock_descriptor_and_notes(self):
  from krita_import import convert_krita
  from brush_contract import Catalog
  with tempfile.TemporaryDirectory()as tmp:
   fixture,expected,raw,resource=stock_records(self,Path(tmp));catalog=Catalog(Path(tmp)/'new')
   path=Path(tmp)/'stock-fixture.kpp';path.write_bytes(raw);convert_krita(path,catalog,{'own.svg':resource})
   self.assertEqual(catalog.skipped,[]);self.assertEqual(catalog.brushes,[expected['record']]);self.assertEqual(list(catalog.assets.values()),expected['assets'])
   for asset in expected['assets']:self.assertEqual(base64.b64encode((catalog.output/asset['file']).read_bytes()).decode(),expected['assetDataBase64'][asset['id']])
 def test_stock_prepared_png_path_does_not_invoke_new_decoder(self):
  from PIL import Image
  from krita_import import raster
  out=io.BytesIO();Image.new('RGB',(2,2),'white').save(out,format='PNG')
  with mock.patch('captured_svg.captured_svg',side_effect=AssertionError('stock fallback changed')):
   self.assertEqual(raster(out.getvalue(),'stock.svg',svg_policy='krita-mask-v1').size,(2,2))
 def test_long_ids_and_hex_colors_are_not_numeric_coordinates(self):
  im=captured_svg(b'<svg width="2" height="2"><defs><linearGradient id="gradient123456789"><stop offset="0" stop-color="#12345678"/></linearGradient></defs><rect width="2" height="2" fill="url(#gradient123456789)"/></svg>','captured-image-v1')
  self.assertEqual(im.size,(2,2));self.assertGreater(im.getpixel((0,0))[3],0)
 def test_longest_dag_path_checks_reused_short_first_subtree(self):
  # c is visited first via defs (short route), but later referenced after a
  # 60-node gradient href chain. Memoizing done-only misses total depth>64.
  defs=b'<linearGradient id="c"><stop/></linearGradient>'+b''.join(('<linearGradient id="g%d" href="#%s"/>'%(i,'c'if i==0 else'g%d'%(i-1))).encode()for i in range(63))
  with self.assertRaisesRegex(ValueError,'deep'):sanitize_svg(b'<svg width="2" height="2"><defs>'+defs+b'</defs><rect width="2" height="2" fill="url(#g62)"/></svg>','captured-image-v1')
 def test_bom_comment_metadata_and_editor_attributes_preserve_path(self):
  data=b'\xef\xbb\xbf<?xml version="1.0"?><!-- artist notes --><svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" width="2" height="2" inkscape:version="1.4"><title>Own artist brush</title><desc>Notes</desc><metadata><anything href="file:///not-rendered"/></metadata><path sodipodi:nodetypes="cccc" d="M0 0H2V2H0Z" fill="red"/></svg>'
  im=captured_svg(data,'captured-image-v1');self.assertEqual(im.getpixel((0,0)),(255,0,0,255))
 def test_mask_viewbox_native_policy_and_image_viewport_are_distinct(self):
  data=b'<svg width="20" height="10" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>'
  self.assertEqual(sanitize_svg(data,'krita-mask-v1')[1],(1000,1000))
  self.assertEqual(sanitize_svg(data,'captured-image-v1')[1],(20,10))
  with self.assertRaises(ValueError):sanitize_svg(data.replace(b'20',b'20%'),'krita-mask-v1')
 def test_comment_cannot_hide_doctype_or_malformed_delimiters(self):
  for data in [b'<!--bad--comment-->'+SVG,b'<!--open'+SVG,b'<!--ok--><!DOCTYPE svg>'+SVG]:
   with self.assertRaises(ValueError):sanitize_svg(data,'captured-image-v1')
 def test_genuine_bundle_captured_svg_member_reaches_real_decoder(self):
  from PIL import Image,PngImagePlugin
  from brush_contract import Catalog
  from krita_import import convert_krita
  xml='<Preset paintopid="paintbrush" name="Own bundled SVG"><param name="brush_definition">&lt;Brush type="svg_brush" filename="own.svg" scale="1" ratio="1"/&gt;</param></Preset>'
  info=PngImagePlugin.PngInfo();info.add_text('version','5.0');info.add_text('preset',xml);stream=io.BytesIO();Image.new('RGBA',(2,2)).save(stream,format='PNG',pnginfo=info)
  with tempfile.TemporaryDirectory()as tmp:
   path=Path(tmp)/'own.bundle'
   with zipfile.ZipFile(path,'w')as archive:archive.writestr('paintoppresets/own.kpp',stream.getvalue());archive.writestr('brushes/own.svg',SVG)
   c=Catalog(Path(tmp)/'out');convert_krita(path,c);self.assertEqual(c.skipped,[]);self.assertEqual(len(c.brushes),1);self.assertNotIn('color',c.brushes[0]['descriptor']['tip']);self.assertGreater(len(c.assets),0)
 def test_bundle_preserves_explicit_prepared_stock_override_exactly(self):
  from brush_contract import Catalog
  from krita_import import convert_krita
  with tempfile.TemporaryDirectory()as tmp:
   fixture,expected,raw,resource=stock_records(self,Path(tmp))
   path=Path(tmp)/'own.bundle'
   with zipfile.ZipFile(path,'w')as archive:archive.writestr('stock-fixture.kpp',raw);archive.writestr('brushes/own.svg',SVG)
   c=Catalog(Path(tmp)/'out');convert_krita(path,c,{'operator.bundle/brushes/own.svg':resource});self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes,[expected['record']]);self.assertEqual(list(c.assets.values()),expected['assets'])
   for asset in expected['assets']:self.assertEqual(base64.b64encode((c.output/asset['file']).read_bytes()).decode(),expected['assetDataBase64'][asset['id']])
 def test_genuine_embedded_svg_resource_not_external_loader(self):
  import hashlib
  from PIL import Image,PngImagePlugin
  from brush_contract import Catalog
  from krita_import import preset
  import xml.etree.ElementTree as ET
  root=ET.Element('Preset',{'paintopid':'paintbrush','name':'Own embedded SVG'});ET.SubElement(root,'param',{'name':'brush_definition'}).text='<Brush type="svg_brush" filename="own.svg" scale="1" ratio="1"/>';ET.SubElement(ET.SubElement(root,'resources'),'resource',{'filename':'own.svg','md5sum':hashlib.md5(SVG).hexdigest()}).text=base64.b64encode(SVG).decode()
  info=PngImagePlugin.PngInfo();info.add_text('version','5.0');info.add_text('preset',ET.tostring(root,encoding='unicode'));stream=io.BytesIO();Image.new('RGBA',(2,2)).save(stream,format='PNG',pnginfo=info)
  with tempfile.TemporaryDirectory()as tmp:
   record=preset(stream.getvalue(),'own.kpp',Catalog(Path(tmp)),{});self.assertIn('mask',record['descriptor']['tip']);self.assertNotIn('color',record['descriptor']['tip'])
 def test_decoder_timeout_is_explicit_recoverable_import_error(self):
  import subprocess
  with mock.patch('captured_svg.subprocess.run',side_effect=subprocess.TimeoutExpired('node',20)):
   with self.assertRaisesRegex(ValueError,'timed out'):captured_svg(SVG,'captured-image-v1')
 def test_explicit_policy_required(self):
  with self.assertRaises(ValueError):sanitize_svg(SVG,'automatic')
 def test_spray_captured_svg_reuses_existing_rgba_cas(self):
  import xml.etree.ElementTree as ET
  from krita_spray_image import capture_spray_image
  definition,size,(filename,payload)=capture_spray_image('particle.svg',lambda name:SVG);self.assertEqual(size,(4,2));self.assertEqual(ET.fromstring(definition).get('brushApplication'),'1');self.assertTrue(filename.endswith('.png'));self.assertTrue(payload.startswith(b'\x89PNG'))
 def test_svg_brush_keeps_explicit_application_on_opaque_gray_source(self):
  from brush_contract import Catalog
  from krita_import import preset
  from test_krita import kpp
  with tempfile.TemporaryDirectory() as tmp:
   catalog = Catalog(Path(tmp))
   for attributes, field in [('', 'mask'), ('brushApplication="1"', 'color'),
                             ('brushApplication="2"', 'material'), ('brushApplication="3"', 'color')]:
    with self.subTest(attributes=attributes):
     raw = kpp(f'<Brush type="svg_brush" filename="own.svg" BrushVersion="2" {attributes}/>')
     tip = preset(raw, 'own.kpp', catalog, {'own.svg': SVG})['descriptor']['tip']
     self.assertIn(field, tip)
     if not attributes:
      self.assertNotIn('color', tip)
     if attributes.endswith('"3"'):
      self.assertEqual(tip['color']['gradient']['sampling'], 'filteredGray-v1')
 def test_stock_svg_root_version_and_editor_elements_are_accepted(self):
  # #879: the stock Krita_4_Default_Resources.bundle tip leaves-scattered.svg
  # declares version="1.1" on the root element and carries a sodipodi:namedview
  # editor element. Both are metadata: neither renders nor references anything.
  data = (b'<svg xmlns="http://www.w3.org/2000/svg" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"'
          b' xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"'
          b' version="1.1" width="4" height="2" viewBox="0 0 4 2">'
          b'<sodipodi:namedview id="base" pagecolor="#ffffff" inkscape:zoom="0.35"/>'
          b'<rect width="2" height="2" fill="#000000"/></svg>')
  captured, size = sanitize_svg(data, 'krita-mask-v1')
  self.assertEqual(size, (1000, 500))
  self.assertIn(b'version="1.1"', captured)
  self.assertNotIn(b'namedview', captured)
  self.assertNotIn(b'pagecolor', captured)
  image = captured_svg(data, 'krita-mask-v1')
  self.assertEqual(image.getpixel((100, 100)), (0, 0, 0, 255))
  self.assertEqual(image.getpixel((900, 100)), (255, 255, 255, 255))

 def test_svg_version_stays_root_only_and_stays_a_bare_number(self):
  # The version declaration is accepted on the root element only, and only as
  # a bare version number, so it cannot smuggle markup or a second attribute.
  nested = (b'<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="4" height="2">'
            b'<g version="1.1"><rect width="2" height="2"/></g></svg>')
  with self.assertRaisesRegex(ValueError, 'Unsupported SVG attribute'):
   sanitize_svg(nested, 'krita-mask-v1')
  for bad in (b'1.1;evil', b'url(#x)', b'1.1&amp;evil', b'1.1 2.2'):
   payload = (b'<svg xmlns="http://www.w3.org/2000/svg" version="' + bad +
              b'" width="4" height="2"><rect width="2" height="2"/></svg>')
   with self.assertRaisesRegex(ValueError, 'Unsupported SVG version'):
    sanitize_svg(payload, 'krita-mask-v1')

 def test_editor_elements_do_not_disable_the_remaining_fail_closed_checks(self):
  # Removing editor metadata must not weaken the attribute allowlist or the
  # external-reference ban for the rest of the same document.
  data = (b'<svg xmlns="http://www.w3.org/2000/svg" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"'
          b' version="1.1" width="4" height="2">'
          b'<sodipodi:namedview id="base"/>'
          b'<rect width="2" height="2" onload="alert(1)"/></svg>')
  with self.assertRaisesRegex(ValueError, 'Unsupported SVG attribute'):
   sanitize_svg(data, 'krita-mask-v1')
  external = (b'<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="4" height="2">'
              b'<sodipodi:namedview xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"/>'
              b'<rect width="2" height="2" fill="url(https://example.invalid/x.svg)"/></svg>')
  with self.assertRaisesRegex(ValueError, 'External SVG reference forbidden'):
   sanitize_svg(external, 'krita-mask-v1')

if __name__=='__main__':unittest.main()
