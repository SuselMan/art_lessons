import base64
import copy
import io
import json
import tempfile
from pathlib import Path
import unittest
from PIL import Image
from image_stamp_erase262 import image_stamp_erase_alpha, is_png_native_image, image_stamp_erase_scope


class ImageStampErase262Tests(unittest.TestCase):
    def test_rgb_color_never_changes_full_source_alpha(self):
        image=Image.new('RGB',(3,1));image.putdata([(0,0,0),(255,255,255),(255,0,37)])
        self.assertEqual(list(image_stamp_erase_alpha(image).get_flattened_data()),[255,255,255])

    def test_rgb_transparency_key_is_not_treated_as_opaque(self):
        image=Image.new('RGB',(2,1));image.putdata([(255,0,0),(0,0,255)]);image.info['transparency']=(255,0,0)
        self.assertEqual(list(image_stamp_erase_alpha(image).get_flattened_data()),[0,255])

    def test_rgba_keeps_alpha_even_for_different_rgb(self):
        image=Image.new('RGBA',(4,1));image.putdata([(0,0,0,128),(255,255,255,128),(255,0,0,0),(10,20,30,255)])
        self.assertEqual(list(image_stamp_erase_alpha(image).get_flattened_data()),[128,128,0,255])

    def test_png_native_classification(self):
        for pixel,expected in [((127,127,127,255),False),((127,127,127,0),True),((255,0,0,0),True),((1,2,3,255),True)]:
            image=Image.new('RGBA',(1,1),pixel)
            self.assertEqual(is_png_native_image(image),expected)

    def test_png_classifier_matches_local_qt5_probe(self):
        try:
            from PyQt5.QtCore import QByteArray,QBuffer,QIODevice
            from PyQt5.QtGui import QImageReader
        except ImportError:self.skipTest('Qt5 unavailable')
        for pixel in ((127,127,127,255),(127,127,127,0),(255,0,0,0),(1,2,3,255)):
            image=Image.new('RGBA',(1,1),pixel);buf=io.BytesIO();image.save(buf,format='PNG')
            source=QBuffer();source.setData(QByteArray(buf.getvalue()));source.open(QIODevice.ReadOnly)
            qimage=QImageReader(source,b'PNG').read();self.assertFalse(qimage.isNull())
            native_image=not qimage.allGray() or any(qimage.pixelColor(x,y).alpha()!=255 for y in range(qimage.height()) for x in range(qimage.width()))
            self.assertEqual(is_png_native_image(image),native_image)

    def test_candidate_scope_excludes_non_erase_and_extra_components(self):
        asset='asset:'+'a'*64
        d={'id':'imported-'+'f'*24,'version':262,'model':'stamp','category':'paint','paperInteraction':0,'spacing':.1,'flow':1,'flowPer':'stamp','opacity':1,'pressureSmoothingPx':0,'sizeByPressure':[[0,1],[1,1]],'flowByPressure':[[0,1],[1,1]],'opacityByPressure':[[0,1],[1,1]],'tip':{'kind':'bitmap','mask':asset,'hardness':1,'aspect':1,'angle':0,'rotation':'fixed','color':{'planes':[asset]*3}},
           'behavior':{'version':2,'erase':True,'rendering':{'mode':'buildUp','accumulation':'directOver','blendMode':'normal','wetEdges':0,'burntEdges':0,'burntEdgesMode':'multiply'}}}
        self.assertTrue(image_stamp_erase_scope(d))
        malformed=copy.deepcopy(d);malformed['sizeByPressure']=[[0,float('nan')],[1,1]];self.assertFalse(image_stamp_erase_scope(malformed))
        malformed=copy.deepcopy(d);malformed['tip']['maskBounds']={'x':.9,'y':0,'width':.2,'height':1};self.assertFalse(image_stamp_erase_scope(malformed))
        for target,key,value in [('behavior','erase',False),('behavior','timing',{}),('tip','animation',{}),('root','texture',{})]:
            bad=copy.deepcopy(d);container=bad if target=='root' else bad[target];container[key]=value
            self.assertFalse(image_stamp_erase_scope(bad))

    def test_public_import_preserves_rgba_and_alpha(self):
        from test_krita import kpp
        from krita_import import convert_krita
        from brush_contract import Catalog
        image=Image.new('RGBA',(2,1));image.putdata([(255,0,0,128),(0,0,255,255)])
        buf=io.BytesIO();image.save(buf,format='PNG')
        raw=kpp('<Brush type="png_brush" filename="tip.png" brushApplication="1"/>',resources='<param name="PaintOpAction">1</param><param name="EraserMode">true</param>')
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);path=root/'input.kpp';path.write_bytes(raw)
            c=Catalog(root/'candidate');convert_krita(path,c,{'tip.png':buf.getvalue()})
            self.assertFalse(c.skipped,c.skipped)
            descriptor=c.brushes[0]['descriptor'];self.assertEqual(descriptor['version'],262)
            self.assertTrue(image_stamp_erase_scope(descriptor))
            self.assertEqual(len(descriptor['tip']['color']['planes']),3)
            def values(asset):return set((c.output/c.assets[asset]['file']).read_bytes())
            self.assertTrue({128,255} <= values(descriptor['tip']['mask']))
            self.assertIn(255,values(descriptor['tip']['color']['planes'][0]))
            self.assertIn(255,values(descriptor['tip']['color']['planes'][2]))
            normal=Catalog(root/'public');convert_krita(path,normal,{'tip.png':buf.getvalue()})
            self.assertEqual(normal.skipped,[])
            self.assertEqual(normal.brushes[0]['descriptor']['version'],262)
            self.assertEqual(normal.brushes[0]['descriptor']['id'],descriptor['id'])
            from convert import portable_bundle
            envelope={'library':normal.write(),'assets':{key:base64.b64encode((normal.output/value['file']).read_bytes()).decode() for key,value in normal.assets.items()}}
            portable=root/'portable.json';portable.write_text(json.dumps(envelope));restored=Catalog(root/'restored');portable_bundle(portable,restored)
            self.assertEqual(restored.brushes,normal.brushes)
            forged=copy.deepcopy(envelope);forged['library']['brushes'][0]['descriptor']['behavior']['erase']=False
            portable.write_text(json.dumps(forged))
            with self.assertRaises(ValueError):portable_bundle(portable,Catalog(root/'bad'))

    def test_public_import_follows_native_erase_flags(self):
        from test_krita import kpp
        from krita_import import convert_krita
        from brush_contract import Catalog
        image=Image.new('RGB',(2,1));image.putdata([(255,0,0),(0,0,255)])
        buf=io.BytesIO();image.save(buf,format='PNG')
        cases=[('erase-mode','<param name="EraserMode">true</param>',True),
               ('composite','',True),
               ('typed-erase','<param name="EraserMode" type="bytearray">dHJ1ZQ==</param>',True),
               ('qt-noncanonical','<param name="EraserMode">yes</param>',True),
               ('legacy','<param name="Krita/erase">true</param>',True),
               ('wash','<param name="EraserMode">true</param>',True),
               ('clock','<param name="EraserMode">true</param><param name="PaintOpSettings/isAirbrushing">true</param>',True)]
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for name,extra,accepted in cases:
                with self.subTest(name=name):
                    raw=kpp('<Brush type="png_brush" filename="tip.png" brushApplication="1"/>',resources=f'<param name="PaintOpAction">{2 if name=="wash" else 1}</param>'+extra,mode='erase' if name=='composite' else 'normal')
                    path=root/(name+'.kpp');path.write_bytes(raw);c=Catalog(root/('out-'+name))
                    convert_krita(path,c,{'tip.png':buf.getvalue()})
                    if not accepted:
                        self.assertTrue(c.skipped)
                        continue
                    self.assertFalse(c.skipped,c.skipped)
                    descriptor=c.brushes[0]['descriptor']
                    self.assertEqual(descriptor['version'],195 if name=='clock' else 262)
                    self.assertTrue(image_stamp_erase_scope(descriptor))
                    if name=='clock':
                        self.assertEqual(descriptor['behavior']['timing']['version'],2)
                    self.assertEqual(descriptor['behavior']['rendering']['accumulation'],
                                     'alphaDarken' if name=='wash' else 'directOver')

    def test_gray_mask_and_non_erasing_color_keep_existing_paths(self):
        from test_krita import kpp
        from krita_import import convert_krita
        from brush_contract import Catalog
        cases=[('gray',Image.new('RGB',(1,1),(127,127,127)),'<param name="EraserMode">true</param>'),
               ('color',Image.new('RGB',(1,1),(255,0,0)),'')]
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for name,image,extra in cases:
                buf=io.BytesIO();image.save(buf,format='PNG')
                path=root/(name+'.kpp');path.write_bytes(kpp('<Brush type="png_brush" filename="tip.png" brushApplication="1"/>',resources='<param name="PaintOpAction">1</param>'+extra))
                c=Catalog(root/('out-'+name));convert_krita(path,c,{'tip.png':buf.getvalue()})
                self.assertFalse(c.skipped,c.skipped);self.assertNotEqual(c.brushes[0]['descriptor']['version'],262)

    def test_fixture_rejects_malformed_optional_behavior(self):
        fixture=Path(__file__).resolve().parents[2]/'packages/shared/src/brushImageStampErase262.fixture.json'
        base=json.loads(fixture.read_text());self.assertTrue(image_stamp_erase_scope(base))
        variants=[]
        for key,value in [('speedInput',None),('spacing',None),('spacing',{'mode':'diameter','coefficient':.1,'axisScale':{'x':0,'y':1}})]:
            d=copy.deepcopy(base);d['behavior'][key]=value;variants.append(d)
        d=copy.deepcopy(base);d['behavior']['rendering']['burntEdgesMode']='screen';variants.append(d)
        d=copy.deepcopy(base);d['paperInteraction']=False;variants.append(d)
        for d in variants:self.assertFalse(image_stamp_erase_scope(d))

    def test_other_formats_remain_closed(self):
        with self.assertRaises(ValueError):image_stamp_erase_alpha(Image.new('L',(1,1)))


if __name__=='__main__':unittest.main()
