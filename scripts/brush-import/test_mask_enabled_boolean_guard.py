import base64
import io
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from zipfile import ZipFile
from PIL import Image, PngImagePlugin

from convert import Catalog
from krita_import import convert_krita, preset
from test_krita_size_strength import authored
from test_sketch_spray194 import native194

CHILD = '<Brush type="auto_brush" spacing=".1"><MaskGenerator type="circle" ratio="1" diameter="15"/></Brush>'


def pixel(action='2', mask=None):
    params = {'MaskingBrush/Preset/brush_definition': CHILD}
    if action is not None:
        params['PaintOpAction'] = action
    if mask is not None:
        params['MaskingBrush/Enabled'] = mask
    return authored(params)


def typed_action(payload):
    image = Image.open(io.BytesIO(pixel(action='1', mask='yes')))
    image.load()
    root = ET.fromstring(image.info['preset'])
    action = next(p for p in root.findall('param') if p.get('name') == 'PaintOpAction')
    action.set('type', 'bytearray')
    action.text = payload
    meta = PngImagePlugin.PngInfo()
    meta.add_text('version', '5.0')
    meta.add_text('preset', ET.tostring(root, encoding='unicode'))
    output = io.BytesIO()
    image.save(output, format='PNG', pnginfo=meta)
    return output.getvalue()


def typed_mask(payload):
    image = Image.open(io.BytesIO(pixel(action='2', mask='true')))
    image.load()
    root = ET.fromstring(image.info['preset'])
    mask = next(p for p in root.findall('param') if p.get('name') == 'MaskingBrush/Enabled')
    mask.set('type', 'bytearray')
    mask.text = payload
    meta = PngImagePlugin.PngInfo()
    meta.add_text('version', '5.0')
    meta.add_text('preset', ET.tostring(root, encoding='unicode'))
    output = io.BytesIO()
    image.save(output, format='PNG', pnginfo=meta)
    return output.getvalue()


class MaskEnabledBooleanGuard(unittest.TestCase):
    def test_pixel_wash_canonical_and_noncanonical(self):
        for value, dual in [('true', True), ('1', True), ('false', False), ('0', False), ('', False), (None, False)]:
            with self.subTest(value=value), tempfile.TemporaryDirectory() as tmp:
                path = Path(tmp) / 'test.kpp'
                path.write_bytes(pixel(mask=value))
                out = Catalog(Path(tmp) / 'out')
                convert_krita(path, out)
                self.assertEqual(out.skipped, [])
                self.assertEqual(len(out.brushes), 1)
                self.assertEqual('dual' in out.brushes[0]['descriptor'].get('behavior', {}), dual)
        for value in ('yes','no','garbage',' true '):
            with self.subTest(value=value), tempfile.TemporaryDirectory() as tmp:
                result=preset(pixel(mask=value),'source.kpp',Catalog(Path(tmp)),{})
                self.assertIn('dual',result['descriptor']['behavior'])

    def test_present_non_one_action_uses_wash_for_mask(self):
        for action in ('0','3','02','-1','garbage',''):
            with self.subTest(action=action),tempfile.TemporaryDirectory() as tmp:
                result=preset(pixel(action=action,mask='yes'),'source.kpp',Catalog(Path(tmp)),{})
                self.assertIn('dual',result['descriptor']['behavior'])

    def test_sketch_spray_wash_existing_guard(self):
        child = '<Brush type="auto_brush"><MaskGenerator type="circle" diameter="16" ratio="1"/></Brush>'
        for engine in ('sketchbrush', 'spraybrush'):
            for value in ('true', 'yes'):
                with self.subTest(engine=engine, value=value), tempfile.TemporaryDirectory() as tmp:
                    path = Path(tmp) / 'test.kpp'
                    path.write_bytes(native194(engine=engine, params={'PaintOpAction': '2', 'MaskingBrush/Enabled': value, 'MaskingBrush/Preset/brush_definition': child}))
                    out = Catalog(Path(tmp) / 'out')
                    convert_krita(path, out)
                    self.assertEqual(out.skipped, [])
                    self.assertEqual(len(out.brushes), 1)
                    self.assertIn('dual', out.brushes[0]['descriptor']['behavior'])

    def test_private_material_setting_preserves_qt_equivalence(self):
        with tempfile.TemporaryDirectory() as tmp:
            def read(value):
                try:
                    row=preset(pixel(mask=value),'private.kpp',Catalog(Path(tmp)/value),{},_allow_texture_material=False)
                    return {k:v for k,v in row['descriptor'].items() if k!='id'}
                except ValueError as error:
                    return str(error)
            self.assertEqual(read('yes'),read('true'))

    def test_typed_mask_disabled_and_enabled(self):
        for source in (b'', b'0', b'false', b'FALSE'):
            with self.subTest(source=source), tempfile.TemporaryDirectory() as tmp:
                path = Path(tmp) / 'test.kpp'
                path.write_bytes(typed_mask(base64.b64encode(source).decode()))
                out = Catalog(Path(tmp) / 'out')
                convert_krita(path, out)
                self.assertEqual(out.skipped, [])
                self.assertEqual(len(out.brushes), 1)
                self.assertNotIn('dual', out.brushes[0]['descriptor'].get('behavior', {}))
        for payload in ('dHJ1ZQ==','MQ==','eWVz','/w=='):
            with self.subTest(payload=payload),tempfile.TemporaryDirectory() as tmp:
                result=preset(typed_mask(payload),'source.kpp',Catalog(Path(tmp)),{})
                self.assertIn('dual',result['descriptor']['behavior'])
        with tempfile.TemporaryDirectory() as tmp,self.assertRaisesRegex(ValueError,'malformed typed'):
            preset(typed_mask('@@@'),'source.kpp',Catalog(Path(tmp)),{})

    def test_bytearray_action_type_selects_wash(self):
        for value in (b'0',b'2',b'3',b'bad',b'\xff'):
            with self.subTest(value=value),tempfile.TemporaryDirectory() as tmp:
                result=preset(typed_action(base64.b64encode(value).decode()),'source.kpp',Catalog(Path(tmp)),{})
                self.assertIn('dual',result['descriptor']['behavior'])
