"""Authored native Filter KPP/CAS, expanded forms and strict portable gates."""
import base64,copy,io,json,struct,tempfile,unittest,zipfile
from pathlib import Path
from PIL import Image
from test_krita import kpp
from krita_import import preset,convert_krita
from brush_contract import Catalog
from filter_mask192 import image_coverage192,scope192,validate_filter192_portable
import convert

def fixtures192():
    def png(image):
        out=io.BytesIO();image.save(out,format='PNG');return out.getvalue()
    # 3bcea0aac: Texture patterns resolve only from type="patterns" resources.
    def embed(filename,raw,kind='brushes'):return '<resources><resource filename="'+filename+'" type="'+kind+'">'+base64.b64encode(raw).decode()+'</resource></resources>'
    def frame(w,h,channel=1):
        raw=bytes(([16,80,200,128]* (w*h))if channel==4 else ([0,64,192,255]*((w*h+3)//4))[:w*h])
        return struct.pack('>7I',29,2,w,h,channel,0x47494d50,25)+b'\0'+raw
    def case(label,definition,resources='',kind='invert',smudge=True,mode='multiply'):
        return label,kpp(definition,'<param name="Filter/id">'+kind+'</param><param name="Filter/smudgeMode">'+str(smudge).lower()+'</param>'+resources,engine='filter',mode=mode)
    rows=[]
    for i,(profile,shape)in enumerate([('default','rect'),('gauss','circle'),('soft','circle')]):
        definition='<Brush type="auto_brush" spacing="0.1" density=".8" randomness=".2"><MaskGenerator diameter="16" type="'+shape+'" ratio=".6" hfade=".5" vfade=".7" id="'+profile+'" spikes="2" softness_curve="0,0;1,1" antialiasEdges="1"/></Brush>'
        rows.append(case(profile,definition,kind=['invert','gaussian blur','unsharp'][i],smudge=i!=1))
    rows.append(case('spikes','<Brush type="auto_brush" spacing=".1"><MaskGenerator diameter="16" type="circle" ratio=".6" hfade=".6" vfade=".5" id="default" spikes="5"/></Brush>',kind='desaturate'))
    rows.append(case('text','<Brush type="kis_text_brush" text="AB" font="DejaVu Sans,12,-1,5,50,0,0,0,0,0" pipe="true" spacing=".1"/>',kind='posterize'))
    image=Image.new('RGBA',(2,2));image.putdata([(255,0,0,128),(0,255,0,128),(0,0,255,255),(255,255,255,64)])
    rows.append(case('image','<Brush type="png_brush" filename="tip.png" brushApplication="1" spacing=".1"/>',embed('tip.png',png(image))))
    for i,mode in enumerate(('constant','pressure','velocity','angular','xtilt','ytilt','random','incremental')):
        raw=('Own Filter192\n2 ncells:2 dim:1 rank0:2 sel0:'+mode+'\n').encode()+frame(2,2,4)+frame(3,2,4)
        rows.append(case('pipe-'+mode,'<Brush type="gbr_brush" filename="tip.gih" brushApplication="1" spacing=".1"/>',embed('tip.gih',raw),kind=['invert','desaturate','posterize','gaussian blur','unsharp'][i%5],smudge=i%2==0))
    pattern=png(Image.new('RGBA',(2,2),(60,120,200,128)))
    for mode in(3,12):
        extra=embed('pattern.png',pattern,'patterns')+'<param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">pattern.png</param><param name="Texture/Pattern/TexturingMode">'+str(mode)+'</param>'
        rows.append(case('texture-'+str(mode),'<Brush type="auto_brush" spacing=".1"><MaskGenerator diameter="16" type="rect" ratio=".5" hfade=".5" vfade=".5" id="default"/></Brush>',extra,mode='erase'if mode==12 else'copy'))
    # The same library carries both feedback laws for every existing kernel.
    rows.append(case('gaussian-true','<Brush type="auto_brush" spacing=".1"><MaskGenerator diameter="16" type="circle" ratio=".6" hfade=".5" vfade=".7" id="gauss" spikes="2"/></Brush>',kind='gaussian blur',smudge=True))
    rows.append(case('unsharp-false','<Brush type="auto_brush" spacing=".1"><MaskGenerator diameter="16" type="rect" ratio=".6" hfade=".5" vfade=".7" id="default" spikes="2"/></Brush>',kind='unsharp',smudge=False))
    for label,profile,shape,curve in [('soft-circle-AA-compound','soft','circle','0,0;.2,.1;.65,.9;1,1'),('gaussian-rectangle-AA-compound','gauss','rect','0,0;1,1')]:
        definition='<Brush type="auto_brush" spacing=".1" density=".7" randomness=".3"><MaskGenerator diameter="24" type="'+shape+'" ratio=".6" hfade=".4" vfade=".7" id="'+profile+'" spikes="5" antialiasEdges="1" softness_curve="'+curve+'"/></Brush>'
        rows.append(case(label,definition,kind='invert',smudge=True))
    return rows

class Filter192Tests(unittest.TestCase):
    def test_halftone_factory_does_not_inject_panel_screentone(self):
        for config in ('', '<filterconfig name="halftone" version="1"/>'):
            with self.subTest(config=config), tempfile.TemporaryDirectory() as tmp:
                result = preset(kpp(resources='<param name="Filter/id">halftone</param>' + config,
                                    engine='filter', mode='copy'),
                                'halftone.kpp', Catalog(Path(tmp)), {})
                properties = result['descriptor']['filter']
                self.assertEqual(properties['kind'], 'halftone')
                self.assertFalse(properties['enabled'])
                self.assertIsNone(properties['screen'])

    def test_palettize_uses_empty_factory_config_when_no_palette_is_saved(self):
        for config in ('', '<filterconfig name="palettize" version="1"/>'):
            with self.subTest(config=config), tempfile.TemporaryDirectory() as tmp:
                result = preset(kpp(resources='<param name="Filter/id">palettize</param>' + config,
                                    engine='filter', mode='copy'),
                                'palettize.kpp', Catalog(Path(tmp)), {})
                properties = result['descriptor']['filter']
                self.assertEqual(properties['kind'], 'palettize')
                self.assertEqual(properties['colors'], [])
                self.assertEqual(properties['alphaMode'], 2)

    def test_palettize_resolves_an_explicit_default_palette_without_implicit_alpha_clip(self):
        config = ('<filterconfig name="palettize" version="1">'
                  '<param name="palette">Default</param></filterconfig>')
        with tempfile.TemporaryDirectory() as tmp:
            result = preset(kpp(resources='<param name="Filter/id">palettize</param>' + config,
                                engine='filter', mode='copy'),
                            'palettize.kpp', Catalog(Path(tmp)), {})
            properties = result['descriptor']['filter']
            self.assertTrue(properties['colors'])
            self.assertEqual(properties['alphaMode'], 2)

    def test_gradient_map_read_defaults_and_unrecognized_mode(self):
        from native_filter192 import _gradient_map
        from krita_import import xml

        for config in ('<filterconfig/>', '<filterconfig version="9"/>',
                       '<filterconfig version="1"><param name="gradientName">Missing</param></filterconfig>',
                       '<filterconfig version="2"><param name="gradientXML">&lt;broken&gt;</param></filterconfig>'):
            with self.subTest(config=config):
                payload = _gradient_map(xml('<Preset>' + config + '</Preset>'), {}, None)
                self.assertEqual(payload['rgba'][:4], [0, 0, 0, 255])
                self.assertEqual(payload['rgba'][-4:], [255, 255, 255, 255])
                self.assertFalse(payload['nearest'])

        root = xml('<Preset><filterconfig><param name="colorMode"> +7 </param></filterconfig></Preset>')
        payload = _gradient_map(root, {}, None)
        self.assertEqual(payload['dither'], dict(spread=1, width=1, height=1, values=[255]))

    def test_index_colors_palette_stream_eof_and_unknown_version(self):
        import struct
        from krita_index_colors import generate, palette_settings

        self.assertEqual(generate(palette_settings(b'')), [])
        self.assertEqual(len(generate(palette_settings(struct.pack('>i', 1)))), 16)
        red_record = struct.pack('>B5H', 1, 65535, 65535, 0, 0, 0)
        first_enabled = bytes(4) + red_record * 16 + bytes([1])
        self.assertEqual(len(generate(palette_settings(first_enabled))), 1)

    def test_embedded_gradient_stop_alpha_is_quantized_before_sampling(self):
        from native_filter192 import _embedded_gradient_table

        for depth in ('U8', 'U16'):
            serialized = f'''<gradient type="stop">
              <stop offset="0" bitdepth="{depth}" alpha="0.3">
                <sRGB r="1" g="0" b="0"/>
              </stop>
            </gradient>'''
            nearest = _embedded_gradient_table(serialized, True, None)
            self.assertEqual(nearest['rgba'][:4], [255, 0, 0, 77])

    def test_empty_embedded_gradient_map_has_transparent_cache(self):
        from native_filter192 import _embedded_gradient_table

        for kind in ('stop', 'segment'):
            serialized = f'<gradient type="{kind}"/>'
            for nearest in (False, True):
                payload = _embedded_gradient_table(serialized, nearest, None)
                self.assertEqual(payload['rgba'], [0] * 1024)
            payload = _embedded_gradient_table(serialized, True, {'mode': 'none'})
            self.assertEqual(payload['rgba'][:2048], [0] * 2048)
            self.assertEqual(payload['rgba'][2048:], [0, 0, 0, 255] * 256)

    def test_gradient_map_segment_gap_preserves_only_the_blend_cache_color(self):
        from native_filter192 import _embedded_gradient_table

        gradient = """<gradient type="segment">
          <segment start-offset=".25" middle-offset=".375" end-offset=".5">
            <start><sRGB r="1" g="0" b="0"/></start>
            <end><sRGB r="1" g="0" b="0"/></end>
          </segment>
        </gradient>"""

        blend = _embedded_gradient_table(gradient, False, None)['rgba']
        nearest = _embedded_gradient_table(gradient, True, None)['rgba']
        self.assertEqual(blend[:4], [0, 0, 0, 0])
        self.assertEqual(blend[-4:], [255, 0, 0, 255])
        self.assertEqual(nearest[-4:], [0, 0, 0, 0])

    def test_gradient_map_rgb_mix_uses_complementary_integer_weights(self):
        from native_filter192 import _gradient_mix

        red, blue = (255, 0, 0), (0, 0, 255)
        self.assertEqual(_gradient_mix(red, 1, blue, 1, .5), [128, 0, 127, 255])
        self.assertEqual(_gradient_mix(red, 1, blue, 0, .5), [255, 0, 0, 128])
        self.assertEqual(_gradient_mix(red, 0, blue, 0, .5), [0, 0, 0, 0])

    def test_linked_ggr_converts_to_rgb8_stops_and_keeps_variable_endpoint_types(self):
        from native_filter192 import _ggr_gradient_stops

        raw = b"""GIMP Gradient
Name: Two segments
2
0 .25 .5 1 0 0 .3 0 1 0 .5 1 1 2 0
.5 .75 1 0 1 0 .5 0 0 1 .3 4 2 1 4
"""
        stops, name = _ggr_gradient_stops(raw)
        self.assertEqual(name, 'Two segments')
        self.assertEqual(stops, [(0, (255, 0, 0), 0),
                                 (.5, (0, 255, 0), 128 / 255),
                                 (.5, (0, 255, 0), 128 / 255),
                                 (1, (0, 0, 255), 0)])
        for encoding in ('utf-8-sig', 'utf-16', 'utf-32'):
            with self.subTest(encoding=encoding):
                self.assertEqual(_ggr_gradient_stops(raw.decode().encode(encoding)), (stops, name))
        with self.assertRaisesRegex(ValueError, 'GGR interpolation'):
            _ggr_gradient_stops(raw.replace(b'.3 4 2 1 4', b'.3 5 2 1 4'))

    def test_gradient_map_converts_embedded_gray_and_lab_endpoints_to_rgba8(self):
        from native_filter192 import _embedded_gradient_table

        stops = """<gradient type="stop">
          <stop offset="0" bitdepth="U16" alpha=".5">
            <Gray g="0" space="Gray-D50-elle-V2-g10.icc"/>
            <metadata name="ignored" type="string" value="native"/>
          </stop>
          <stop offset="1" bitdepth="U16"><Lab L="100" a="0" b="0"/></stop>
        </gradient>"""
        segments = """<gradient type="segment">
          <segment start-offset="0" middle-offset=".5" end-offset="1"
                   start-bitdepth="U16" end-bitdepth="U16" start-alpha=".5">
            <start><Gray g="0" space="Gray-D50-elle-V2-g10.icc"/></start>
            <end><Lab L="100" a="0" b="0"/></end>
          </segment>
        </gradient>"""
        for gradient in (stops, segments, stops.replace(
                'Gray-D50-elle-V2-g10.icc', 'Uninstalled Grafetto test profile')):
            with self.subTest(gradient=gradient):
                result = _embedded_gradient_table(gradient, True, None)
                self.assertEqual(result['rgba'][:4], [0, 0, 0, 128])
                self.assertEqual(result['rgba'][-4:], [255, 255, 255, 255])

    def test_embedded_float_gradient_uses_linear_default_for_rgb(self):
        from native_filter192 import _embedded_gradient_table

        gradient = """<gradient type="stop">
          <stop offset="0" bitdepth="F16" alpha=".5"><RGB r=".25" g=".25" b=".25"/></stop>
          <stop offset="1" bitdepth="F32"><sRGB r=".25" g=".25" b=".25"/></stop>
        </gradient>"""
        result = _embedded_gradient_table(gradient, True, None)
        self.assertEqual(result['rgba'][:4], [137, 137, 137, 128])
        self.assertEqual(result['rgba'][-4:], [64, 64, 64, 255])

    def test_versioned_ggr_registration_honors_bom_and_rejects_truncated_versions(self):
        from krita_import import _ArchiveResource, _link_bundle_resource_versions

        base, current, truncated = ('gradients/Example' + suffix for suffix in
                                    ('.ggr', '.0001.ggr', '.0002.ggr'))
        header = 'GIMP Gradient\nName: Example\n'
        segment = '0 .5 1 1 0 0 1 0 0 1 1 0 0\n'
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, 'w') as archive:
            archive.writestr(base, (header + '1\n' + segment).encode())
            archive.writestr(current, (header + '1\n' + segment).encode('utf-16'))
            archive.writestr(truncated, (header + '2\n' + segment).encode())
        with zipfile.ZipFile(buffer) as archive:
            resources = {name: _ArchiveResource(archive, name, registered=True)
                         for name in (base, current, truncated)}
            self.assertEqual(_link_bundle_resource_versions(archive, resources), {truncated})
            self.assertIs(resources[base].current_version, resources[current])

    def test_linked_svg_gradient_quantizes_alpha_before_interpolation(self):
        from native_filter192 import _svg_gradient_stops
        from krita_import import xml

        raw = b"""<svg><defs><linearGradient id="opacity">
          <stop offset="60%" style="stop-color: #ff0000; stop-opacity: .3"/>
          <stop offset=".25" stop-color="rgb(50%, 64, 100%) icc-color(unavailable, 0, 0, 0)" stop-opacity=".5"/>
        </linearGradient></defs></svg>"""
        stops, name = _svg_gradient_stops(raw, xml)
        self.assertEqual(_svg_gradient_stops(raw.decode().encode('utf-16'), xml), (stops, name))
        self.assertEqual(name, 'opacity')
        offset = struct.unpack('=f', struct.pack('=f', .6))[0]
        self.assertEqual(stops, [(offset, [255, 0, 0], 77 / 255),
                                 (offset, [127, 64, 255], 128 / 255)])
        with self.assertRaisesRegex(ValueError, 'at least two stops'):
            _svg_gradient_stops(b'<svg><linearGradient><stop/></linearGradient></svg>', xml)

    def test_linked_svg_gradient_uses_an_installed_icc_profile_by_id(self):
        from unittest.mock import patch
        from PIL import ImageCms
        from native_filter192 import _svg_gradient_stops
        from krita_import import xml

        profile_id = bytes(range(1, 17))
        installed = bytearray(ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')).tobytes())
        installed[84:100] = profile_id
        raw = f"""<svg xmlns:xlink="http://www.w3.org/1999/xlink">
          <defs><color-profile name="Saved" local="{profile_id.hex()}" xlink:href="other.icc"/></defs>
          <linearGradient id="saved">
            <stop offset="0" stop-color="#ff0000 icc-color(saved, 0, 0, 1)" stop-opacity="1"/>
            <stop offset="1" stop-color="#ffffff" stop-opacity="1"/>
          </linearGradient>
        </svg>""".encode()
        with tempfile.TemporaryDirectory() as tmp:
            profile = Path(tmp) / 'installed.icc'
            profile.write_bytes(installed)
            with patch.dict('os.environ', {'GRAFETTO_KRITA_ICC_PATH': str(profile)}):
                stops, name = _svg_gradient_stops(raw, xml)
                fallback = raw.replace(profile_id.hex().encode(), b'').replace(b'other.icc', b'installed.icc')
                self.assertEqual(_svg_gradient_stops(fallback, xml), (stops, name))
                arbitrary = fallback.replace(b'installed.icc', b'/unregistered/installed.icc')
                self.assertEqual(_svg_gradient_stops(arbitrary, xml)[0][0], (0, [255, 0, 0], 1))
        self.assertEqual(name, 'saved')
        self.assertEqual(stops[0], (0, [0, 0, 255], 1))

    def test_native_config_reads_direct_properties_and_rejects_ambiguous_types(self):
        cases=[('blur','halfWidth','5','7',lambda f:f['radiusX']==5),('noise','level','50','80',lambda f:f['level']==50),('hsvadjustment','s','0','50',lambda f:(f['kind'],f['saturation'])==('hsvAdjustment',0)),('colorbalance','cyan_red_shadows','0','60',lambda f:f['shadows'][0]==0)]
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for kind,key,default,inner,check in cases:
                with self.subTest(kind=kind):
                    prefix='<param name="Filter/id">'+kind+'</param>'
                    if kind=='hsvadjustment':prefix+='<param name="Filter/smudgeMode">true</param>'
                    fixed='<param name="type">0</param><param name="compatibilityMode">false</param>' if kind=='hsvadjustment' else ''
                    nested='<filterconfig>'+fixed+'<wrapper><param name="'+key+'">'+inner+'</param></wrapper></filterconfig>'
                    p=root/(kind+'.kpp');p.write_bytes(kpp(engine='filter',resources=prefix+nested));c=Catalog(root/(kind+'out'));convert_krita(p,c)
                    self.assertFalse(c.skipped);self.assertTrue(check(c.brushes[0]['descriptor']['filter']))
                    for mode,property in [('bytearray','<param name="'+key+'" type="bytearray">1234</param>'),('underscore','<param name="'+key+'">1_0</param>')]:
                        p.write_bytes(kpp(engine='filter',resources=prefix+'<filterconfig>'+fixed+property+'</filterconfig>'))
                        c=Catalog(root/(kind+mode));convert_krita(p,c)
                        if kind == 'blur':
                            self.assertEqual(c.skipped, [])
                            config = c.brushes[0]['descriptor']['filter']
                            self.assertEqual((config['radiusX'], config['radiusY']), (0, 5))
                        else:
                            self.assertFalse(c.brushes,(kind,mode));self.assertTrue(c.skipped)
    def test_spatial_filter_settings_from_public_kpp(self):
        cases=[
            ('oilpaint', '<param name="brushSize">5</param>', {'kind':'oilPaint','brushSize':5,'smooth':30}),
            ('pixelize', '<param name="pixelWidth">0</param><param name="pixelHeight">512</param>', {'kind':'pixelize','pixelWidth':1,'pixelHeight':512}),
            ('smalltiles', '', {'kind':'smallTiles','numberOfTiles':2}),
            ('randompick', '<param name="seedH" type="bytearray">LTE=</param>', {'kind':'randomPick','seeds':[None,-1,None],'windowsize':2.5,'opacity':100,'level':50}),
        ]
        with tempfile.TemporaryDirectory() as tmp:
            for filter_id,settings,expected in cases:
                with self.subTest(filter_id=filter_id):
                    raw=kpp(engine='filter',resources=f'<param name="Filter/id">{filter_id}</param><filterconfig>{settings}</filterconfig>')
                    path=Path(tmp)/(filter_id+'.kpp');path.write_bytes(raw)
                    catalog=Catalog(Path(tmp)/filter_id);convert_krita(path,catalog)
                    self.assertFalse(catalog.skipped)
                    brush=catalog.brushes[0]['descriptor']
                    self.assertEqual({key:brush['filter'][key] for key in expected},expected)
                    validate_filter192_portable(brush,{k:v['size'] for k,v in catalog.assets.items()},convert.validate_portable_profile,convert.validate_portable_dynamics)
    def test_normalize_public_import_and_portable_scope(self):
        import convert
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for smudge in ('true','false'):
                raw=kpp(engine='filter',resources='<param name="Filter/id">normalize</param><param name="Filter/smudgeMode">'+smudge+'</param><filterconfig><param name="ignored">42</param></filterconfig>')
                path=root/(smudge+'.kpp');path.write_bytes(raw);c=Catalog(root/('out'+smudge));convert_krita(path,c)
                self.assertFalse(c.skipped);row=c.brushes[0];d=row['descriptor'];self.assertTrue(scope192(d));self.assertEqual(d['filter']['kind'],'normalize')
                self.assertTrue(any(n['feature']=='normalizeFilter' and n['status']=='approximate' for n in row['compatibility']))
                validate_filter192_portable(d,{k:v['size'] for k,v in c.assets.items()},convert.validate_portable_profile,convert.validate_portable_dynamics)
                bad=copy.deepcopy(d);bad['filter']['ignored']=42;self.assertFalse(scope192(bad))
    def test_threshold_root_config_factory_fallback_and_portable(self):
        import convert
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for i,(config,expected) in enumerate((('',0),('<filterconfig><param name="threshold">128</param></filterconfig>',128),('<filterconfig><param name="threshold">1<b>28</b></param></filterconfig>',128),('<filterconfig><param name="threshold" type="bytearray">MTI4</param></filterconfig>',128),('<filterconfig><wrapper><param name="threshold">128</param></wrapper></filterconfig>',0),('<filterconfig><param name="threshold">-4</param></filterconfig>',-1),('<filterconfig><param name="threshold">400</param></filterconfig>',255),('<param name="Filter/configuration"><![CDATA[<params><param name="threshold">200</param></params>]]></param>',0))):
                raw=kpp(engine='filter',resources='<param name="Filter/id">threshold</param>'+config);path=root/(str(i)+'.kpp');path.write_bytes(raw)
                c=Catalog(root/('out'+str(i)));convert_krita(path,c);self.assertEqual(c.skipped,[]);row=c.brushes[0];d=row['descriptor'];self.assertTrue(scope192(d));self.assertEqual(d['filter']['threshold'],expected)
                self.assertTrue(any(n['feature']=='thresholdFilter' and n['status']=='approximate' for n in row['compatibility']))
                validate_filter192_portable(d,{k:v['size'] for k,v in c.assets.items()},convert.validate_portable_profile,convert.validate_portable_dynamics)
                bad=copy.deepcopy(d);bad['filter']['threshold']=256;self.assertFalse(scope192(bad))
            for params, expected in (
                ('<param name="threshold">1_0</param>', 0),
                ('<param name="threshold" type="bytearray">1234</param>', 0),
                ('<param name="threshold" type="bytearray">M!T!I!4</param>', 128),
                ('<param name="threshold">4294967424</param>', 128),
                ('<param name="unused" type="bytearray">1234</param><param name="threshold">128</param>', 128),
            ):
                raw = kpp(engine='filter', resources='<param name="Filter/id">threshold</param><filterconfig>'+params+'</filterconfig>')
                path = root/'threshold-qt.kpp'
                path.write_bytes(raw)
                c = Catalog(root/'threshold-qt')
                convert_krita(path, c)
                self.assertEqual(c.skipped, [])
                self.assertEqual(c.brushes[0]['descriptor']['filter']['threshold'], expected)
    def test_reset_transparent_public_import_and_portable_scope(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for smudge in ('true','false'):
                raw=kpp(engine='filter',resources='<param name="Filter/id">resettransparent</param><param name="Filter/smudgeMode">'+smudge+'</param><filterconfig><param name="ignored">42</param></filterconfig>')
                path=root/(smudge+'.kpp');path.write_bytes(raw);catalog=Catalog(root/('out'+smudge));convert_krita(path,catalog)
                self.assertEqual(catalog.skipped,[]);row=catalog.brushes[0];d=row['descriptor'];self.assertTrue(scope192(d));self.assertEqual(d['filter']['kind'],'resetTransparent')
                self.assertTrue(any(n['feature']=='resetTransparentFilter' and n['status']=='approximate' for n in row['compatibility']))
                import convert
                validate_filter192_portable(d,{k:v['size'] for k,v in catalog.assets.items()},convert.validate_portable_profile,convert.validate_portable_dynamics)
                bad=copy.deepcopy(d);bad['filter']['ignored']=42;self.assertFalse(scope192(bad))
    def test_channel_extrema_public_import_and_closed_scope(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for kind in ('maximize','minimize'):
                for smudge in ('true','false'):
                    raw=kpp(engine='filter',resources='<param name="Filter/id">'+kind+'</param><param name="Filter/smudgeMode">'+smudge+'</param><filterconfig><param name="unused">42</param></filterconfig>')
                    path=root/(kind+smudge+'.kpp');path.write_bytes(raw)
                    catalog=Catalog(root/('out-'+kind+smudge));convert_krita(path,catalog)
                    self.assertEqual(catalog.skipped,[])
                    d=catalog.brushes[0]['descriptor'];self.assertTrue(scope192(d));self.assertEqual(d['filter']['kind'],kind)
                    import convert
                    validate_filter192_portable(d,{k:v['size'] for k,v in catalog.assets.items()},convert.validate_portable_profile,convert.validate_portable_dynamics)
                    self.assertTrue(any(x['feature']=='channelExtremaFilter' and x['status']=='approximate' for x in catalog.brushes[0]['compatibility']))
                    bad=copy.deepcopy(d);bad['filter']['unused']=42;self.assertFalse(scope192(bad))
    def test_native_filter192_root_configuration_is_authoritative(self):
        choices=[('colorbalance','<param name="cyan_red_shadows">60</param>'),('hsvadjustment','<param name="type">0</param><param name="s">50</param><param name="compatibilityMode">false</param>'),('noise','<param name="seedThreshold">1</param><param name="seedRed">2</param><param name="seedGreen">3</param><param name="seedBlue">4</param>')]
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for kind,fields in choices:
                nested='<param name="Filter/configuration"><![CDATA[<params>'+fields+'</params>]]></param>'
                for mode,config in [('nested',nested),('root',nested+'<filterconfig>'+fields+'</filterconfig>')]:
                    for bundle in (False,True):
                        with self.subTest(kind=kind,mode=mode,bundle=bundle):
                            raw=kpp(engine='filter',resources='<param name="Filter/id">'+kind+'</param>'+config)
                            stem=kind+mode+str(bundle);path=root/(stem+('.bundle' if bundle else '.kpp'))
                            if bundle:
                                with zipfile.ZipFile(path,'w') as z:z.writestr('paintoppresets/own.kpp',raw)
                            else:path.write_bytes(raw)
                            catalog=Catalog(root/('out-'+stem));convert_krita(path,catalog)
                            if mode=='nested' and kind=='hsvadjustment':
                                # c3914de25: an absent root config is the factory default (legacy HSL), not a rejection.
                                self.assertEqual(catalog.skipped,[]);f=catalog.brushes[0]['descriptor']['filter']
                                self.assertEqual((f['model'],f['saturation'],f['legacy']),(1,0,True));continue
                            self.assertEqual(catalog.skipped,[]);f=catalog.brushes[0]['descriptor']['filter']
                            if kind=='colorbalance':self.assertEqual(f['shadows'][0],0 if mode=='nested' else .6)
                            elif kind=='hsvadjustment':self.assertEqual((f['model'],f['saturation'],f['legacy']),(0,50,False))
                            elif mode=='root':self.assertEqual(f['seeds'],[1,2,3,4])
                            else:
                                self.assertEqual(len(f['seeds']),4)
                                self.assertTrue(any(x['feature']=='noiseMissingSeeds' and x['status']=='approximate' for x in catalog.brushes[0]['compatibility']))
    def test_point_filters_factory_fallback_in_public_kpp_and_bundle(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for kind,key,native_default,authored in [('desaturate','type',0,3),('posterize','steps',16,7)]:
                nested='<param name="Filter/configuration"><![CDATA[<params><param name="'+key+'">'+str(authored)+'</param></params>]]></param>'
                for label,config,expected in [('nested',nested,native_default),('root',nested+'<filterconfig><param name="'+key+'">'+str(authored)+'</param></filterconfig>',authored)]:
                    for mode in ('copy','multiply'):
                        for bundle in (False,True):
                            with self.subTest(kind=kind,label=label,mode=mode,bundle=bundle):
                                raw=kpp(engine='filter',mode=mode,resources='<param name="Filter/id">'+kind+'</param>'+config)
                                stem=kind+label+mode+str(bundle);path=root/(stem+('.bundle' if bundle else '.kpp'))
                                if bundle:
                                    with zipfile.ZipFile(path,'w') as z:z.writestr('paintoppresets/own.kpp',raw)
                                else:path.write_bytes(raw)
                                catalog=Catalog(root/('out-'+stem));convert_krita(path,catalog)
                                self.assertEqual(catalog.skipped,[]);self.assertEqual(catalog.brushes[0]['descriptor']['filter'][key],expected)
    def test_gaussian_factory_fallback_in_public_expanded_bundle(self):
        nested='<param name="Filter/configuration"><![CDATA[<params><param name="horizRadius">12</param><param name="vertRadius">13</param></params>]]></param>'
        root_config='<filterconfig><param name="horizRadius">2</param><param name="vertRadius">3</param></filterconfig>'
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for label,config,expected in [('nested',nested,(5,5)),('root',nested+root_config,(2,3))]:
                raw=kpp(engine='filter',mode='multiply',resources='<param name="Filter/id">gaussian blur</param><param name="Filter/smudgeMode">true</param>'+config)
                for bundle in (False,True):
                    with self.subTest(label=label,bundle=bundle):
                        path=root/(label+str(bundle)+('.bundle' if bundle else '.kpp'))
                        if bundle:
                            with zipfile.ZipFile(path,'w') as z:z.writestr('paintoppresets/own.kpp',raw)
                        else:path.write_bytes(raw)
                        catalog=Catalog(root/('out-'+label+str(bundle)));convert_krita(path,catalog)
                        self.assertEqual(catalog.skipped,[]);d=catalog.brushes[0]['descriptor'];self.assertTrue(scope192(d))
                        self.assertEqual((d['filter']['radiusX'],d['filter']['radiusY']),expected)
    def test_blur_without_root_filterconfig_uses_krita_factory_defaults(self):
        nested='<param name="Filter/configuration"><![CDATA[<params><param name="halfWidth">12</param><param name="halfHeight">12</param></params>]]></param>'
        explicit='<filterconfig><param name="halfWidth">10</param><param name="halfHeight">10</param><param name="strength">100</param></filterconfig>'
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            descriptors=[]
            for label,extra in (('nested',nested),('empty',''),('root',nested+explicit)):
                path=root/(label+'.kpp');path.write_bytes(kpp(engine='filter',resources='<param name="Filter/id">blur</param>'+extra))
                catalog=Catalog(root/('out-'+label));convert_krita(path,catalog)
                self.assertEqual(catalog.skipped,[])
                descriptors.append(catalog.brushes[0]['descriptor'])
            for d in descriptors[:2]:
                self.assertEqual((d['filter']['kind'],d['filter']['strength']),('nativeBlur',0))
                self.assertEqual((d['filter']['radiusX'],d['filter']['radiusY']),(5,5))
            self.assertEqual((descriptors[2]['filter']['kind'],descriptors[2]['filter']['strength']),('nativeBlur',100))
            self.assertEqual((descriptors[2]['filter']['radiusX'],descriptors[2]['filter']['radiusY']),(10,10))
            self.assertNotEqual(descriptors[0]['id'],descriptors[2]['id'])
    def test_rotated_rectangle_blur_with_unequal_radii(self):
        config = '<filterconfig><param name="halfWidth">13</param><param name="halfHeight">3</param><param name="shape">1</param><param name="strength">40</param><param name="rotate">-20</param></filterconfig>'
        with tempfile.TemporaryDirectory() as tmp:
            result = preset(kpp(resources='<param name="Filter/id">blur</param>'+config, engine='filter'),
                            'blur.kpp', Catalog(Path(tmp)/'native'), {})
            descriptor = result['descriptor']
            self.assertTrue(scope192(descriptor))
            f = descriptor['filter']
            self.assertEqual((f['kind'], f['shape'], f['radiusX'], f['radiusY'], f['strength'], f['angle']),
                             ('nativeBlur', 'rectangle', 13, 3, 40, 160))
            f['radiusX'] = 101
            self.assertFalse(scope192(descriptor))
    def test_painted_blur_geometry_from_krita_config(self):
        cases = (
            ('lens blur', {'irisShape': 'Triangle', 'irisRadius': 14, 'irisRotation': 37,
                           'halfWidth': 13, 'halfHeight': 10},
             dict(version=3, kind='lensBlur', sides=3, radius=14, angle=37, halfWidth=13, halfHeight=10)),
            ('motion blur', {'blurLength': 19, 'blurAngle': -25},
             dict(version=3, kind='motionBlur', length=19, angle=155)),
            ('motion blur', {}, dict(version=3, kind='motionBlur', length=5, angle=0)),
            ('lens blur', {'irisShape': 'Triangle', 'irisRadius': 14},
             dict(version=3, kind='lensBlur', sides=3, radius=14, angle=14, halfWidth=5, halfHeight=5)),
            ('motion blur', {'blurLength': '-19', 'blurAngle': 'invalid', 'unrelated': '1'},
             dict(version=3, kind='motionBlur', length=19, angle=0)),
            ('blur', {'halfWidth': '-1', 'strength': 'invalid', 'shape': '4294967297'},
             dict(version=3, kind='nativeBlur', radiusX=0, radiusY=5, strength=0, angle=0, shape='rectangle')),
        )
        with tempfile.TemporaryDirectory() as tmp:
            for index, (filter_id, params, expected) in enumerate(cases):
                values = ''.join(f'<param name="{name}">{value}</param>' for name, value in params.items())
                resources = f'<param name="Filter/id">{filter_id}</param><filterconfig>{values}</filterconfig>'
                result = preset(kpp(resources=resources, engine='filter'), 'blur.kpp',
                                Catalog(Path(tmp)/str(index)), {})
                self.assertTrue(scope192(result['descriptor']))
                self.assertEqual({key: result['descriptor']['filter'][key] for key in expected}, expected)

    def test_color_transform_parameters_and_missing_property_fallback(self):
        slope = '&lt;!DOCTYPE color&gt;&lt;color&gt;&lt;RGB r=".5" g=".25" b="1"/&gt;&lt;/color&gt;'
        cases = (
            ('asc-cdl', '', dict(kind='ascCDL', slope=[0]*3, offset=[255]*3, power=[0]*3)),
            ('asc-cdl', f'<param name="slope" type="color">{slope}</param>'
             '<param name="offset">#000000</param><param name="power">#ffffff</param>',
             dict(kind='ascCDL', slope=[128,64,255], offset=[0]*3, power=[255]*3)),
            ('asc-cdl', '<param name="slope" type="color">'
             '&lt;color&gt;&lt;Lab L="100" a="0" b="0"/&gt;&lt;/color&gt;</param>',
             dict(kind='ascCDL', slope=[255]*3, offset=[255]*3, power=[0]*3)),
            ('colortoalpha', '', dict(kind='colorToAlpha', target=[255]*3, threshold=1, targetVisible=True)),
            ('colortoalpha', '<param name="targetcolor">#176cab</param><param name="threshold">100</param>',
             dict(kind='colorToAlpha', target=[23,108,171], threshold=100, targetVisible=True)),
        )
        with tempfile.TemporaryDirectory() as tmp:
            for index, (filter_id, params, expected) in enumerate(cases):
                resources = f'<param name="Filter/id">{filter_id}</param><filterconfig>{params}</filterconfig>'
                result = preset(kpp(resources=resources, engine='filter'), 'filter.kpp',
                                Catalog(Path(tmp)/str(index)), {})
                self.assertTrue(scope192(result['descriptor']))
                actual = result['descriptor']['filter']
                self.assertEqual({key: actual[key] for key in expected}, expected)

    def test_default_gray_law(self):
        image=Image.new('RGBA',(4,1));image.putdata([(255,0,0,255),(0,255,0,255),(0,0,255,255),(255,255,255,128)])
        self.assertEqual(image_coverage192(image).tobytes(),bytes([127,220,76,128]))
    def test_genuine_whole_library_and_portable(self):
        with tempfile.TemporaryDirectory()as tmp:
            root=Path(tmp);catalog=Catalog(root/'native')
            for label,data in fixtures192():
                path=root/(label+'.kpp');path.write_bytes(data);convert_krita(path,catalog,{})
            self.assertEqual(catalog.skipped,[])
            self.assertEqual(len(catalog.brushes),len(fixtures192()))
            self.assertEqual({(b['descriptor']['filter']['kind'],b['descriptor']['filter']['smudgeMode'])for b in catalog.brushes},{(kind,mode)for kind in('invert','desaturate','posterize','gaussian','unsharp')for mode in(False,True)})
            for b in catalog.brushes:self.assertTrue(scope192(b['descriptor']),b['name'])
            env={'library':catalog.write(),'assets':{aid:base64.b64encode((catalog.output/a['file']).read_bytes()).decode()for aid,a in catalog.assets.items()}}
            path=root/'native.grafetto-brushes.json';path.write_text(json.dumps(env));out=Catalog(root/'portable');convert.portable_bundle(path,out);self.assertEqual(out.brushes,catalog.brushes)
            for mutation in('rgb','dual','flow','policy','source','composite','opacity','foreign'):
                bad=copy.deepcopy(env);d=bad['library']['brushes'][0]['descriptor']
                if mutation=='rgb':d['tip']['color']={}
                elif mutation=='dual':d['behavior']['dual']={}
                elif mutation=='flow':d['flow']=.5
                elif mutation=='opacity':d['opacityByPressure']=[[0,0],[1,1]]
                elif mutation=='foreign':d['foreign']=True
                else:d['filter'][{'policy':'maskPolicy','source':'sourcePolicy','composite':'composite'}[mutation]]='wrong'
                path.write_text(json.dumps(bad))
                with self.subTest(mutation=mutation),self.assertRaises(ValueError):convert.portable_bundle(path,Catalog(root/mutation))
    def test_blur_radius_and_scope(self):
        config='<filterconfig><param name="halfWidth">41</param><param name="halfHeight">41</param><param name="shape">0</param><param name="strength">0</param><param name="rotate">0</param></filterconfig>'
        with tempfile.TemporaryDirectory() as tmp:
            def read(value):return preset(kpp(resources='<param name="Filter/id">blur</param>'+value,engine='filter'),'blur.kpp',Catalog(Path(tmp)/str(len(value))),{})
            result=read(config);d=result['descriptor'];self.assertTrue(scope192(d));self.assertEqual(d['filter']['radiusX'],41);self.assertTrue(any(x['feature']=='nativeBlurFilter' and x['status']=='approximate' for x in result['compatibility']))
            for bad in (config.replace('>41<','>101<'),config.replace('name="strength">0','name="strength">101')):
                with self.assertRaises(ValueError):read(bad)
    def test_noise_seeds_and_bounds(self):
        config='<filterconfig><param name="level">50</param><param name="opacity">50</param><param name="seedThreshold">1</param><param name="seedRed">2</param><param name="seedGreen">3</param><param name="seedBlue">4</param></filterconfig>'
        with tempfile.TemporaryDirectory() as tmp:
            def read(value):return preset(kpp(resources='<param name="Filter/id">noise</param>'+value,engine='filter'),'noise.kpp',Catalog(Path(tmp)/str(len(value))),{})
            result=read(config);d=result['descriptor'];self.assertTrue(scope192(d));self.assertEqual(d['filter']['seeds'],[1,2,3,4]);self.assertTrue(any(x['feature']=='noiseFilter' and x['status']=='approximate' for x in result['compatibility']))
            for bad in (config.replace('>50<','>101<'),config.replace('seedRed','unknownSeed')):
                with self.assertRaises(ValueError):read(bad)
    def test_noise_missing_seeds_are_captured_and_reproducible(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);raw=kpp(resources='<param name="Filter/id">noise</param><filterconfig><param name="seedRed">42</param></filterconfig>',engine='filter')
            records=[]
            for i in range(2):
                path=root/(str(i)+'.kpp');path.write_bytes(raw);catalog=Catalog(root/('out'+str(i)));convert_krita(path,catalog)
                self.assertEqual(catalog.skipped,[]);records.append(catalog.brushes[0])
            self.assertEqual(records[0]['descriptor'],records[1]['descriptor'])
            f=records[0]['descriptor']['filter'];self.assertEqual(f['seeds'][1],42);self.assertTrue(scope192(records[0]['descriptor']))
            self.assertTrue(any(n['feature']=='noiseMissingSeeds' and n['status']=='approximate' for n in records[0]['compatibility']))
            self.assertEqual(f['seeds'],[None,42,None,None]);self.assertEqual(f['version'],280)
    def test_hsv_defaults_and_authored_yuv_adjustment(self):
        with tempfile.TemporaryDirectory() as tmp:
            def read(params):
                config = '<filterconfig>' + params + '</filterconfig>' if params else ''
                raw = kpp(resources='<param name="Filter/id">hsvadjustment</param>'+config, engine='filter')
                return preset(raw, 'hsv.kpp', Catalog(Path(tmp)/str(len(params))), {})['descriptor']

            default = read('')
            self.assertTrue(scope192(default))
            self.assertEqual((default['filter']['kind'], default['filter']['model'], default['filter']['legacy']),
                             ('hsvAdjustment', 1, True))
            authored = read('<param name="type">4</param><param name="h">-75</param><param name="s">50</param>'
                            '<param name="v">25</param><param name="compatibilityMode">false</param>')
            self.assertTrue(scope192(authored))
            f = authored['filter']
            self.assertEqual((f['model'], f['hue'], f['saturation'], f['value'], f['colorize'], f['legacy']),
                             (4, -75, 50, 25, False, False))
            with self.assertRaises(ValueError):
                read('<param name="type">4</param><param name="h">-101</param>')
    def test_color_balance_preserves_native_channels_and_is_bounded(self):
        config='<filterconfig version="0"><param name="cyan_red_shadows">-60</param><param name="magenta_green_highlights">60</param><param name="preserve_luminosity">false</param></filterconfig>'
        extra='<param name="Filter/id">colorbalance</param>'+config
        with tempfile.TemporaryDirectory() as tmp:
            c=Catalog(Path(tmp)/'ok');result=preset(kpp(resources=extra,engine='filter'),'authored.kpp',c,{})
            d=result['descriptor'];self.assertTrue(scope192(d));f=d['filter']
            self.assertEqual(f['kind'],'colorBalance');self.assertEqual(f['shadows'],[-.6,0,0]);self.assertEqual(f['highlights'],[0,.6,0]);self.assertFalse(f['preserveLuminosity'])
            validate_filter192_portable(d,{k:v['size']for k,v in c.assets.items()},convert.validate_portable_profile,convert.validate_portable_dynamics)
            for bad_config in (config.replace('-60','-101'),config.replace('false','maybe')):
                with self.assertRaises(ValueError):preset(kpp(resources='<param name="Filter/id">colorbalance</param>'+bad_config,engine='filter'),'bad.kpp',Catalog(Path(tmp)/('bad'+str(len(bad_config)))),{})
    def test_color_balance_ignores_krita_factory_typo_fields(self):
        with tempfile.TemporaryDirectory() as tmp:
            def read(fields):
                config='<filterconfig>'+''.join('<param name="'+k+'">'+v+'</param>' for k,v in fields)+'</filterconfig>'
                return preset(kpp(resources='<param name="Filter/id">colorbalance</param>'+config,engine='filter'),'balance.kpp',Catalog(Path(tmp)/str(len(fields))),{})['descriptor']['filter']
            ignored=[(axis+'_'+tone,'37') for tone in ('shadows','midtones','highlights') for axis in ('yellow_green','magenta_blue')]
            active=[('cyan_red_shadows','-60'),('magenta_green_shadows','40'),('yellow_blue_highlights','25'),('preserve_luminosity','false')]
            self.assertEqual(read(ignored),read([]))
            self.assertEqual(read(ignored+active),read(active))
            f=read(ignored+active)
            self.assertEqual(f['shadows'],[-.6,.4,0]);self.assertEqual(f['highlights'],[0,0,.25]);self.assertFalse(f['preserveLuminosity'])
            with self.assertRaisesRegex(ValueError,'Unknown Color Balance setting'):
                read(ignored+[('yellow_green_unknown','0')])

    def test_native_filterconfig_retains_authored_unsharp_parameters(self):
        definition='<Brush type="auto_brush" randomness=".6"><MaskGenerator type="circle" ratio="1" diameter="16" id="soft" softness_curve="0,1;1,0;" antialiasEdges="0"/></Brush>'
        extra='<param name="Filter/id">unsharp</param><filterconfig version="1"><param name="amount">2</param><param name="halfSize">4</param><param name="lightnessOnly">true</param><param name="threshold">0</param></filterconfig>'
        with tempfile.TemporaryDirectory() as tmp:
            result=preset(kpp(definition,extra,engine='filter'),'authored.kpp',Catalog(Path(tmp)),{})
        f=result['descriptor']['filter'];self.assertTrue(scope192(result['descriptor']))
        self.assertEqual((f['radiusX'],f['radiusY'],f['amount'],f['threshold']),(4,4,2,0))
    def test_randomized_auto_tip_uses_native_filter_scope(self):
        definition='<Brush type="auto_brush" randomness=".6" density="1"><MaskGenerator type="circle" ratio="1" diameter="16" id="soft" softness_curve="0,1;1,0;" antialiasEdges="0"/></Brush>'
        extra='<param name="Filter/id">unsharp</param><param name="Filter/smudgeMode">false</param>'
        with tempfile.TemporaryDirectory() as tmp:
            result=preset(kpp(definition,extra,engine='filter'),'random.kpp',Catalog(Path(tmp)),{})
        self.assertEqual(result['descriptor']['version'],192)
        self.assertTrue(scope192(result['descriptor']))
        self.assertEqual(result['descriptor']['tip']['autoNoise']['randomness'],.6)
    def test_ignored_native_pixel_settings(self):
        label,data=fixtures192()[0]
        from krita_import import xml
        from native_mask190 import png_preset
        image=Image.open(io.BytesIO(data));root=xml(image.info['preset'])
        import xml.etree.ElementTree as ET
        for key,value in {'PressureFlow':'true','FlowValue':'.2','PressureOpacity':'true','PressureScatter':'true','MaskingBrush/Enabled':'true'}.items():ET.SubElement(root,'param',name=key).text=value
        with tempfile.TemporaryDirectory()as tmp:
            d=preset(png_preset(root),'ignored.kpp',Catalog(Path(tmp)),{})['descriptor']
            self.assertTrue(scope192(d));self.assertEqual(d['flow'],1);self.assertNotIn('scatter',d);self.assertNotIn('dual',d['behavior'])
    def test_all_scalar_texture_modes_and_fallback(self):
        from native_mask190 import png_preset
        from krita_import import xml
        source=dict(fixtures192())['texture-12'];image=Image.open(io.BytesIO(source));root=xml(image.info['preset'])
        mode_node=next(n for n in root.findall('param')if n.get('name')=='Texture/Pattern/TexturingMode')
        expected={0:'multiply',1:'subtract',2:'subtract',3:'subtract',4:'darken',5:'overlay',6:'colorDodge',7:'colorBurn',8:'linearDodge',9:'linearBurn',10:'hardMixPhotoshop',11:'hardMixSofterPhotoshop',12:'height',13:'linearHeight',14:'heightPhotoshop',15:'linearHeightPhotoshop'}
        with tempfile.TemporaryDirectory()as tmp:
            for mode,application in expected.items():
                mode_node.text=str(mode)
                with self.subTest(mode=mode):
                    d=preset(png_preset(root),'scalar.kpp',Catalog(Path(tmp)/str(mode)),{})['descriptor'];self.assertTrue(scope192(d));self.assertEqual(d['texture']['application']['mode'],application);self.assertNotIn('eraseId',d['texture']);self.assertNotIn('material',d['texture'])
    def test_static_image_CAS_is_gray_not_alpha_or_inverse(self):
        with tempfile.TemporaryDirectory()as tmp:
            c=Catalog(Path(tmp));d=preset(fixtures192()[5][1],'image.kpp',c,{})['descriptor'];a=c.assets[d['tip']['mask']]
            self.assertEqual((c.output/a['file']).read_bytes(),bytes([64,110,76,64]));self.assertEqual(d['tip']['imageSampling']['sourceRect'],{'x':0,'y':0,'width':2,'height':2});self.assertNotIn('color',d['tip'])
    def test_all_auto_profiles_spikes_noise_and_soft_AA(self):
        with tempfile.TemporaryDirectory()as tmp:
            for profile in('default','gauss','soft'):
                for shape in('circle','rect'):
                    definition='<Brush type="auto_brush" spacing=".1" density=".7" randomness=".3"><MaskGenerator diameter="16" type="'+shape+'" ratio=".6" hfade=".4" vfade=".7" id="'+profile+'" spikes="5" antialiasEdges="1" softness_curve="0,0;1,1"/></Brush>'
                    with self.subTest(profile=profile,shape=shape):
                        c=Catalog(Path(tmp)/(profile+shape));data=kpp(definition,'<param name="Filter/id">invert</param><param name="Filter/smudgeMode">true</param>',engine='filter',mode='copy');d=preset(data,'form.kpp',c,{})['descriptor']
                        self.assertTrue(scope192(d));self.assertEqual(d['tip']['autoShape']['spikes'],5);self.assertEqual(d['tip']['autoNoise']['density'],.7)
                        if profile=='soft'and shape=='circle':self.assertIs(d['tip']['profile']['antialias'],True)
                        from filter_mask192 import validate_filter192_portable
                        validate_filter192_portable(d,{a:v['size']for a,v in c.assets.items()},convert.validate_portable_profile,convert.validate_portable_dynamics)

    def test_native_dimensions_and_fan_mirror_opacity(self):
        from krita_import import xml
        from native_mask190 import png_preset
        import xml.etree.ElementTree as ET
        root=xml(Image.open(io.BytesIO(fixtures192()[6][1])).info['preset'])
        resource=next(root.iter('resource'));raw=base64.b64decode(resource.text);header,body=raw.split(b'\n',2)[1:]
        resource.text=base64.b64encode(b'Own Filter192\n4 ncells:4 dim:2 rank0:2 sel0:angular rank1:2 sel1:pressure\n'+body+body).decode()
        flags={'OpacityValue':'.6','PressureRotation':'true','RotationSensor':'<params id="drawingangle" fanCornersEnabled="1" fanCornersStep="30"/>','PressureMirror':'true','HorizontalMirrorEnabled':'true','VerticalMirrorEnabled':'true'}
        for key,value in flags.items():ET.SubElement(root,'param',name=key).text=value
        with tempfile.TemporaryDirectory()as tmp:
            c=Catalog(Path(tmp));d=preset(png_preset(root),'dimensions.kpp',c,{})['descriptor'];self.assertTrue(scope192(d));self.assertEqual(d['tip']['animation']['mode'],'dimensions');self.assertEqual(d['opacity'],.6);self.assertIn('strokeInput',d['behavior']);self.assertIn('mirror',d['behavior'])
            from filter_mask192 import validate_filter192_portable
            validate_filter192_portable(d,{a:v['size']for a,v in c.assets.items()},convert.validate_portable_profile,convert.validate_portable_dynamics)

    def test_native_rgb_composites_reach_filter_descriptor(self):
        for native_id, mode in (('soft_light', 'softLightPhotoshop'),
                                ('soft_light_svg', 'softLight'),
                                ('grain_merge', 'grainMerge')):
            with self.subTest(native_id=native_id), tempfile.TemporaryDirectory() as tmp:
                raw = kpp(engine='filter', mode=native_id,
                          resources='<param name="Filter/id">invert</param>')
                result = preset(raw, 'rgb.kpp', Catalog(Path(tmp)), {})
                self.assertEqual(result['descriptor']['filter']['composite'], mode)

    def test_all_canonical_composites_match_shared(self):
        import re
        from filter_mask192 import COMPOSITES,validate_filter192_portable
        shared=(Path(__file__).resolve().parents[2]/'packages/shared/src/brushBehavior.ts').read_text()
        bank=re.search(r"BRUSH_BLEND_MODES: readonly BrushBlendMode\[\] = \[(.*?)\]",shared).group(1)
        modes=re.findall(r"'([^']+)'",bank)
        from pixel_binary import BINARY_MODES
        rgb = (Path(__file__).resolve().parents[2]/'packages/shared/src/brushRgbComposite.ts').read_text()
        rgb_bank = rgb.split('const rgbCodes = {', 1)[1].split('} as const', 1)[0]
        rgb_modes = re.findall(r'^  (\w+): \d+,$', rgb_bank, flags=re.MULTILINE)
        shared_root = Path(__file__).resolve().parents[2] / 'packages/shared/src'
        filter_source = (shared_root / 'brushFilterMask192.ts').read_text()
        modulo_source = (shared_root / 'brushPixelModulo.ts').read_text()
        extended_bank = filter_source.split('const FILTER_EXTENDED_MODES = [', 1)[1].split('] as const', 1)[0]
        modulo_bank = modulo_source.split('const PIXEL_MODULO_MODES = [', 1)[1].split('] as const', 1)[0]
        additional_modes = re.findall(r"'([^']+)'", extended_bank + modulo_bank)
        self.assertEqual(set(COMPOSITES), {'copy', 'erase', 'dissolve', *modes, *rgb_modes, *BINARY_MODES, *additional_modes})
        with tempfile.TemporaryDirectory()as tmp:
            c=Catalog(Path(tmp));d=preset(fixtures192()[0][1],'mode.kpp',c,{})['descriptor']
            for mode in COMPOSITES:
                d['filter']['composite']=mode
                validate_filter192_portable(d,{a:v['size']for a,v in c.assets.items()},convert.validate_portable_profile,convert.validate_portable_dynamics)
