"""Public KPP and bundle witnesses for QVariant sensor booleans."""
import base64
import io
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from zipfile import ZipFile
from PIL import Image, PngImagePlugin
from convert import Catalog
from krita_import import convert_krita, preset, _SOURCE_SCOPE
from test_krita_size_strength import authored
from test_sketch_spray194 import native194
from test_child_clock132 import params132, resources132


def typed(raw, name, value):
    image=Image.open(io.BytesIO(raw));image.load();root=ET.fromstring(image.info['preset'])
    node=next((p for p in root.findall('param') if p.get('name')==name),None)
    if node is None: node=ET.SubElement(root,'param',name=name)
    node.set('type','bytearray');node.text=base64.b64encode(value).decode('ascii')
    info=PngImagePlugin.PngInfo();info.add_text('version','5.0');info.add_text('preset',ET.tostring(root,encoding='unicode'))
    out=io.BytesIO();image.save(out,format='PNG',pnginfo=info);return out.getvalue()

class UseCurveYesPublic(unittest.TestCase):
    def load(self, raw, resources=None, bundle=False):
        with tempfile.TemporaryDirectory(dir='/dev/shm') as tmp:
            root=Path(tmp);path=root/('pair.bundle' if bundle else 'input.kpp')
            if bundle:
                with ZipFile(path,'w') as z:
                    z.writestr('bad.kpp',raw);z.writestr('good.kpp',authored({'PressureSize':'true','SizeUseCurve':'true'}))
            else:path.write_bytes(raw)
            catalog=Catalog(root/'out');convert_krita(path,catalog,resources or {})
            return catalog.brushes,catalog.skipped

    def test_qvariant_sensor_flags_match_canonical_rendering(self):
        for option in ('Size','Opacity','Flow'):
            field=option+'UseCurve'
            for value,truth in (('yes','true'),('no','true'),(' true ','true'),('FALSE','false')):
                props={'Pressure'+option:'true', field:truth}
                control,_=self.load(authored(props))
                for raw in (authored({**props,field:value}),typed(authored(props),field,value.encode())):
                    for bundle in (False,True):
                        brushes,skipped=self.load(raw,bundle=bundle)
                        self.assertEqual(skipped,[])
                        self.assertEqual(brushes[0]['descriptor'][option.lower()+'ByPressure'],
                                         control[0]['descriptor'][option.lower()+'ByPressure'])

    def test_private_adapter_and_malformed_typed_values(self):
        raw=authored({'PressureSize':'true','SizeUseCurve':'yes'})
        with tempfile.TemporaryDirectory(dir='/dev/shm') as tmp:
            result=preset(raw,'private.kpp',Catalog(Path(tmp)/'out'),{},_adapter_private=True)
            self.assertIsNotNone(result['descriptor'])
            self.assertIsNone(_SOURCE_SCOPE.get())
        # Qt accepts some malformed base64; the guard deliberately fails closed.
        raw=typed(raw,'PressureSize',b'true')
        image=Image.open(io.BytesIO(raw));image.load();root=ET.fromstring(image.info['preset'])
        next(p for p in root.findall('param') if p.get('name')=='PressureSize').text='dHJ1ZQ==!'
        info=PngImagePlugin.PngInfo();info.add_text('version','5.0');info.add_text('preset',ET.tostring(root,encoding='unicode'))
        output=io.BytesIO();image.save(output,format='PNG',pnginfo=info)
        for bundle in (False,True):
            brushes,skipped=self.load(output.getvalue(),bundle=bundle)
            self.assertIn('Unsupported malformed typed PressureSize',str(skipped))
            self.assertEqual(len(brushes),int(bundle))

    def test_canonical_typed_true_keeps_pressure_curve(self):
        for option in ('Size','Opacity','Flow'):
            raw=typed(authored({'Pressure'+option:'true',option+'UseCurve':'true'}),option+'UseCurve',b'true')
            for bundle in (False,True):
                brushes,skipped=self.load(raw,bundle=bundle)
                self.assertEqual(skipped,[])
                self.assertEqual(brushes[0]['descriptor'][option.lower()+'ByPressure'],[[0,0],[1,1]])

if __name__=='__main__':unittest.main()
