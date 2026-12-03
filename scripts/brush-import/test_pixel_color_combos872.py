import io,json,base64,copy,tempfile,unittest
from pathlib import Path
from PIL import Image
import convert
from krita_import import convert_krita
from test_krita import kpp

def opt(name,sensor='fuzzy'):
    return f'<param name="Pressure{name}">true</param><param name="{name}Sensor">&lt;params id="{sensor}"/&gt;</param><param name="{name}UseCurve">true</param><param name="{name}Value">1</param>'
def source(kind):return f'<param name="ColorSource/Type">{kind}</param>'
STAMP='<Brush type="png_brush" filename="tip.png" brushApplication="1"/>'
def tip():
    im=Image.new('RGBA',(4,4),(200,100,50,255));b=io.BytesIO();im.save(b,format='PNG');return b.getvalue()

class PixelColorCombos872Tests(unittest.TestCase):
    def convert(self,root,definition,resources):
        p=root/'Combo.kpp';p.write_bytes(kpp(definition,resources=resources))
        out=convert.Catalog(root/'native');convert_krita(p,out,{'tip.png':tip()})
        self.assertEqual(out.skipped,[])
        b=out.brushes[0];return out,b['descriptor'],{n['feature']:n['status'] for n in b.get('compatibility',[])}
    def portable(self,root,out,mutate=None):
        env={'library':out.write(),'assets':{aid:base64.b64encode((out.output/a['file']).read_bytes()).decode() for aid,a in out.assets.items()}}
        if mutate:mutate(env['library']['brushes'][0]['descriptor'])
        path=root/'own.grafetto-brushes.json';path.write_text(json.dumps(env));dest=convert.Catalog(root/'portable');convert.portable_bundle(path,dest);return dest

    def test_darken_precedes_hsv(self):
        # KisBrushOpResources: Darken transforms the selected colour, then HSV.
        for name,darken in (('sensor',opt('Darken')),('pressure',opt('Darken','pressure')),
                            ('constant','<param name="PressureDarken">true</param><param name="DarkenUseCurve">false</param><param name="DarkenValue">0.4</param>')):
            with self.subTest(name),tempfile.TemporaryDirectory() as tmp:
                root=Path(tmp);out,d,notes=self.convert(root,None,darken+opt('h'))
                b=d['behavior'];self.assertEqual(b['colorOrder'],'darkenBeforeHsv');self.assertIn('hue',b['colorAdjustment'])
                self.assertEqual(b['dynamics']['brightness']['combine']['policy'],'native-darken-v1');self.assertNotIn('activeDynamics',notes)
                if name=='constant':self.assertEqual((b['dynamics']['brightness']['combine']['constant'],b['dynamics']['brightness']['combine']['scaling']),(.4,[]))
                self.assertEqual(self.portable(root,out).brushes,out.brushes)
                with self.assertRaises(ValueError):self.portable(root,out,lambda x:x['behavior'].pop('colorAdjustment'))

    def test_image_stamp_ignores_darken_and_mix(self):
        # IMAGESTAMP dabs come from brush->paintDevice, not the colour source.
        with tempfile.TemporaryDirectory() as tmp:
            out,d,notes=self.convert(Path(tmp),STAMP,opt('Darken')+opt('Mix','pressure'))
            self.assertEqual(notes.get('imageStampColorOptions'),'supported');self.assertNotIn('activeDynamics',notes)
            self.assertNotIn('dynamics',d['behavior']);self.assertNotIn('colorMix',d['behavior'])

    def test_mix_feeds_hsv(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);out,d,notes=self.convert(root,None,opt('Mix','pressure')+opt('h'))
            self.assertEqual(d['version'],197);self.assertIn('colorMix',d['behavior']);self.assertIn('hue',d['behavior']['colorAdjustment'])
            self.assertNotIn('activeDynamics',notes);self.assertEqual(self.portable(root,out).brushes,out.brushes)

    def test_color_sources_and_transformations(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);out,d,notes=self.convert(root,None,source('uniform_random')+opt('h')+opt('Darken','pressure'))
            b=d['behavior'];self.assertEqual((d['version'],b['colorSource']['kind'],b['colorOrder']),(290,'uniformRandom','darkenBeforeHsv'))
            self.assertEqual(self.portable(root,out).brushes,out.brushes)
        with tempfile.TemporaryDirectory() as tmp:
            # Total random and pattern sources ignore applyColorTransformation.
            out,d,notes=self.convert(Path(tmp),None,source('total_random')+opt('h')+opt('Darken'))
            b=d['behavior'];self.assertEqual((d['version'],b['colorSource']['kind']),(290,'totalRandom'))
            self.assertFalse({'colorAdjustment','colorOrder','dynamics'}&set(b));self.assertEqual(notes.get('colorSourceColorOptions'),'supported')

    def test_pattern_keeps_plain_color_options_for_missing_canvas_pattern(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            out, descriptor, notes = self.convert(
                root, None, source('lockedpattern') + opt('Mix', 'pressure') + opt('Darken', 'pressure') + opt('h'),
            )
            behavior = descriptor['behavior']
            self.assertEqual(descriptor['version'], 290)
            self.assertEqual(behavior['colorSource']['kind'], 'lockedPattern')
            self.assertIn('colorMix', behavior)
            self.assertEqual(behavior['colorOrder'], 'darkenBeforeHsv')
            self.assertNotIn('activeDynamics', notes)
            self.assertEqual(self.portable(root, out).brushes, out.brushes)

if __name__=='__main__':unittest.main()
