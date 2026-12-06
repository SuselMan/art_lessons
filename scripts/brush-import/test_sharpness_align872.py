"""Krita Sharpness alignoutline on static PNG and auto tips, with and without texture."""
import base64,copy,io,json,tempfile,unittest
from pathlib import Path
from PIL import Image
from brush_contract import Catalog
from convert import portable_bundle
from krita_import import convert_krita
from test_krita import kpp

AUTO='<Brush type="auto_brush" spacing="0.1" angle="0" randomness="0" density="1"><MaskGenerator id="default" type="circle" ratio="0.5" hfade="1" vfade="1" diameter="20" spikes="2" antialiasEdges="1"/></Brush>'
PNG='<Brush type="png_brush" filename="tip.png" spacing="0.1" scale="1"/>'
TEXTURE='<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">authored.png</param><param name="Texture/Strength/UseCurve">false</param>'

def png_bytes(image):
    data=io.BytesIO();image.save(data,format='PNG');return data.getvalue()

def resources():
    tip=Image.new('RGBA',(6,4));tip.putdata([(0,0,0,(x*40+y*30)%256)for y in range(4)for x in range(6)])
    pattern=Image.new('L',(3,2));pattern.putdata([0,64,128,192,255,32])
    return {'tip.png':png_bytes(tip),'authored.png':png_bytes(pattern)}

def sharpness(align='true',curve='false',action='2'):
    return ('<param name="PressureSharpness">true</param><param name="SharpnessUseCurve">'+curve+'</param><param name="SharpnessValue">0.47</param>'
        '<param name="Sharpness/alignoutline">'+align+'</param><param name="PaintOpAction">'+action+'</param>')

class SharpnessAlignment872Tests(unittest.TestCase):
    def convert(self,root,definition,params):
        root.mkdir(exist_ok=True);path=root/'own.kpp';path.write_bytes(kpp(definition,params));c=Catalog(root/'out');convert_krita(path,c,resources());self.assertEqual(c.skipped,[]);return c

    def test_static_png_and_auto_tips_align_with_and_without_texture(self):
        for name,definition,alignment in (('png',PNG,{'width':1,'height':4/6}),('auto',AUTO,{'width':1,'height':1})):
            for texture in ('',TEXTURE):
                for action in ('1','2'):
                    with self.subTest(tip=name,texture=bool(texture),action=action),tempfile.TemporaryDirectory() as tmp:
                        root=Path(tmp);c=self.convert(root,definition,sharpness(action=action)+texture);b=c.brushes[0];d=b['descriptor']
                        self.assertEqual(d['version'],211);self.assertEqual(d['tip']['alphaThreshold'],{'value':.47,'softness':0,'alignment':alignment})
                        self.assertEqual('texture'in d,bool(texture))
                        self.assertFalse(any(n['status']=='unsupported'for n in b['compatibility']))
                        # Alignment only adds the version and alignment ratio to the unaligned import.
                        plain=self.convert(root/'plain',definition,sharpness('false',action=action)+texture).brushes[0]['descriptor']
                        strip=lambda v:{**{k:x for k,x in v.items()if k not in('id','version')},'tip':{**v['tip'],'alphaThreshold':{'value':.47,'softness':0}}}
                        self.assertEqual(strip(d),strip(plain))
                        assets={aid:base64.b64encode((c.output/a['file']).read_bytes()).decode()for aid,a in c.assets.items()};env={'library':c.write(),'assets':assets}
                        file=root/'portable.json';file.write_text(json.dumps(env));portable_bundle(file,Catalog(root/'roundtrip'))
                        bad=copy.deepcopy(env);bad['library']['brushes'][0]['descriptor']['tip']['alphaThreshold']['alignment']={'width':1,'height':.5}
                        file.write_text(json.dumps(bad))
                        if name=='auto':
                            with self.assertRaises(ValueError):portable_bundle(file,Catalog(root/'bad'))

    def test_dynamic_sharpness_alignment_with_mirror_and_texture(self):
        mirror=('<param name="PressureMirror">true</param><param name="MirrorUseCurve">false</param>'
                '<param name="HorizontalMirrorEnabled">true</param>')
        params=sharpness(curve='true')+'<param name="SharpnessSensor">&lt;params id="pressure"/&gt;</param>'+mirror+TEXTURE
        with tempfile.TemporaryDirectory() as tmp:
            b=self.convert(Path(tmp),PNG,params).brushes[0]
            d=b['descriptor']
            self.assertEqual(d['version'],211)
            self.assertEqual(d['behavior']['modulations']['sharpness'][0]['control'],'pressure')
            self.assertTrue(d['behavior']['mirror']['horizontal'])
            self.assertIn('texture',d)
            self.assertFalse(any(n['feature']=='maskThresholdAlignment' and n['status']=='unsupported' for n in b['compatibility']))

    def test_independent_child_retains_alignment_in_portable_bundle(self):
        child_settings = ('<param name="MaskingBrush/Preset/brush_definition"><![CDATA[' + PNG
                          + ']]></param>' + sharpness(curve='true').replace('name="', 'name="MaskingBrush/Preset/')
                          + '<param name="MaskingBrush/Preset/SharpnessSensor"><![CDATA[<params id="pressure"/>]]></param>')
        params = ('<param name="PaintOpAction">2</param><param name="MaskingBrush/Enabled">true</param>'
                  + child_settings)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            catalog = self.convert(root, AUTO, params)
            desc = catalog.brushes[0]['descriptor']
            self.assertEqual(desc['version'], 190)
            self.assertNotIn('alphaThreshold', desc['tip'])
            child = desc['behavior']['dual']['brush']
            self.assertEqual(child['tip']['alphaThreshold']['alignment'], {'width': 1, 'height': 4/6})
            self.assertEqual(child['behavior']['modulations']['sharpness'][0]['control'], 'pressure')
            assets = {aid: base64.b64encode((catalog.output/a['file']).read_bytes()).decode()
                      for aid,a in catalog.assets.items()}
            portable = root/'portable.json'
            portable.write_text(json.dumps({'library': catalog.write(), 'assets': assets}))
            portable_bundle(portable, Catalog(root/'roundtrip'))

if __name__=='__main__':unittest.main()
