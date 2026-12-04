"""Self-authored Pixel Mix fixture and portable-boundary regression."""
import base64,copy,json,tempfile,unittest,zipfile
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita,preset
from test_krita import kpp
from convert import portable_bundle,validate_portable_profile

class PixelColorMix197(unittest.TestCase):
    def test_public_disabled_mix_distinguishes_unknown_from_known_sources(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for source in ('plain','future_source','gradient','uniform_random','total_random','pattern','lockedpattern'):
                with self.subTest(source=source):
                    path=root/(source+'.kpp')
                    path.write_bytes(kpp(resources='<param name="PaintOpAction">2</param><param name="PressureMix">false</param><param name="ColorSource/Type">'+source+'</param>'))
                    catalog=Catalog(root/('output-'+source));convert_krita(path,catalog)
                    self.assertEqual(catalog.skipped,[])
                    row=catalog.brushes[0]
                    self.assertNotIn('colorMix',row['descriptor']['behavior'])
                    notes=[n for n in row['compatibility'] if n['feature']=='colorSource']
                    if source in ('plain','future_source'):
                        self.assertEqual(notes,[])
                    else:
                        # Every known non-plain source is retained; Mix off reads gradient position 1.0.
                        self.assertEqual(notes,[])
                        kind={'uniform_random':'uniformRandom','total_random':'totalRandom','lockedpattern':'lockedPattern'}.get(source,source)
                        self.assertEqual(row['descriptor']['behavior']['colorSource'],{'version':1,'kind':kind})

    def test_plain_wash_pressure_captures_mix_and_rejects_other_roles(self):
        xml='<param name="PaintOpAction">2</param><param name="ColorSource/Type">plain</param><param name="PressureMix">true</param><param name="MixValue">.8</param><param name="MixUseCurve">true</param><param name="MixSensor"><![CDATA[<params id="pressure"><curve>0,0;1,1;</curve></params>]]></param>'
        with tempfile.TemporaryDirectory() as tmp:
            row=preset(kpp(resources=xml),'authored.kpp',Catalog(Path(tmp)),{})
            d=row['descriptor'];self.assertEqual(d['version'],197);self.assertEqual(d['behavior']['colorMix']['value'],.8)
            self.assertFalse(any(n['feature']=='activeDynamics' and 'PressureMix' in n['detail'] for n in row['compatibility']))
            validate_portable_profile(d)
            for change in (lambda x:x.update(version=74),lambda x:x.update(texture={}),lambda x:x['behavior'].update(dual={}),lambda x:x['behavior']['colorMix'].update(value=2)):
                bad=copy.deepcopy(d);change(bad)
                with self.assertRaises(ValueError):validate_portable_profile(bad)
    def test_plain_mix_retains_constant_with_curve_disabled(self):
        options = ('<param name="PressureMix">true</param>'
                   '<param name="MixUseCurve">false</param>'
                   '<param name="MixValue">.25</param>')
        with tempfile.TemporaryDirectory() as tmp:
            row = preset(kpp(resources=options), 'constant.kpp', Catalog(Path(tmp)), {})
            descriptor = row['descriptor']
            self.assertEqual(descriptor['version'], 197)
            self.assertEqual(descriptor['behavior']['colorMix'], {
                'version': 2, 'value': .25, 'dynamic': {'control': 'off', 'minimum': 0, 'jitter': 0},
            })
            self.assertFalse(any(n['feature'] == 'activeDynamics' for n in row['compatibility']))
            validate_portable_profile(descriptor)

    def test_plain_mixed_pigment_retains_dab_precision(self):
        xml = ('<param name="PaintOpAction">2</param>'
               '<param name="PressureMix">true</param>'
               '<param name="MixValue">.8</param>'
               '<param name="KisPrecisionOption/precisionLevel">2</param>')
        with tempfile.TemporaryDirectory() as tmp:
            row = preset(kpp(resources=xml), 'mix.kpp', Catalog(Path(tmp)), {})
            descriptor = row['descriptor']
            self.assertEqual(descriptor['version'], 197)
            self.assertEqual(descriptor['behavior']['precision']['level'], 2)
            validate_portable_profile(descriptor)

    def test_build_up_and_krita_sensor_composition(self):
        cases=(('2','<params id="fuzzy"/>',('additive','random')),
               ('1','<params id="sensorslist"><ChildSensor id="pressure"/><ChildSensor id="fade" length="100"/></params>',('scaling','dabProgress')),
               ('1','<params id="sensorslist"><ChildSensor id="drawingangle" angleOffset="30"/></params>',None))
        for action,sensor,leaf in cases:
            with self.subTest(sensor=sensor),tempfile.TemporaryDirectory() as tmp:
                xml='<param name="PaintOpAction">'+action+'</param><param name="PressureMix">true</param><param name="MixValue">.6</param><param name="MixSensor"><![CDATA['+sensor+']]></param>'
                row=preset(kpp(resources=xml),'authored.kpp',Catalog(Path(tmp)),{})
                d=row['descriptor'];mix=d['behavior']['colorMix']
                self.assertEqual((d['version'],mix['version'],mix['value']),(197,2,.6))
                c=mix['dynamic']['combine'];self.assertEqual(c['constant'],.6)
                if leaf:self.assertIn(leaf[1],[x['control'] for x in c[leaf[0]]])
                else:self.assertEqual(c['absolute']['angleOffset'],30)
                self.assertFalse(any(n['status']=='unsupported' for n in row['compatibility']))
                validate_portable_profile(d)
                bad=copy.deepcopy(d);bad['behavior']['colorMix']['dynamic']['combine']['policy']='native-darken-v1'
                with self.assertRaises(ValueError):validate_portable_profile(bad)
    def test_unknown_source_uses_krita_plain_fallback_without_admitting_known_sources(self):
        sensor='<param name="PaintOpAction">2</param><param name="PressureMix">true</param><param name="MixValue">.8</param><param name="MixUseCurve">true</param><param name="MixSensor"><![CDATA[<params id="pressure"><curve>0,0;1,1;</curve></params>]]></param>'
        with tempfile.TemporaryDirectory() as tmp:
            def imported(source):
                raw=kpp(resources=sensor+'<param name="ColorSource/Type">'+source+'</param>')
                return preset(raw,'authored.kpp',Catalog(Path(tmp)/('case'+str(len(list(Path(tmp).iterdir()))))),{})
            plain=imported('plain');base=copy.deepcopy(plain['descriptor']);base.pop('id')
            for value in ('unknown','Plain','', 'future_source'):
                with self.subTest(source=value):
                    row=imported(value);d=copy.deepcopy(row['descriptor']);identity=d.pop('id')
                    self.assertEqual(d,base);self.assertNotEqual(identity,plain['descriptor']['id'])
                    self.assertEqual(d['version'],197);validate_portable_profile(row['descriptor'])
                    self.assertTrue(any(n['feature']=='nativeColorSourceFallback' and n['status']=='supported' for n in row['compatibility']))
                    self.assertFalse(any(n['feature']=='activeDynamics' and 'PressureMix' in n['detail'] for n in row['compatibility']))
            for value in ('gradient','uniform_random','total_random','pattern','lockedpattern'):
                with self.subTest(source=value):
                    try:row=imported(value)
                    except ValueError:continue
                    self.assertEqual('colorMix' in row['descriptor']['behavior'], value in ('pattern','lockedpattern'))
                    self.assertFalse(any(n['feature']=='nativeColorSourceFallback' for n in row['compatibility']))
    def test_bytearray_id_uses_qt5_string_prefix_in_public_wash(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for i,(raw,plain,fallback) in enumerate(((b'plain\0tail',True,False),
                    (b'gradient\0tail',False,False),(b'future\xff',True,True))):
                with self.subTest(raw=raw):
                    source=base64.b64encode(raw).decode('ascii')
                    options=('<param name="PaintOpAction">2</param><param name="PressureMix">true</param>'
                             '<param name="MixSensor"><![CDATA[<params id="pressure"/>]]></param>'
                             '<param name="ColorSource/Type" type="bytearray">'+source+'</param>')
                    path=root/(str(i)+'.kpp');path.write_bytes(kpp(resources=options))
                    catalog=Catalog(root/str(i));convert_krita(path,catalog)
                    if not plain:
                        path.write_bytes(kpp(resources=options.replace(' type="bytearray">'+source,'>gradient')))
                        reference=Catalog(root/'gradient-reference');convert_krita(path,reference)
                        self.assertEqual(catalog.skipped,reference.skipped)
                        if reference.skipped:continue
                    self.assertEqual(catalog.skipped,[])
                    row=catalog.brushes[0]
                    self.assertEqual('colorMix' in row['descriptor']['behavior'],plain)
                    self.assertEqual(any(n['feature']=='nativeColorSourceFallback' for n in row['compatibility']),fallback)
    def test_unknown_source_public_kpp_and_bundle_roundtrip(self):
        options='<param name="PaintOpAction">2</param><param name="PressureMix">true</param><param name="ColorSource/Type">future_source</param><param name="MixSensor"><![CDATA[<params id="pressure"/>]]></param>'
        data=kpp(resources=options)
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);single=root/'own.kpp';single.write_bytes(data);bundle=root/'own.bundle'
            with zipfile.ZipFile(bundle,'w') as archive:archive.writestr('paintoppresets/own.kpp',data)
            for index,path in enumerate((single,bundle)):
                c=Catalog(root/('native'+str(index)));convert_krita(path,c)
                self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['version'],197)
                library=c.write();assets={aid:base64.b64encode((c.output/a['file']).read_bytes()).decode() for aid,a in c.assets.items()}
                portable=root/('portable'+str(index)+'.json');portable.write_text(json.dumps({'library':library,'assets':assets}))
                restored=Catalog(root/('restored'+str(index)));portable_bundle(portable,restored)
                self.assertEqual(restored.brushes,c.brushes);self.assertEqual(restored.assets,c.assets)
