"""Self-authored KPP/Bundle fixtures. No redistributed Krita brush artwork."""
import base64
import io
from pathlib import Path
import struct
import tempfile
import unittest
import zipfile
from PIL import Image, PngImagePlugin
import convert
from krita_import import convert_krita, gbr, gih, xml, gaussian_circle, tip_asset


def kpp(definition=None, resources='', engine='paintbrush', mode='normal', *, implicit_action=False, default_size_sensor=True, implicit_curve_history=False, implicit_curve_width=False, implicit_hatching_separation=False):
    definition=definition or '<Brush type="auto_brush" spacing="0.2" angle="0"><MaskGenerator type="circle" ratio="0.5" hfade="1" vfade="1"/></Brush>'
    if not implicit_action and engine in ('sketchbrush', 'curvebrush', 'particlebrush', 'gridbrush', 'spraybrush') and 'name="PaintOpAction"' not in resources:
        resources='<param name="PaintOpAction">1</param>'+resources
    if engine == 'curvebrush' and not implicit_curve_history and 'name="Curve/strokeHistorySize"' not in resources:
        resources='<param name="Curve/strokeHistorySize">12</param>'+resources
    if engine == 'curvebrush' and not implicit_curve_width and 'name="Curve/lineWidth"' not in resources:
        resources='<param name="Curve/lineWidth">1</param>'+resources
    if engine == 'hatchingbrush' and not implicit_hatching_separation and 'name="Hatching/separation"' not in resources:
        resources='<param name="Hatching/separation">6</param>'+resources
    if engine == 'spraybrush':
        # Synthetic fixtures must explicitly author positive native geometry;
        # Krita's absent configuration fields resolve to zero, not defaults.
        for key,value in (('Spray/diameter','100'),('Spray/scale','1'),('Spray/aspect','1')):
            if f'name="{key}"' not in resources:
                resources=f'<param name="{key}">{value}</param>'+resources
    size_use = '' if engine == 'duplicate' and 'name="SizeUseCurve"' in resources else '<param name="SizeUseCurve">true</param>'
    size_sensor = '<param name="SizeSensor"><![CDATA[<params id="pressure"><curve>0,0;0.5,0.2;1,1;</curve></params>]]></param>' if default_size_sensor and not (engine == 'duplicate' and 'name="SizeSensor"' in resources) else ''
    preset=f'<Preset name="QA Krita" paintopid="{engine}"><param name="brush_definition"><![CDATA[{definition}]]></param><param name="CompositeOp">{mode}</param>{size_use}{size_sensor}{resources}</Preset>'
    meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',preset,zip=True)
    out=io.BytesIO();Image.new('RGB',(2,2),'red').save(out,format='PNG',pnginfo=meta)
    return out.getvalue()


