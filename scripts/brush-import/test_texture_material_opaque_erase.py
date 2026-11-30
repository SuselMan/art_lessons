"""Opaque pattern resources retain normal and erasing material planes."""
import io,tempfile,unittest,zipfile
from pathlib import Path
from PIL import Image
from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp

class OpaqueEraseTexture(unittest.TestCase):
    def test_opaque_and_alpha_patterns_import_with_invert(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for image_mode,color in [('L',64),('RGB',(64,64,64)),('RGBA',(64,64,64,128))]:
                image=Image.new(image_mode,(2,2),color);data=io.BytesIO();image.save(data,format='PNG')
                for mode in ('2','3'):
                    for bundle in (False,True):
                        with self.subTest(image_mode=image_mode,mode=mode,bundle=bundle):
                            opts='<param name="PaintOpAction">1</param><param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">pattern.png</param><param name="Texture/Pattern/TexturingMode">'+mode+'</param><param name="Texture/Pattern/AutoInvertOnErase">true</param>'
                            raw=kpp(engine='paintbrush',resources=opts);stem=image_mode+mode+str(bundle);path=root/(stem+('.bundle' if bundle else '.kpp'))
                            if bundle:
                                with zipfile.ZipFile(path,'w')as z:z.writestr('paintoppresets/own.kpp',raw)
                            else:path.write_bytes(raw)
                            c=Catalog(root/('out-'+stem));convert_krita(path,c,{'pattern.png':data.getvalue()})
                            self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertEqual(d['version'],191);t=d['texture'];material=t['material']
                            def pixels(key):return (c.output/c.assets[key]['file']).read_bytes()
                            self.assertNotEqual(pixels(t['id']),pixels(t['eraseId']))
                            self.assertEqual(pixels(material['alpha']),pixels(material['eraseAlpha']))
                            self.assertEqual(pixels(material['alpha']),bytes([128 if image_mode=='RGBA' else 255]*4))
