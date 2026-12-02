"""Genuine public195 Curve Fade lowering and strict unsupported boundaries."""
import base64,copy,io,json,tempfile,unittest
from pathlib import Path
import xml.etree.ElementTree as ET
from PIL import Image
from timing195_corpus import corpus195
from native_mask190 import png_preset
from brush_contract import Catalog
from krita_import import convert_krita,preset
from convert import portable_bundle

class CurveFade195Tests(unittest.TestCase):
    def test_timed_curve_composition_with_width_sensor(self):
        raw = next(raw for name, engine, raw in corpus195() if name == 'host-default-curvebrush')
        for action, accumulation in [('1', 'directOver'), ('2', 'alphaDarken')]:
            for native_mode, blend, special in [('multiply', 'multiply', None), ('copy', 'normal', 'pixelCopy')]:
                with self.subTest(action=action, native_mode=native_mode), tempfile.TemporaryDirectory() as tmp:
                    root = Path(tmp)
                    node = ET.fromstring(Image.open(io.BytesIO(raw)).info['preset'])
                    values = {
                        'PaintOpAction': action, 'CompositeOp': native_mode,
                        'PressureLine width': 'true', 'Line widthUseCurve': 'true',
                        'Line widthSensor': '<params id="pressure"><curve>0,0.2;1,1;</curve></params>',
                    }
                    for old in node.findall('param'):
                        if old.get('name') in values:
                            node.remove(old)
                    for key, value in values.items():
                        ET.SubElement(node, 'param', name=key).text = value
                    source = root / 'curve.kpp'
                    source.write_bytes(png_preset(node))
                    catalog = Catalog(root / 'imported')
                    convert_krita(source, catalog)
                    self.assertEqual(catalog.skipped, [])
                    descriptor = catalog.brushes[0]['descriptor']
                    self.assertEqual(descriptor['version'], 195)
                    self.assertEqual(descriptor['behavior']['rendering']['blendMode'], blend)
                    self.assertEqual(descriptor['behavior']['rendering']['accumulation'], accumulation)
                    self.assertEqual(descriptor['curveTrace'].get('composite'), special)
                    self.assertEqual(descriptor['curveTrace']['dynamics']['width'][0]['control'], 'pressure')
                    bundle = root / 'curve.grafetto-brushes.json'
                    assets = {k: base64.b64encode((catalog.output / v['file']).read_bytes()).decode()
                              for k, v in catalog.assets.items()}
                    bundle.write_text(json.dumps({'library': catalog.write(), 'assets': assets}))
                    imported = Catalog(root / 'portable')
                    portable_bundle(bundle, imported)
                    self.assertEqual(imported.brushes, catalog.brushes)

    def test_timed_native_qvariant_checked_and_usecurve(self):
        raw=next(raw for name,engine,raw in corpus195() if name=='host-default-curvebrush')
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for option,key in (('Line width','width'),('Curves opacity','opacity')):
                baseline=None
                for label,typed,value in (('canonical',False,'true'),('string-yes',False,'yes'),('string-no',False,'no'),('bytes-yes',True,'yes'),('bytes-no',True,'no'),('upper',False,'YES'),('space',False,' false '),('bytes-space',True,' false ')):
                    with self.subTest(option=option,label=label):
                        node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset'])
                        for prop,val in (('Pressure'+option,value),(option+'UseCurve',value),(option+'Sensor','<params id="pressure"><curve>0,0;1,1;</curve></params>')):
                            for old in list(node.findall('param')):
                                if old.get('name')==prop:node.remove(old)
                            child=ET.SubElement(node,'param',name=prop)
                            if typed and prop!=option+'Sensor':child.set('type','bytearray');child.text=base64.b64encode(val.encode()).decode()
                            else:child.text=val
                        p=root/(key+'-'+label+'.kpp');p.write_bytes(png_preset(node));c=Catalog(root/(key+'-'+label));convert_krita(p,c)
                        self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertEqual(d['version'],195)
                        controls=d['curveTrace']['dynamics'][key];self.assertTrue(controls)
                        if baseline is None:baseline=controls
                        else:self.assertEqual(controls,baseline)
    def test_public_native_portable_and_legacy_warning_scope(self):
        raw=next(raw for name,engine,raw in corpus195()if name=='host-default-curvebrush')
        def source(sensor='fade',extra=None):
            node=ET.fromstring(Image.open(io.BytesIO(raw)).info['preset'])
            values={'PressureLine width':'true','Line widthUseCurve':'true','Line widthSensor':'<params id="'+sensor+'" length="8"><curve>0,0.15;1,1;</curve></params>'}
            values.update(extra or{})
            for key,value in values.items():ET.SubElement(node,'param',name=key).text=value
            return png_preset(node)
        with tempfile.TemporaryDirectory()as tmp:
            root=Path(tmp);path=root/'curve.kpp';path.write_bytes(source());c=Catalog(root/'native');convert_krita(path,c)
            self.assertEqual(c.skipped,[]);self.assertEqual(len(c.brushes),1)
            row=c.brushes[0];d=row['descriptor'];self.assertEqual(d['version'],195)
            self.assertEqual(d['curveTrace']['dynamics']['width'][0]['control'],'dabProgress')
            self.assertFalse(any(n['feature']=='activeDynamics'for n in row['compatibility']))
            envelope={'library':c.write(),'assets':{k:base64.b64encode((c.output/v['file']).read_bytes()).decode()for k,v in c.assets.items()}}
            portable=root/'curve.grafetto-brushes.json';portable.write_text(json.dumps(envelope));out=Catalog(root/'portable');portable_bundle(portable,out);self.assertEqual(out.brushes,c.brushes)
            for label,invalid in [('list',[]),('null',None),('unknown',{'bad':[]}),('width',{'width':{}}),('opacity',{'opacity':[{'control':'unknown'}]})]:
                malformed=copy.deepcopy(envelope);malformed['library']['brushes'][0]['descriptor']['curveTrace']['dynamics']=invalid
                badportable=root/(label+'.grafetto-brushes.json');badportable.write_text(json.dumps(malformed));rejected=Catalog(root/('portable-'+label))
                with self.subTest(label=label),self.assertRaises(ValueError):portable_bundle(badportable,rejected)
                self.assertEqual(rejected.brushes,[]);self.assertEqual(rejected.assets,{})
            legacy_node=ET.fromstring(Image.open(io.BytesIO(source())).info['preset'])
            next(n for n in legacy_node.findall('param')if n.get('name')=='PaintOpSettings/isAirbrushing').text='false'
            legacy=preset(png_preset(legacy_node),'old.kpp',Catalog(root/'old'),{},_default_input_policy=None)
            self.assertNotEqual(legacy['descriptor']['version'],195)
            self.assertTrue(any(n['feature']=='activeDynamics'and n['detail']=='PressureLine width'for n in legacy['compatibility']))
            for label,bad in [('sensor',source('unknown')),('other',source(extra={'PressureUnknown':'true'}))]:
                badpath=root/(label+'.kpp');badpath.write_bytes(bad);rejected=Catalog(root/label);convert_krita(badpath,rejected)
                self.assertEqual(rejected.brushes,[]);self.assertTrue(rejected.skipped)