class KritaTests(unittest.TestCase):
    def test_kpp_version_and_legacy_embedded_resources(self):
        source=Image.open(io.BytesIO(kpp()))
        original=source.info['preset']
        for version,embedded,accepted in [('2.2',False,True),('5.0',False,True),('2.2',True,True),('5.0',True,False),('5.1',False,False),('',False,False),(None,False,False)]:
            with self.subTest(version=version,embedded=embedded),tempfile.TemporaryDirectory() as tmp:
                text=original.replace('</Preset>','<resources><resource filename="x.gbr" md5sum="invalid">AA==</resource></resources></Preset>') if embedded else original
                meta=PngImagePlugin.PngInfo();meta.add_text('preset',text)
                if version is not None:meta.add_text('version',version)
                path=Path(tmp)/'Version.kpp';Image.new('RGB',(2,2)).save(path,format='PNG',pnginfo=meta)
                catalog=convert.Catalog(Path(tmp)/'out');convert_krita(path,catalog)
                self.assertEqual(bool(catalog.brushes),accepted)
                self.assertEqual(bool(catalog.skipped),not accepted)
                if version not in ('2.2','5.0'):
                    self.assertIn('KPP version',catalog.skipped[0]['reasons'][0])

    def test_only_first_direct_resource_group_is_loaded(self):
        invalid = '<resources><resource filename="bad.gbr" md5sum="invalid"/></resources>'
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'groups.kpp'
            path.write_bytes(kpp(resources='<wrapper>'+invalid+'</wrapper><resources/>'+invalid))
            catalog = convert.Catalog(Path(tmp)/'out')
            convert_krita(path,catalog)
            self.assertEqual(len(catalog.brushes),1,catalog.skipped)

    def test_legacy_nested_curve_cdata_and_untyped_binary_md5(self):
        root = xml('<Preset><param><![CDATA[<curve><![CDATA[0,0;1,1;]]></curve>]]></param>'
                   '<param name="Texture/Pattern/PatternMD5"><![CDATA[x\x0ey]]></param></Preset>')
        self.assertEqual([p.text for p in root], ['<curve>0,0;1,1;</curve>'])

    def test_legacy_resource_policy_survives_adapters_and_is_reset(self):
        mask='<param name="PaintOpAction">2</param><param name="MaskingBrush/Enabled">true</param><param name="MaskingBrush/Preset/brush_definition"><![CDATA[<Brush type="auto_brush"><MaskGenerator type="circle" ratio="1" hfade="1" vfade="1"/></Brush>]]></param>'
        cases=[('paintbrush',''),('paintbrush','<param name="PaintOpSettings/isAirbrushing">true</param>'),('paintbrush',mask),('duplicate',''),('spraybrush','<param name="Spray/diameter">100</param><param name="Spray/particleCount">12</param><param name="SprayShape/enabled">true</param><param name="SprayShape/width">6</param><param name="SprayShape/height">4</param>')]
        invalid='<resources><resource filename="x.gbr" md5sum="invalid">AA==</resource></resources>'
        for engine,extra in cases:
            with self.subTest(engine=engine,extra=extra),tempfile.TemporaryDirectory() as tmp:
                source=Image.open(io.BytesIO(kpp(engine=engine,resources=extra)));source.load()
                xml_text=source.info['preset'].replace('</Preset>',invalid+'</Preset>')
                results=[]
                for version in ('2.2','5.0'):
                    meta=PngImagePlugin.PngInfo();meta.add_text('version',version);meta.add_text('preset',xml_text)
                    path=Path(tmp)/(version+'.kpp');Image.new('RGB',(2,2)).save(path,format='PNG',pnginfo=meta)
                    catalog=convert.Catalog(Path(tmp)/('out'+version));convert_krita(path,catalog);results.append(catalog)
                self.assertEqual(len(results[0].brushes),1,results[0].skipped)
                self.assertEqual(results[1].brushes,[])
                self.assertIn('checksum',results[1].skipped[0]['reasons'][0])

    def test_entity_rejection_is_case_insensitive_with_bounded_scan(self):
        from krita_import import xml
        self.assertEqual(xml('<Preset><param name="safe">ok</param></Preset>').tag,'Preset')
        for directive in ('<!ENTITY','<!entity','<!EnTiTy'):
            with self.subTest(directive=directive),self.assertRaises(ValueError):xml('<!DOCTYPE x ['+directive+' x "y">]><Preset/>')

    def test_binary_pattern_md5_does_not_break_import_or_relax_other_xml(self):
        cases = [('<![CDATA[abc\x0edef]]>', 'string'), ('YZWYAA==', 'bytearray')]
        with tempfile.TemporaryDirectory() as tmp:
            for index, (value, kind) in enumerate(cases):
                field = (f'<param type="{kind}" name="Texture/Pattern/PatternMD5">{value}</param>' if index else f'<param name="Texture/Pattern/PatternMD5" type="{kind}">{value}</param>')
                path = Path(tmp) / f'{index}.kpp'
                path.write_bytes(kpp(resources=field))
                catalog = convert.Catalog(Path(tmp) / f'out{index}')
                convert_krita(path, catalog)
                self.assertEqual(catalog.skipped, [])
                self.assertEqual(len(catalog.brushes), 1)
            with self.assertRaises(Exception):
                xml('<Preset><param name="other">\x0e</param></Preset>')

    def test_tip_bounds_keep_native_square_and_odd_portrait_extent(self):
        with tempfile.TemporaryDirectory() as tmp:
            c=convert.Catalog(Path(tmp)/'out')
            _,bounds=tip_asset(Image.new('L',(300,300),255),c,[])
            self.assertEqual(bounds,{'x':106/512,'y':106/512,'width':300/512,'height':300/512})
            _,bounds=tip_asset(Image.new('L',(169,170),255),c,[])
            self.assertEqual(bounds,{'x':42.5/256,'y':43/256,'width':170/256,'height':170/256})
            aid,bounds=tip_asset(Image.new('L',(1,32),255),c,[])
            self.assertEqual(c.assets[aid]['size'],64)
            self.assertEqual(bounds,{'x':15.5/64,'y':16/64,'width':.5,'height':.5})

    def test_sensor_curve_extends_boundary_without_changing_native_knots(self):
        from krita_import import sensor_controls
        params={'SizeSensor':'<params id="pressure"><curve>.2,.3;.8,.9;</curve></params>'}
        curve=sensor_controls(params,'Size',[])[0]['curve']
        self.assertEqual(curve['samples'][0],.3)
        self.assertEqual(curve['samples'][-1],.9)

    def test_gih_descriptor_preserves_frames_and_exact_eof_diagnostic(self):
        def frame(value):
            return struct.pack('>7I',29,2,3,3,1,0x47494d50,25)+b'\0'+bytes([value])*9
        for mode in ['random','incremental']:
            for actual in [1,2]:
                pipe=('Authored\n2 dim:1 ncells:2 rank0:2 sel0:'+mode+'\n').encode()+frame(64)+(frame(192) if actual==2 else b'')
                with tempfile.TemporaryDirectory() as tmp:
                    p=Path(tmp)/'QA.kpp';p.write_bytes(kpp('<Brush type="gbr_brush" filename="tip.gih" scale="2"/>'))
                    c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c,{'brushes/tip.gih':pipe})
                    self.assertEqual(c.skipped,[])
                    brush=c.brushes[0];tip=brush['descriptor']['tip']
                    # a2904f349: legacy predefined tips get both native doublings (3 * scale 2 * 4).
                    self.assertEqual(brush['sourceDefaults']['sizePx'],24)
                    self.assertEqual(tip['maskBounds']['width'],.75)
                    if actual==2:
                        self.assertEqual(tip['animation']['mode'],mode)
                        self.assertEqual(len(tip['animation']['frames']),2)
                        self.assertEqual(tip['animation']['frames'][0],tip['mask'])
                        self.assertNotEqual(*tip['animation']['frames'])
                    else:
                        self.assertNotIn('animation',tip)
                        self.assertTrue(any(n['feature']=='gihFrameCount' for n in brush['compatibility']))

    def test_source_defaults_do_not_apply_opacity_flow_twice(self):
        definition='<Brush type="auto_brush"><MaskGenerator type="circle" diameter="40" hfade="1" vfade="1"/></Brush>'
        params='<param name="OpacityValue">.6</param><param name="FlowValue">.4</param>'
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'QA.kpp';p.write_bytes(kpp(definition,params));c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c)
            brush=c.brushes[0]
            self.assertEqual(brush['sourceDefaults'],{'sizePx':40,'opacity':.6,'flow':.4})
            self.assertEqual(brush['descriptor']['opacity'],.6)
            self.assertEqual(brush['descriptor']['flow'],.4)

    def test_gih_keeps_all_frames_and_selection(self):
        def frame(w,h,value):
            return struct.pack('>7I',29,2,w,h,1,0x47494d50,25)+b'\0'+bytes([value])*(w*h)
        data=b'Authored pipe\n2 ncells:2 dim:1 rank0:2 sel0:random\n'+frame(2,2,64)+frame(3,1,192)
        result=gih(data)
        self.assertEqual(result['mode'],'random')
        self.assertEqual([f.size for f in result['frames']],[(2,2),(3,1)])
        self.assertEqual([f.getpixel((0,0)) for f in result['frames']],[64,192])
        for invalid in [data[:-1],data.replace(b'rank0:2',b'rank0:0'),data.replace(b'rank0:2',b'rank0:2147483648')]:
            with self.assertRaises(ValueError):gih(invalid)
        self.assertEqual(gih(data.replace(b"rank0:2",b"rank0:1025"))["mode"],"random")
        # bffc45cae: an axis without a selector defaults to Constant like Krita.
        self.assertEqual(gih(data.replace(b'dim:1',b'dim:2'))['dimensions'],[{'mode':'random','rank':2},{'mode':'constant','rank':1}])
        self.assertEqual(gih(data+b'trailing bytes')['decodedCount'],2)
        # KisPipeBrushParasite's parser maps an unrecognized sel0 to Constant,
        # so Krita paints the first frame of such a pipe instead of failing.
        future=gih(data.replace(b'sel0:random',b'sel0:future-selector'))
        self.assertEqual(future['mode'],'constant')
        self.assertEqual(future['unknownSelection'],'future-selector')
        for mode in [b'pressure',b'constant']:
            accepted=gih(data.replace(b'sel0:random',b'sel0:'+mode))
            self.assertEqual(accepted['mode'],mode.decode())
            self.assertEqual([f.size for f in accepted['frames']],[(2,2),(3,1)])
        incomplete=data[:-len(frame(3,1,192))]
        result=gih(incomplete)
        self.assertEqual(len(result['frames']),1)
        self.assertEqual(result['declaredCount'],2)

    def test_adaptive_spacing_retains_vendor_coefficient(self):
        definition='<Brush type="auto_brush" spacing=".1" useAutoSpacing="1" autoSpacingCoeff=".8"><MaskGenerator type="circle" ratio="1" hfade="1" vfade="1"/></Brush>'
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'QA.kpp';p.write_bytes(kpp(definition));c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c)
            self.assertEqual(c.brushes[0]['descriptor']['behavior']['spacing'],{'mode':'kritaAuto','coefficient':.8})
            self.assertEqual(c.brushes[0]['descriptor']['spacing'],.1)

    def test_soft_generator_factory_defaults_match_explicit_native_curve(self):
        for shape in ('circle', 'rct'):
            with self.subTest(shape=shape), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                descriptors = []
                fields = ('', 'softness_curve="" antialiasEdges="true"',
                          'softness_curve="0,1;1,0" antialiasEdges="0"',
                          'antialiasEdges="4294967297"')
                for index, field in enumerate(fields):
                    preset = root / f'soft-{index}.kpp'
                    preset.write_bytes(kpp(
                        f'<Brush type="auto_brush"><MaskGenerator id="soft" type="{shape}" '
                        f'diameter="12" {field}/></Brush>'
                    ))
                    catalog = convert.Catalog(root / f'out-{index}')
                    convert_krita(preset, catalog)
                    self.assertEqual(catalog.skipped, [])
                    descriptors.append(catalog.brushes[0]['descriptor']['tip']['profile'])
                self.assertEqual(descriptors, [descriptors[0]] * len(fields))

    def test_gaussian_profile_is_symmetric_monotonic_and_not_linear_hardness(self):
        image=gaussian_circle(.15,.15,10)
        self.assertEqual(image.getpixel((0,0)),0)
        row=[image.getpixel((x,128)) for x in range(128,256)]
        self.assertEqual(row,sorted(row,reverse=True))
        self.assertEqual(row[64],99)
        self.assertEqual(image.tobytes(),image.transpose(Image.Transpose.FLIP_LEFT_RIGHT).tobytes())
        self.assertEqual(image.tobytes(),image.transpose(Image.Transpose.FLIP_TOP_BOTTOM).tobytes())

    def test_gaussian_preset_routes_native_profile_and_keeps_fidelity_warning(self):
        definition='<Brush type="auto_brush"><MaskGenerator id="gauss" type="circle" ratio="1" hfade=".15" vfade=".15" diameter="10" spikes="2"/></Brush>'
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'QA.kpp';p.write_bytes(kpp(definition));c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c)
            self.assertEqual(c.skipped,[])
            brush=c.brushes[0]
            self.assertEqual(brush['descriptor']['tip']['kind'],'round')
            self.assertEqual(brush['descriptor']['tip']['profile'],{'kind':'gaussian','fade':.85,'antialias':False})
            self.assertTrue(any(n['feature']=='gaussianProcedural' and n['status']=='approximate' for n in brush['compatibility']))

    def test_legacy_bytearray_embedded_pattern_and_native_period(self):
        out=io.BytesIO();Image.new('L',(8,8),128).save(out,format='PNG')
        encoded=base64.b64encode(out.getvalue())
        for attribute, value in [('',encoded), (' type="bytearray"',base64.b64encode(encoded))]:
            params='<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">/missing/paper.png</param><param name="Texture/Pattern/Scale">1.5</param>'
            params+='<param name="Texture/Pattern/Pattern"'+attribute+'>'+value.decode()+'</param>'
            with tempfile.TemporaryDirectory() as tmp:
                p=Path(tmp)/'QA.kpp';p.write_bytes(kpp(resources=params));c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c)
                self.assertEqual(c.skipped,[])
                self.assertEqual(c.brushes[0]['descriptor']['texture']['periodPx'],12)
                self.assertEqual(len(c.assets),1)

    def test_kpp_metadata_not_thumbnail_and_pressure(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'QA.kpp';p.write_bytes(kpp(resources='<param name="PressureSize">true</param>'));c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c)
            d=c.brushes[0]['descriptor']
            self.assertEqual(d['tip']['kind'],'procedural');self.assertNotIn('mask',d['tip'])
            self.assertEqual(d['tip']['aspect'],2);self.assertEqual(d['spacing'],0.2)
            self.assertEqual(d['sizeByPressure']['kind'],'uniform')
            self.assertEqual(len(d['sizeByPressure']['samples']),256)
            self.assertAlmostEqual(d['sizeByPressure']['samples'][128],.2019676956826568,places=8)
            self.assertEqual(c.assets,{})
    def test_svg_soft_light_uses_svg_compositing(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'QA.kpp';p.write_bytes(kpp(mode='soft_light_svg'));c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c)
            self.assertEqual(c.skipped,[])
            brush=c.brushes[0];self.assertEqual(brush['descriptor']['behavior']['rendering']['blendMode'],'softLight')
            self.assertFalse(any(n['status']=='unsupported' and n['feature']=='blendMode' for n in brush['compatibility']))
    def test_legacy_rct_shape_is_treated_as_rectangle(self):
        definition='<Brush type="auto_brush"><MaskGenerator type="rct" id="gauss" diameter="20" ratio="1" hfade="1" vfade=".9" antialiasEdges="1"/></Brush>'
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'QA.kpp';p.write_bytes(kpp(definition));c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c)
            self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['tip']['profile']['kind'],'gaussian2D')
    def test_alpha_mask_and_auto_tips_ignore_lightness_strength(self):
        raw=io.BytesIO();Image.new('RGBA',(2,2),(0,0,0,255)).save(raw,format='PNG')
        definitions=['<Brush type="auto_brush"><MaskGenerator type="circle"/></Brush>',
                     '<Brush type="png_brush" filename="tip.png" brushApplication="0"/>']
        for definition in definitions:
            with self.subTest(definition=definition),tempfile.TemporaryDirectory() as tmp:
                p=Path(tmp)/'QA.kpp';p.write_bytes(kpp(definition,'<param name="PressureLightnessStrength">true</param>'))
                c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c,{'tip.png':raw.getvalue()})
                self.assertEqual(c.skipped,[])
                notes=c.brushes[0]['compatibility'];self.assertTrue(any(n['feature']=='ignoredMaskLightness' for n in notes))
                self.assertFalse(any(n['status']=='unsupported' and 'PressureLightnessStrength' in n['detail'] for n in notes))
    def test_bitmap_brush_ignores_softness_sensor(self):
        raw=struct.pack('>7I',29,2,2,2,1,0x47494d50,25)+b'\0'+bytes([255]*4)
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'QA.kpp'
            p.write_bytes(kpp('<Brush type="gbr_brush" filename="tip.gbr"/>','<param name="PressureSoftness">true</param>'))
            c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c,{'tip.gbr':raw})
            self.assertEqual(c.skipped,[])
            self.assertTrue(any(n['feature']=='ignoredBitmapSoftness' for n in c.brushes[0]['compatibility']))
            self.assertFalse(any(n['status']=='unsupported' and 'PressureSoftness' in n['detail'] for n in c.brushes[0]['compatibility']))
    def test_embedded_gbr_positive_coverage(self):
        raw=struct.pack('>7I',29,2,2,2,1,0x47494d50,25)+b'\0'+b'\0\x40\x80\xff'
        self.assertEqual(gbr(raw).tobytes(),b'\0\x40\x80\xff')
        resources='<resources><resource filename="tip.gbr" type="brushes">'+base64.b64encode(raw).decode()+'</resource></resources>'
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'QA.kpp';p.write_bytes(kpp('<Brush type="gbr_brush" filename="tip.gbr" spacing="0.1"/>',resources))
            c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c)
            self.assertEqual(len(c.brushes),1);self.assertEqual(len(c.assets),1)
            self.assertEqual(next(iter(c.assets.values()))['size'],2)
    def test_embedded_png_brush_resource_with_name_without_extension(self):
        image=io.BytesIO();Image.new('RGBA',(3,3),(0,0,0,255)).save(image,format='PNG')
        raw=image.getvalue()
        resources='<resources><resource name="authored" type="brushes">'+base64.b64encode(raw).decode()+'</resource></resources>'
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'QA.kpp';p.write_bytes(kpp('<Brush type="png_brush" filename="authored.png"/>',resources))
            c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c)
            self.assertEqual(c.skipped,[]);self.assertEqual(len(c.brushes),1);self.assertEqual(len(c.assets),1)
    def test_bundle_resolves_external_resources(self):
        raw=struct.pack('>7I',29,2,2,2,1,0x47494d50,25)+b'\0'+bytes([255]*4)
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'QA.bundle'
            with zipfile.ZipFile(p,'w') as z:
                z.writestr('paintoppresets/QA.kpp',kpp('<Brush type="gbr_brush" filename="tip.gbr"/>'))
                z.writestr('brushes/tip.gbr',raw)
            c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c)
            self.assertEqual(len(c.brushes),1);self.assertEqual(c.skipped,[])
    def test_loose_kpp_resolves_installed_bundle_tip(self):
        raw=struct.pack('>7I',29,2,2,2,1,0x47494d50,25)+b'\0'+bytes([255]*4)
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'QA.kpp';p.write_bytes(kpp('<Brush type="gbr_brush" filename="tip.gbr" scale="3"/>'))
            c=convert.Catalog(Path(tmp)/'out')
            convert_krita(p,c,{'default.bundle/brushes/tip.gbr':lambda:raw})
            self.assertEqual(c.skipped,[]);self.assertEqual(len(c.brushes),1)
            # a2904f349: legacy predefined tips get both native doublings (2 * scale 3 * 4).
            self.assertEqual(c.brushes[0]['sourceDefaults']['sizePx'],24)
    def test_missing_resources_and_unsupported_engines_skip_honestly(self):
        for data in [kpp('<Brush type="gbr_brush" filename="absent.gbr"/>'),kpp(engine='unknown-paintop-fixture')]:
            with tempfile.TemporaryDirectory() as tmp:
                p=Path(tmp)/'QA.kpp';p.write_bytes(data);c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c)
                self.assertFalse(c.brushes);self.assertEqual(len(c.skipped),1)
    def test_eraser_preset_uses_the_common_destination_out_compositor(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'Erase.kpp';p.write_bytes(kpp(mode='erase'));c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c)
            self.assertEqual(c.brushes[0]['descriptor']['model'],'stamp')
            self.assertTrue(c.brushes[0]['descriptor']['behavior']['erase'])

    def test_colorsmudge_routes_to_existing_mixer(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'QA.kpp';p.write_bytes(kpp(engine='colorsmudge'));c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c)
            self.assertEqual(c.brushes[0]['descriptor']['model'],'mixer')
    def test_colorsmudge_rate_checkboxes_and_verified_missing_defaults(self):
        import xml.etree.ElementTree as E
        # Missing checkboxes are false (KisKritaSensorPack::read). Enabled
        # options with missing Value use strengthMaxValue=1, not a guessed .5.
        cases=[
            ({'PressureColorRate':'true','ColorRateValue':'0.3','PressureSmudgeRate':'true','SmudgeRateValue':'0.7'},.3,.7),
            ({'PressureColorRate':'false','ColorRateValue':'0.9','PressureSmudgeRate':'false','SmudgeRateValue':'0.2'},0,1),
            ({'ColorRateValue':'0.9','SmudgeRateValue':'0.2'},0,1),
            ({},0,1),
            ({'PressureColorRate':'true','PressureSmudgeRate':'true'},1,1),
            ({'PressureColorRate':'1','ColorRateValue':'0','PressureSmudgeRate':'1','SmudgeRateValue':'0'},0,0),
            ({'PressureColorRate':'true','ColorRateValue':'0.4','PressureSmudgeRate':'false','SmudgeRateValue':'0.1'},.4,1),
            ({'PressureColorRate':'false','ColorRateValue':'0.4','PressureSmudgeRate':'true','SmudgeRateValue':'0.1'},0,.1),
        ]
        for params,load,pickup in cases:
            with self.subTest(params=params), tempfile.TemporaryDirectory() as tmp:
                original=Image.open(io.BytesIO(kpp(engine='colorsmudge')))
                root=E.fromstring(original.info['preset'])
                for key,value in params.items(): E.SubElement(root,'param',{'name':key}).text=value
                meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',E.tostring(root,encoding='unicode'))
                p=Path(tmp)/'Rates.kpp';Image.new('RGB',(2,2)).save(p,format='PNG',pnginfo=meta)
                c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c)
                self.assertEqual(c.skipped,[])
                mixer=c.brushes[0]['descriptor']['mixer']
                self.assertEqual((mixer['load'],mixer['initialLoad'],mixer['pickup']),(0,0,pickup))
                self.assertEqual(mixer['source'],'previousCanvas')
                if load:
                    self.assertAlmostEqual(mixer['foreground']['rate'],max(1-float(params.get('SmudgeRateValue',1)),.2)*load)
                else: self.assertNotIn('foreground',mixer)

    def test_previous_canvas_selection_is_semantic_and_defaults_legacy(self):
        cases=[({},True),({'SmudgeRateUseNewEngine':'false','SmudgeRateMode':'0'},True),
               ({'SmudgeRateUseNewEngine':'true'},True),({'SmudgeRateMode':'1'},True),
               ({'PressureColorRate':'true','ColorRateValue':'.25'},True),
               ({'PressureColorRate':'true','ColorRateValue':'0'},True),
               ({'PressureColorRate':'false','ColorRateValue':'.9'},True)]
        for params,expected in cases:
            with self.subTest(params=params),tempfile.TemporaryDirectory() as tmp:
                saved=''.join('<param name="'+key+'">'+value+'</param>' for key,value in params.items())
                path=Path(tmp)/'Unrelated.kpp';path.write_bytes(kpp(resources=saved,engine='colorsmudge'))
                catalog=convert.Catalog(Path(tmp)/'out');convert_krita(path,catalog)
                self.assertEqual(catalog.skipped,[])
                self.assertEqual(catalog.brushes[0]['descriptor']['mixer'].get('source')=='previousCanvas',expected)

    def test_smudge_rate_dynamics_enabled_disabled_and_nonproduct(self):
        cases=[('true','true',0,True),('false','true',0,False),('true','false',0,False),('true','true',1,True)]
        for checked,use_curve,mode,expected in cases:
            with self.subTest(checked=checked,use_curve=use_curve,mode=mode),tempfile.TemporaryDirectory() as tmp:
                params={'PressureSmudgeRate':checked,'SmudgeRateUseCurve':use_curve,'SmudgeRatecurveMode':str(mode),'SmudgeRateSensor':'<params id="pressure"><curve>0,0;0.5,0.2;1,1;</curve></params>'}
                if mode: params['SmudgeRateSensor']='<params id="sensorslist"><ChildSensor id="pressure"/><ChildSensor id="declination"/></params>'
                saved=''.join('<param name="'+key+'"><![CDATA['+value+']]></param>' for key,value in params.items())
                path=Path(tmp)/'QA.kpp';path.write_bytes(kpp(resources=saved,engine='colorsmudge'))
                catalog=convert.Catalog(Path(tmp)/'out');convert_krita(path,catalog)
                brush=catalog.brushes[0];controls=brush['descriptor']['mixer'].get('pickupDynamics',[])
                self.assertEqual(bool(controls),expected)
                if expected and mode:
                    self.assertEqual(controls[0]['combine']['mode'],'sum')
                elif expected:
                    self.assertEqual(len(controls),1);self.assertEqual(controls[0]['control'],'pressure')
                    self.assertLess(controls[0]['curve']['samples'][191],191/255)
                    self.assertEqual(len(controls[0]['curve']['samples']),256)
                if mode:
                    self.assertFalse(any(x['feature']=='SmudgeRateSensorCombination' and x['status']=='unsupported' for x in brush['compatibility']))

    def test_colorsmudge_smear_alpha_explicit_and_missing_defaults(self):
        for saved,expected in [(None,True),('true',True),('false',False),('0',False)]:
            params='' if saved is None else '<param name="SmudgeRateSmearAlpha">'+saved+'</param>'
            with self.subTest(saved=saved), tempfile.TemporaryDirectory() as tmp:
                p=Path(tmp)/'QA.kpp';p.write_bytes(kpp(resources=params,engine='colorsmudge'))
                c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c)
                self.assertEqual(c.skipped,[])
                self.assertEqual(c.brushes[0]['descriptor']['mixer']['smearAlpha'],expected)
                self.assertEqual(c.brushes[0]['descriptor']['mixer']['initialLoad'],0)

    def test_colorsmudge_mapping_fix_has_new_content_identity_for_same_source(self):
        import copy
        from brush_contract import finalize_identity
        source=kpp(engine='colorsmudge')
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'Rates.kpp';p.write_bytes(source)
            c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c)
            current=c.brushes[0]['descriptor']
            # Reconstruct the old unchecked/missing mapping against exactly the
            # same source and descriptor version. Immutable identity includes
            # final mixer parameters, so old rooms keep their former resource.
            old=copy.deepcopy(current);old['mixer'].update(load=.5,pickup=.5)
            finalize_identity(old,source)
            self.assertEqual(current['version'],27)
            previous=copy.deepcopy(current);previous['version']=15
            finalize_identity(previous,source)
            self.assertNotEqual(previous['id'],current['id'])
            self.assertNotEqual(old['id'],current['id'])
            self.assertEqual(finalize_identity(copy.deepcopy(current),source)['id'],current['id'])

    def test_krita_masking_uses_the_shared_independent_secondary(self):
        with tempfile.TemporaryDirectory() as tmp:
            import xml.etree.ElementTree as E
            original=Image.open(io.BytesIO(kpp()));root=E.fromstring(original.info['preset'])
            child='<Brush type="auto_brush" spacing="0.5"><MaskGenerator type="circle" ratio="1" hfade="1" vfade="1"/></Brush>'
            for name,value in [('PaintOpAction','2'),('MaskingBrush/Enabled','true'),('MaskingBrush/MasterSizeCoeff','0.5'),('MaskingBrush/Preset/brush_definition',child)]:E.SubElement(root,'param',{'name':name}).text=value
            meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',E.tostring(root,encoding='unicode'))
            p=Path(tmp)/'Mask.kpp';Image.new('RGB',(2,2)).save(p,format='PNG',pnginfo=meta)
            c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c)
            dual=c.brushes[0]['descriptor']['behavior']['dual']
            self.assertEqual(dual['sampling'],'independent')
            self.assertEqual(dual['brush']['behavior']['rendering']['accumulation'],'alphaDarken');self.assertEqual(dual['brush']['spacing'],0.5)
            self.assertEqual(dual['brush']['sizeByPressure'],[[0,0.5],[1,0.5]])

    def test_multiple_sensors_preserve_independent_curves_and_unknown_sensor(self):
        from krita_import import sensor_controls
        notes=[]
        params={'SizeUseSameCurve':'false','SizeSensor':'<params id="sensorslist"><ChildSensor id="pressure"><curve>0,1;1,0;</curve></ChildSensor><ChildSensor id="declination"><curve>0,0.1;1,1;</curve></ChildSensor><ChildSensor id="rotation"/></params>'}
        controls=sensor_controls(params,'Size',notes)
        self.assertEqual([c['control'] for c in controls],['pressure','tiltElevation'])
        self.assertEqual(controls[0]['curve']['samples'][0],1)
        self.assertEqual(controls[0]['curve']['samples'][-1],0)
        self.assertTrue(any(n['status']=='unsupported' and 'rotation' in n['detail'] for n in notes))
        params['SizeUseSameCurve']='true';params['SizecommonCurve']='0,0.4;1,0.8;'
        self.assertEqual(sensor_controls(params,'Size',[])[0]['curve']['samples'][0],.4)
        self.assertEqual(sensor_controls(params,'Size',[])[0]['curve']['samples'][-1],.8)
        params['SizecommonCurve']='0,0;0,1;'
        with self.assertRaises(ValueError):sensor_controls(params,'Size',[])

    def test_scatter_uses_common_dynamics_and_reports_axis_approximation(self):
        import xml.etree.ElementTree as E
        original=Image.open(io.BytesIO(kpp()));root=E.fromstring(original.info['preset'])
        for key,value in [('PressureScatter','true'),('ScatterValue','0.8'),('Scattering/AxisX','false'),('Scattering/AxisY','true'),('ScatterSensor','<params id="pressure"/>')]:E.SubElement(root,'param',{'name':key}).text=value
        meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',E.tostring(root,encoding='unicode'))
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'Scatter.kpp';Image.new('RGB',(2,2)).save(p,format='PNG',pnginfo=meta)
            c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c);d=c.brushes[0]['descriptor']
            self.assertEqual(d['scatter']['radius'],.8)
            self.assertFalse(d['behavior']['scatter']['bothAxes'])
            self.assertEqual(d['behavior']['modulations']['scatter'][0]['control'],'pressure')
            self.assertFalse(any(n['feature']=='activeDynamics' for n in c.brushes[0]['compatibility']))

    def test_native_krita_composite_identifiers(self):
        for source,target in [('linear light','linearLight'),('hard mix','kritaHardMix'),('darker color','darkerColor'),('inverse_subtract','linearBurn')]:
            with tempfile.TemporaryDirectory() as tmp:
                p=Path(tmp)/'Mode.kpp';p.write_bytes(kpp(mode=source));c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c)
                self.assertEqual(c.brushes[0]['descriptor']['behavior']['rendering']['blendMode'],target)

    def test_inverse_subtract_uses_sdr_linear_burn_in_both_painting_modes(self):
        for action in ('1','2'):
            descriptors=[]
            for mode in ('inverse_subtract','linear_burn'):
                with tempfile.TemporaryDirectory() as tmp:
                    p=Path(tmp)/'Mode.kpp'
                    p.write_bytes(kpp(mode=mode, resources=f'<param name="PaintOpAction">{action}</param>'))
                    catalog=convert.Catalog(Path(tmp)/'out');convert_krita(p,catalog)
                    self.assertEqual(catalog.skipped,[])
                    brush=catalog.brushes[0]
                    self.assertFalse(any(n['feature']=='blendMode' and n['status']=='unsupported' for n in brush['compatibility']))
                    descriptor=brush['descriptor'].copy();descriptor.pop('id')
                    descriptors.append(descriptor)
            self.assertEqual(*descriptors)

    def test_rejects_xml_entities_and_bad_gbr(self):
        with self.assertRaises(ValueError):xml('<!DOCTYPE a [<!ENTITY x "bad">]><a>&x;</a>')
        with self.assertRaises(ValueError):gbr(struct.pack('>5I',20,1,10000,10000,1))
    def test_rejects_unsafe_bundle_names(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'QA.bundle'
            with zipfile.ZipFile(p,'w') as z:z.writestr('../QA.kpp',kpp())
            with self.assertRaises(ValueError):convert_krita(p,convert.Catalog(Path(tmp)/'out'))
