from pathlib import Path
import tempfile,unittest
from test_krita import kpp
from brush_contract import Catalog
from krita_import import DEFAULT_NATIVE_INPUT_POLICY,preset
class CloneTests(unittest.TestCase):
    def convert(self,extra='',mode='normal'):
        with tempfile.TemporaryDirectory()as d:return preset(kpp(engine='duplicate',mode=mode,resources=extra),'clone.kpp',Catalog(Path(d)),{})
    def test_mask_and_modes(self):
        a=self.convert()['descriptor'];self.assertEqual(a['clone'],{'version':1,'moveSourcePoint':True});self.assertEqual(a['model'],'stamp');self.assertNotIn('mixer',a);self.assertEqual(a['version'],54)
        b=self.convert('<param name="Duplicateop/MoveSourcePoint">false</param>')['descriptor'];self.assertFalse(b['clone']['moveSourcePoint'])
    def test_rejections(self):
        for key in ('PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing'):
            with self.assertRaises(ValueError):self.convert('<param name="'+key+'">true</param>')
        # 71fa50e09: native Clone merges non-OVER composites at indirect merge.
        self.assertEqual(self.convert(mode='multiply')['descriptor']['cloneSourceOrigin']['composite'],'multiply')
        with self.assertRaisesRegex(ValueError,'Unsupported Clone merge composite'):self.convert(mode='bogus_mode')
        with self.assertRaisesRegex(ValueError,'Unsupported Clone merge composite'):self.convert('<param name="MaskingBrush/Enabled">true</param>',mode='multiply')

    def test_pinned_native_perspective_flag_is_ignored_without_changing_three_clone_laws(self):
        for extra,version in [('',54),('<param name="Duplicateop/CloneFromProjection">true</param>',149),('<param name="Duplicateop/Healing">true</param>',152)]:
            pair=[self.convert(extra+'<param name="Duplicateop/CorrectPerspective">'+str(flag).lower()+'</param>')for flag in(False,True)]
            a,b=[x['descriptor']for x in pair];self.assertEqual(a['version'],version);self.assertEqual(b['version'],version)
            self.assertNotEqual(a['id'],b['id']) # Original native bytes/settings identity retained.
            self.assertEqual({k:v for k,v in a.items()if k!='id'},{k:v for k,v in b.items()if k!='id'})
            self.assertFalse(any(n['feature']=='nativeIgnored.cloneCorrectPerspective'for n in pair[0]['compatibility']))
            self.assertTrue(any(n['feature']=='nativeIgnored.cloneCorrectPerspective'and n['status']=='supported'for n in pair[1]['compatibility']))

    def test_used_size_sensor_still_rejects_malformed_xml(self):
        from xml.etree.ElementTree import ParseError
        with self.assertRaises(ParseError):
            self.convert('<param name="PressureSize">true</param><param name="SizeSensor">not xml</param>')

    def test_native_clone_ignores_flow_for_all_source_strategies(self):
        flow='<param name="FlowValue">0.2</param><param name="PressureFlow">true</param><param name="FlowUseCurve">true</param><param name="FlowSensor">not xml</param>'
        cases=['','<param name="Duplicateop/CloneFromProjection">true</param>','<param name="Duplicateop/Healing">true</param>','<param name="Duplicateop/ResetSourcePoint">true</param>']
        for extra in cases:
            with self.subTest(extra=extra):
                baseline=self.convert(extra);changed=self.convert(extra+flow);a,b=baseline['descriptor'],changed['descriptor']
                self.assertNotEqual(a['id'],b['id']);self.assertEqual({k:v for k,v in a.items() if k!='id'},{k:v for k,v in b.items() if k!='id'})
                self.assertEqual(b['flow'],1);self.assertEqual(b['flowByPressure'],[[0,1],[1,1]])
                self.assertTrue(any(n['feature']=='nativeIgnored.cloneFlow' and n['status']=='supported' for n in changed['compatibility']))

    def test_native_clone_ignores_scatter_for_healing_and_plain(self):
        scatter='<param name="PressureScatter">true</param><param name="ScatterValue">4</param><param name="ScatterSensor">not xml</param>'
        for extra in ('','<param name="Duplicateop/Healing">true</param>'):
            with self.subTest(extra=extra):
                a,b=self.convert(extra),self.convert(extra+scatter)
                self.assertEqual({k:v for k,v in a['descriptor'].items() if k!='id'},{k:v for k,v in b['descriptor'].items() if k!='id'})
                self.assertTrue(any(n['feature']=='nativeIgnored.cloneScatter' and n['status']=='supported' for n in b['compatibility']))

    def test_native_clone_scalar_texture_is_preserved(self):
        import io
        from PIL import Image
        from convert import portable_bundle
        import json,base64
        image=Image.new('L',(8,8));image.putdata([0,255]*32);data=io.BytesIO();image.save(data,format='PNG')
        for mode in ('0','1'):
            extra='<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">pattern.png</param><param name="Texture/Pattern/TexturingMode">'+mode+'</param>'
            with self.subTest(mode=mode),tempfile.TemporaryDirectory() as folder:
                catalog=Catalog(Path(folder)/'native');r=preset(kpp(engine='duplicate',resources=extra),'clone.kpp',catalog,{'pattern.png':data.getvalue()});d=r['descriptor']
                self.assertEqual(d['version'],218);self.assertEqual(d['texture']['application']['mode'],'multiply' if mode=='0' else 'subtract')
                catalog.brushes.append(r);lib=catalog.write();env={'library':lib,'assets':{a['id']:base64.b64encode((catalog.output/a['file']).read_bytes()).decode() for a in lib['assets']}};path=Path(folder)/'portable.json';path.write_text(json.dumps(env));out=Catalog(Path(folder)/'portable');portable_bundle(path,out);self.assertEqual(out.brushes,catalog.brushes)

    def test_native_clone_texture_strength_dynamics(self):
        import io
        from PIL import Image
        image=Image.new('L',(8,8),128);data=io.BytesIO();image.save(data,format='PNG')
        params='<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">pattern.png</param><param name="PressureTexture/Strength/">true</param><param name="Texture/Strength/Value">.5</param><param name="Texture/Strength/UseCurve">true</param><param name="Texture/Strength/curveMode">1</param><param name="Texture/Strength/Sensor"><![CDATA[<params id="sensorslist"><ChildSensor id="pressure"/><ChildSensor id="speed"/></params>]]></param>'
        with tempfile.TemporaryDirectory() as folder:
            d=preset(kpp(engine='duplicate',resources=params),'clone.kpp',Catalog(Path(folder)),{'pattern.png':data.getvalue()})['descriptor']
            self.assertEqual(d['version'],218);self.assertEqual(d['texture']['strength'],.5);self.assertEqual(d['behavior']['modulations']['grainDepth'][0]['combine']['constant'],.5)

    def test_native_projection_with_texture(self):
        import io
        from PIL import Image
        from convert import portable_bundle
        import json,base64
        image=Image.new('L',(8,8),128);data=io.BytesIO();image.save(data,format='PNG')
        params='<param name="Duplicateop/CloneFromProjection">true</param><param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">pattern.png</param><param name="Texture/Pattern/TexturingMode">1</param>'
        with tempfile.TemporaryDirectory() as folder:
            catalog=Catalog(Path(folder)/'native');r=preset(kpp(engine='duplicate',resources=params),'projection.kpp',catalog,{'pattern.png':data.getvalue()});d=r['descriptor']
            self.assertEqual(d['version'],219);self.assertEqual(d['clone']['source'],'projectionCanvas');self.assertEqual(d['texture']['application']['mode'],'subtract')
            catalog.brushes.append(r);lib=catalog.write();env={'library':lib,'assets':{a['id']:base64.b64encode((catalog.output/a['file']).read_bytes()).decode() for a in lib['assets']}};p=Path(folder)/'portable.json';p.write_text(json.dumps(env));out=Catalog(Path(folder)/'portable');portable_bundle(p,out);self.assertEqual(out.brushes,catalog.brushes)

    def test_native_reset_with_texture(self):
        import io
        from PIL import Image
        from convert import portable_bundle
        import json,base64
        image=Image.new('L',(8,8),128);data=io.BytesIO();image.save(data,format='PNG')
        params='<param name="Duplicateop/ResetSourcePoint">true</param><param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">pattern.png</param><param name="Texture/Pattern/TexturingMode">0</param>'
        with tempfile.TemporaryDirectory() as folder:
            catalog=Catalog(Path(folder)/'native');r=preset(kpp(engine='duplicate',resources=params),'reset.kpp',catalog,{'pattern.png':data.getvalue()});d=r['descriptor']
            self.assertEqual(d['version'],220);self.assertTrue(d['clone']['resetSourcePoint']);self.assertEqual(d['texture']['application']['mode'],'multiply')
            catalog.brushes.append(r);lib=catalog.write();env={'library':lib,'assets':{a['id']:base64.b64encode((catalog.output/a['file']).read_bytes()).decode() for a in lib['assets']}};p=Path(folder)/'portable.json';p.write_text(json.dumps(env));out=Catalog(Path(folder)/'portable');portable_bundle(p,out);self.assertEqual(out.brushes,catalog.brushes)

    def test_native_healing_with_texture(self):
        import io
        from PIL import Image
        from convert import portable_bundle
        import json,base64
        image=Image.new('L',(8,8),128);data=io.BytesIO();image.save(data,format='PNG')
        for projection in (False,True):
            params=('<param name="Duplicateop/Healing">true</param><param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">pattern.png</param><param name="Texture/Pattern/TexturingMode">1</param>'+('<param name="Duplicateop/CloneFromProjection">true</param>' if projection else ''))
            with self.subTest(projection=projection),tempfile.TemporaryDirectory() as folder:
                catalog=Catalog(Path(folder)/'native');r=preset(kpp(engine='duplicate',resources=params),'healing.kpp',catalog,{'pattern.png':data.getvalue()});d=r['descriptor']
                self.assertEqual(d['version'],221);self.assertEqual(d['clone']['healing'],'lab-ratio-v1');self.assertEqual(d['texture']['application']['mode'],'subtract')
                self.assertEqual(d['clone'].get('source'),'projectionCanvas' if projection else None)
                catalog.brushes.append(r);lib=catalog.write();env={'library':lib,'assets':{a['id']:base64.b64encode((catalog.output/a['file']).read_bytes()).decode() for a in lib['assets']}};p=Path(folder)/'portable.json';p.write_text(json.dumps(env));out=Catalog(Path(folder)/'portable');portable_bundle(p,out);self.assertEqual(out.brushes,catalog.brushes)

    def test_extended_scalar_texture_modes(self):
        import io
        from PIL import Image
        image=Image.new('L',(8,8),128);data=io.BytesIO();image.save(data,format='PNG')
        for raw,mode in [(4,'darken'),(5,'overlay'),(6,'colorDodge'),(7,'colorBurn'),(8,'linearDodge'),(9,'linearBurn'),(10,'hardMixPhotoshop'),(11,'hardMixSofterPhotoshop'),(12,'height'),(13,'linearHeight'),(14,'heightPhotoshop'),(15,'linearHeightPhotoshop')]:
            for healing in (False,True):
                params='<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">pattern.png</param><param name="Texture/Pattern/TexturingMode">'+str(raw)+'</param>'+('<param name="Duplicateop/Healing">true</param>' if healing else '')
                with self.subTest(mode=mode,healing=healing),tempfile.TemporaryDirectory() as folder:
                    d=preset(kpp(engine='duplicate',resources=params),'clone.kpp',Catalog(Path(folder)),{'pattern.png':data.getvalue()})['descriptor']
                    self.assertEqual(d['version'],221 if healing else 218);self.assertEqual(d['texture']['application']['mode'],mode)

    def test_texture_lightness_gradient_fall_back_to_native_subtract(self):
        import io,base64
        from PIL import Image
        image=Image.new('RGBA',(2,2));image.putdata([(0,0,0,0),(0,0,0,128),(255,255,255,255),(80,80,80,255)]);data=io.BytesIO();image.save(data,format='PNG')
        for raw,kind in [('1',None),('2',None),('3',None),(base64.b64encode(b'2').decode(),'bytearray'),(base64.b64encode(b'3').decode(),'bytearray')]:
            attr='' if kind is None else ' type="bytearray"'
            params='<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">pattern.png</param><param name="Texture/Pattern/TexturingMode"'+attr+'>'+raw+'</param>'
            with self.subTest(raw=raw,kind=kind),tempfile.TemporaryDirectory() as folder:
                catalog=Catalog(Path(folder));r=preset(kpp(engine='duplicate',resources=params),'clone.kpp',catalog,{'pattern.png':data.getvalue()});d=r['descriptor']
                self.assertEqual(d['version'],218);self.assertEqual(d['texture']['application']['mode'],'subtract');self.assertNotIn('material',d['texture'])
                plane=(catalog.output/catalog.assets[d['texture']['id']]['file']).read_bytes();self.assertEqual(plane[:4],bytes([255,127,255,80]))
                self.assertEqual(any(n['feature']=='nativeTextureModeFallback' and n['status']=='supported' for n in r['compatibility']),raw!='1')

    def test_texture_qt_boolean_and_integer_conversions(self):
        import base64,copy,io
        from PIL import Image
        image=Image.new('L',(2,2));image.putdata([0,80,160,255]);png=io.BytesIO();image.save(png,format='PNG')
        flags=('Texture/Pattern/Enabled','Texture/Pattern/Invert','Texture/Pattern/UseSoftTexturing','Texture/Pattern/isRandomOffsetX','Texture/Pattern/isRandomOffsetY','PressureTexture/Strength/','Texture/Strength/UseCurve')
        for flag in flags:
            expected=None
            for kind,value in [('string','true'),('string','no'),('string',' false '),('bytearray','yes'),('bytearray',' 0 ')]:
                encoded=base64.b64encode(value.encode()).decode() if kind=='bytearray' else value
                rows={'Texture/Pattern/Enabled':('string','true'),'PressureTexture/Strength/':('string','true'),'Texture/Strength/UseCurve':('string','true')};rows[flag]=(kind,encoded)
                options=''.join('<param name="'+key+'" type="'+typ+'">'+val+'</param>' for key,(typ,val) in rows.items())
                params='<param name="Texture/Pattern/PatternFileName">pattern.png</param><param name="Texture/Pattern/TexturingMode">3</param><param name="Texture/Strength/Value">.37</param>'+options
                with self.subTest(flag=flag,kind=kind,value=value),tempfile.TemporaryDirectory() as folder:
                    catalog=Catalog(Path(folder));r=preset(kpp(engine='duplicate',resources=params),'clone.kpp',catalog,{'pattern.png':png.getvalue()});d=copy.deepcopy(r['descriptor']);d.pop('id');self.assertEqual(d['version'],218);self.assertEqual(d['texture']['application']['mode'],'subtract');self.assertEqual(d['texture']['strength'],.37)
                    assets={k:(catalog.output/a['file']).read_bytes() for k,a in catalog.assets.items()}
                    if expected is None:expected=(d,assets)
                    else:self.assertEqual((d,assets),expected)
        for raw,expected in [('1.5',0),('4294967296',0),('+002',2)]:
            params='<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">pattern.png</param><param name="Texture/Pattern/OffsetX">'+raw+'</param>'
            with self.subTest(raw=raw),tempfile.TemporaryDirectory() as folder:
                d=preset(kpp(engine='duplicate',resources=params),'clone.kpp',Catalog(Path(folder)),{'pattern.png':png.getvalue()})['descriptor'];self.assertEqual(d['texture']['offset']['x'],expected)

    def test_auto_inversion_does_not_apply_to_normal_clone(self):
        import copy,io
        from PIL import Image
        image=Image.new('L',(2,2),128);png=io.BytesIO();image.save(png,format='PNG')
        base='<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">pattern.png</param>'
        with tempfile.TemporaryDirectory() as folder:
            a=preset(kpp(engine='duplicate',resources=base),'clone.kpp',Catalog(Path(folder)/'a'),{'pattern.png':png.getvalue()})['descriptor']
            r=preset(kpp(engine='duplicate',resources=base+'<param name="Texture/Pattern/AutoInvertOnErase">true</param>'),'clone.kpp',Catalog(Path(folder)/'b'),{'pattern.png':png.getvalue()});b=r['descriptor']
            self.assertEqual({k:v for k,v in a.items() if k!='id'},{k:v for k,v in b.items() if k!='id'});self.assertNotIn('eraseId',b['texture'])
            self.assertTrue(any(n['feature']=='nativeIgnored.cloneTextureAutoInvert' for n in r['compatibility']))

    def test_auto_inversion_selects_authored_clone_erase_pattern(self):
        import io
        from PIL import Image
        image=Image.new('L',(2,2));image.putdata([0,80,160,255])
        png=io.BytesIO();image.save(png,format='PNG')
        base=('<param name="Texture/Pattern/Enabled">true</param>'
              '<param name="Texture/Pattern/PatternFileName">pattern.png</param>'
              '<param name="Texture/Pattern/AutoInvertOnErase">true</param>'
              '<param name="EraserMode">true</param>')
        with tempfile.TemporaryDirectory() as folder:
            catalog=Catalog(Path(folder))
            d=preset(kpp(engine='duplicate',resources=base),'clone.kpp',catalog,{'pattern.png':png.getvalue()})['descriptor']
            self.assertEqual(d['version'],218)
            self.assertTrue(d['behavior']['erase'])
            self.assertNotEqual(d['texture']['id'],d['texture']['eraseId'])
            timed=base+'<param name="PaintOpSettings/isAirbrushing">true</param>'
            d=preset(kpp(engine='duplicate',resources=timed),'timed.kpp',catalog,{'pattern.png':png.getvalue()},_default_input_policy=DEFAULT_NATIVE_INPUT_POLICY)['descriptor']
            self.assertEqual(d['version'],195)
            self.assertEqual(d['behavior']['timing']['version'],2)
            self.assertTrue(d['behavior']['erase'])
            self.assertNotEqual(d['texture']['id'],d['texture']['eraseId'])

    def test_native_clone_ignores_foreign_mask_dynamics(self):
        cases=['','<param name="Duplicateop/CloneFromProjection">true</param>','<param name="Duplicateop/Healing">true</param>','<param name="Duplicateop/ResetSourcePoint">true</param>']
        groups=[('Ratio','<param name="RatioValue">.25</param>'),('Softness','<param name="SoftnessValue">.25</param>'),('Sharpness','<param name="SharpnessValue">.5</param><param name="Sharpness/alignoutline">true</param>'),('Spacing','<param name="SpacingValue">.25</param><param name="Spacing/Isotropic">true</param>')]
        for source in cases:
            for option,extra in groups:
                params='<param name="Pressure'+option+'">true</param><param name="'+option+'UseCurve">true</param><param name="'+option+'Sensor">not xml</param>'+extra
                with self.subTest(source=source,option=option):
                    a=self.convert(source);b=self.convert(source+params)
                    self.assertEqual({k:v for k,v in a['descriptor'].items() if k!='id'},{k:v for k,v in b['descriptor'].items() if k!='id'})
                    self.assertTrue(any(n['feature']=='nativeIgnored.clonePixelMaskOptions' and n['status']=='supported' for n in b['compatibility']))

    def test_native_duplicate_source_flags_use_qt_boolean_conversion(self):
        import base64
        for key in ('Healing','MoveSourcePoint','ResetSourcePoint','CloneFromProjection','CorrectPerspective'):
            for kind,value,active in [('string','true',True),('string','no',True),('string',' false ',True),('bytearray','yes',True),('bytearray',' 0 ',True),('string','false',False),('string','FALSE',False),('bytearray','0',False)]:
                encoded=base64.b64encode(value.encode()).decode() if kind=='bytearray' else value
                with self.subTest(key=key,kind=kind,value=value):
                    r=self.convert('<param name="Duplicateop/'+key+'" type="'+kind+'">'+encoded+'</param>');d=r['descriptor'];c=d['clone']
                    if key=='Healing':self.assertEqual(c.get('healing')=='lab-ratio-v1',active)
                    elif key=='MoveSourcePoint':self.assertEqual(c['moveSourcePoint'],active)
                    elif key=='ResetSourcePoint':self.assertEqual(c.get('resetSourcePoint') is True,active)
                    elif key=='CloneFromProjection':self.assertEqual(c.get('source')=='projectionCanvas',active)
                    else:self.assertEqual(any(n['feature']=='nativeIgnored.cloneCorrectPerspective' for n in r['compatibility']),active)
        self.assertTrue(self.convert()['descriptor']['clone']['moveSourcePoint'])

    def test_native_clone_sensor_qt_boolean_spelling(self):
        import base64,copy
        controls=[('PressureSize','<param name="SizeUseCurve">true</param><param name="SizeValue">.5</param>'),('SizeUseCurve','<param name="PressureSize">true</param><param name="SizeValue">.5</param>'),('OpacityUseCurve',''),('PressureRotation','<param name="RotationUseCurve">true</param>'),('RotationUseCurve','<param name="PressureRotation">true</param>'),('PressureMirror','<param name="HorizontalMirrorEnabled">true</param>'),('HorizontalMirrorEnabled','<param name="PressureMirror">true</param>'),('VerticalMirrorEnabled','<param name="PressureMirror">true</param>')]
        for flag,extra in controls:
            expected=None
            for kind,value in [('string','true'),('string','no'),('string',' false '),('bytearray','yes'),('bytearray',' 0 ')]:
                raw=base64.b64encode(value.encode()).decode() if kind=='bytearray' else value
                with self.subTest(flag=flag,kind=kind,value=value):
                    r=self.convert(extra+'<param name="'+flag+'" type="'+kind+'">'+raw+'</param>');d=copy.deepcopy(r['descriptor']);d.pop('id')
                    if expected is None:expected=d
                    else:self.assertEqual(d,expected)

    def test_native_clone_sensor_qt_integers(self):
        import base64,copy
        sensor='<![CDATA[<params id="sensorslist"><ChildSensor id="pressure"/><ChildSensor id="speed"/></params>]]>'
        for raw,kind,expected in [('1.5','string','0'),('4294967296','string','0'),('+001','string','1'),(base64.b64encode(b' 1 ').decode(),'bytearray','1')]:
            results=[]
            for typ,text in [(kind,raw),('string',expected)]:
                r=self.convert('<param name="PressureSize">true</param><param name="SizeSensor">'+sensor+'</param><param name="SizecurveMode" type="'+typ+'">'+text+'</param>');d=copy.deepcopy(r['descriptor']);d.pop('id');results.append(d)
            self.assertEqual(results[0],results[1])
