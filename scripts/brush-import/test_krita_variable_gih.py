"""Authored native KPP/GBR/GIH bytes, no borrowed artwork or lower descriptor mutation."""
import base64,copy,importlib.util,json,struct,tempfile,unittest
from pathlib import Path
import convert
from krita_import import convert_krita
from test_krita import kpp

ROOT=Path(__file__).resolve().parents[0]
ACTUAL=ROOT/'krita_import.py'

def frame(width,height,values,channels=1,spacing=25):
    payload=bytes(values)
    if len(payload)!=width*height*channels:raise ValueError('Authored GBR payload length')
    return struct.pack('>7I',29,2,width,height,channels,0x47494d50,spacing)+b'\0'+payload

def pipe(frames,mode='incremental',declared=None):
    count=len(frames)if declared is None else declared
    return ('Authored unequal\n%d dim:1 ncells:%d rank0:%d sel0:%s\n'%(count,count,count,mode)).encode()+b''.join(frames)

def rgba(w,h):
    return bytes(v for y in range(h)for x in range(w)for v in(20+x,40+y,200-x,64+(x+y)%4*50))

class VariableGihTests(unittest.TestCase):
 def test_random_rank_larger_than_frame_count_wraps_before_selection(self):
    from krita_import import gih
    originals=[frame(2,2,[value]*4) for value in (10,20,30)]
    data=pipe(originals,'random').replace(b'rank0:3',b'rank0:5')
    result=gih(data);self.assertEqual(result['declaredCount'],3);self.assertEqual(result['decodedCount'],3)
    self.assertEqual([image.getpixel((0,0)) for image in result['frames']],[10,10,10,10,10])
    five=originals+[frame(2,2,[40]*4),frame(2,2,[50]*4)]
    result=gih(pipe(five,'incremental').replace(b'rank0:5',b'rank0:3'))
    self.assertEqual([image.getpixel((0,0)) for image in result['frames']],[10,20,30])
    with tempfile.TemporaryDirectory() as tmp:
      c,_=self.imported(tmp,data);self.assertEqual(c.skipped,[])
      frames=c.brushes[0]['descriptor']['tip']['animation']['frames'];self.assertEqual(len(frames),5)
      self.assertTrue(all(frame==frames[0] for frame in frames))
      path,_=self.bundle(c,tmp);roundtrip=convert.Catalog(Path(tmp)/'roundtrip');convert.portable_bundle(path,roundtrip)
      self.assertEqual(roundtrip.brushes,c.brushes)
 def imported(self,tmp,data,*,engine='paintbrush',application=0,extra='',scale=2):
    path=Path(tmp)/'Own.kpp';path.write_bytes(kpp('<Brush type="gbr_brush" filename="own.gih" brushApplication="%d" scale="%s" ratio=".5" spacing=".2"/>'%(application,scale),resources=extra,engine=engine))
    c=convert.Catalog(Path(tmp)/'out');convert_krita(path,c,{'own.gih':data});return c,path
 def source_bytes(self,c,aid,w,h):
    asset=c.assets[aid];side=asset['size'];raw=(c.output/asset['file']).read_bytes();x=(side-w)//2;y=(side-h)//2
    return bytes(raw[(row+y)*side+x+col]for row in range(h)for col in range(w))
 def bundle(self,c,tmp):
    library=c.write();data={'library':library,'assets':{aid:base64.b64encode((c.output/a['file']).read_bytes()).decode()for aid,a in c.assets.items()}}
    p=Path(tmp)/'own.grafetto-brushes.json';p.write_text(json.dumps(data));return p,data
 def test_l_frames_keep_original_bytes_first_metrics_and_each_own_asset_side(self):
    with tempfile.TemporaryDirectory()as tmp:
      first=bytes(range(8));second=bytes(range(48));c,_=self.imported(tmp,pipe([frame(4,2,first),frame(8,6,second)]))
      self.assertEqual(c.skipped,[]);b=c.brushes[0];d=b['descriptor'];t=d['tip'];g=t['animation']['geometry']
      self.assertEqual(d['version'],86)
      # a2904f349: legacy predefined tips get both native scale doublings (first frame 4 * scale 2 * 4).
      self.assertEqual(b['sourceDefaults']['sizePx'],32)
      self.assertEqual(d['behavior']['spacing']['axisScale'],{'x':1,'y':.5});self.assertEqual(t['aspect'],2)
      self.assertEqual([(r['sourceWidth'],r['sourceHeight'])for r in g['frames']],[(4,2),(8,6)])
      self.assertEqual([c.assets[aid]['size']for aid in t['animation']['frames']],[4,8])
      self.assertEqual(self.source_bytes(c,t['animation']['frames'][0],4,2),first)
      self.assertEqual(self.source_bytes(c,t['animation']['frames'][1],8,6),second)
      self.assertNotIn('color',t);self.assertNotIn('imageSampling',t)
 def test_rgba_original_planes_use_their_frame_bounds_not_first_frame_bounds(self):
    with tempfile.TemporaryDirectory()as tmp:
      first=rgba(4,2);second=rgba(8,5);c,_=self.imported(tmp,pipe([frame(4,2,first,4),frame(8,5,second,4)]),application=1)
      self.assertEqual(c.skipped,[]);t=c.brushes[0]['descriptor']['tip'];g=t['animation']['geometry'];self.assertEqual(c.brushes[0]['descriptor']['version'],86)
      self.assertEqual(g['frames'][1]['maskBounds'],{'x':.25,'y':.21875,'width':.5,'height':.5})
      for index,(w,h,raw)in enumerate([(4,2,first),(8,5,second)]):
        self.assertEqual(self.source_bytes(c,t['animation']['frames'][index],w,h),raw[3::4])
        for channel,aid in enumerate(t['color']['frames'][index]):self.assertEqual(self.source_bytes(c,aid,w,h),raw[channel::4])
      self.assertNotEqual(g['frames'][0]['maskBounds'],g['frames'][1]['maskBounds'])
 def test_texture_identity_can_alias_while_original_frame_geometry_differs(self):
    with tempfile.TemporaryDirectory()as tmp:
      a=bytearray(4*2*4);a[(1*4+1)*4+3]=128
      b=bytearray(4*4*4);b[(2*4+1)*4+3]=128
      c,_=self.imported(tmp,pipe([frame(4,2,a,4),frame(4,4,b,4)]),application=1)
      self.assertEqual(c.skipped,[]);t=c.brushes[0]['descriptor']['tip']
      self.assertEqual(t['animation']['frames'][0],t['animation']['frames'][1]);self.assertEqual(t['color']['frames'][0],t['color']['frames'][1])
      self.assertEqual([r['sourceHeight']for r in t['animation']['geometry']['frames']],[2,4])
 def test_random_and_exact_eof_short_pipe_keep_actual_frame_order(self):
    with tempfile.TemporaryDirectory()as tmp:
      c,_=self.imported(tmp,pipe([frame(2,2,[64]*4),frame(4,2,[192]*8)],mode='random',declared=3))
      self.assertEqual(c.skipped,[]);t=c.brushes[0]['descriptor']['tip'];self.assertEqual(t['animation']['mode'],'random')
      # 26c0abf15: the declared rank keeps its slots; each wraps modulo the decoded frames.
      self.assertEqual([(r['sourceWidth'],r['sourceHeight'])for r in t['animation']['geometry']['frames']],[(2,2),(4,2),(2,2)])
      self.assertEqual(t['animation']['frames'][0],t['animation']['frames'][2]);self.assertNotEqual(t['animation']['frames'][0],t['animation']['frames'][1])
      self.assertTrue(any(n['feature']=='gihFrameCount'for n in c.brushes[0]['compatibility']))
 def test_oversized_and_unpaddable_originals_are_rejected_instead_of_resized(self):
    for w in [2048,2049]:
      with self.subTest(w=w),tempfile.TemporaryDirectory()as tmp:
        c,_=self.imported(tmp,pipe([frame(2,2,[255]*4),frame(w,1,[128]*w)]));self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
        self.assertRegex(c.skipped[0]['reasons'][0],'2048|padding')
 def test_incremental_unequal_lightness_preserves_paired_originals(self):
    with tempfile.TemporaryDirectory() as tmp:
      originals=[(2,2,rgba(2,2)),(4,2,rgba(4,2))]
      c,_=self.imported(tmp,pipe([frame(w,h,raw,4) for w,h,raw in originals]),application=2)
      self.assertEqual(c.skipped,[])
      d=c.brushes[0]['descriptor'];self.assertGreaterEqual(d['version'],124)
      t=d['tip'];a=t['animation'];self.assertEqual(a['mode'],'incremental')
      self.assertEqual([(row['sourceWidth'],row['sourceHeight']) for row in a['geometry']['frames']],[(2,2),(4,2)])
      for i,(w,h,raw) in enumerate(originals):
        self.assertEqual(self.source_bytes(c,a['frames'][i],w,h),raw[3::4])
        self.assertEqual(c.assets[a['frames'][i]]['size'],c.assets[t['material']['grayFrames'][i]]['size'])
      path,_=self.bundle(c,tmp);out=convert.Catalog(Path(tmp)/'roundtrip');convert.portable_bundle(path,out)
      self.assertEqual(out.brushes,c.brushes);self.assertEqual(out.assets,c.assets)
 def test_unequal_rgba_color_smudge193_preserves_geometry_assets_and_portable(self):
    originals=[(2,2,rgba(2,2)),(4,2,rgba(4,2))]
    with tempfile.TemporaryDirectory() as tmp:
      data=pipe([frame(w,h,raw,4) for w,h,raw in originals]);c,_=self.imported(tmp,data,engine='colorsmudge',application=1);self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertEqual(d['version'],193);self.assertEqual(d['mixer']['algorithm'],'krita-stamp');t=d['tip'];self.assertEqual([(g['sourceWidth'],g['sourceHeight'])for g in t['animation']['geometry']['frames']],[(2,2),(4,2)])
      for i,(w,h,raw) in enumerate(originals):
        self.assertEqual(self.source_bytes(c,t['animation']['frames'][i],w,h),raw[3::4])
        for channel,aid in enumerate(t['color']['frames'][i]):self.assertEqual(self.source_bytes(c,aid,w,h),raw[channel::4])
      path,env=self.bundle(c,tmp);out=convert.Catalog(Path(tmp)/'roundtrip');convert.portable_bundle(path,out);self.assertEqual(out.brushes,c.brushes);self.assertEqual(out.assets,c.assets)
      bad=copy.deepcopy(env);bad['library']['brushes'][0]['descriptor']['tip']['animation']['geometry']['frames'].pop();path.write_text(json.dumps(bad));out=convert.Catalog(Path(tmp)/'bad')
      with self.assertRaises(ValueError):convert.portable_bundle(path,out)
      self.assertEqual(out.brushes,[]);self.assertEqual(out.assets,{});self.assertEqual(list(out.output.iterdir()),[])
 def test_indexed_gbr_in_smudge_image_stamp_uses_native_gray(self):
    with tempfile.TemporaryDirectory() as tmp:
      coverage = bytes((0, 64, 128, 255))
      data = pipe([frame(2, 2, coverage), frame(4, 2, rgba(4, 2), 4)])
      c, _ = self.imported(tmp, data, engine='colorsmudge', application=1)
      self.assertEqual(c.skipped, [])
      tip = c.brushes[0]['descriptor']['tip']
      self.assertEqual(self.source_bytes(c, tip['animation']['frames'][0], 2, 2), bytes([255] * 4))
      for plane in tip['color']['frames'][0]:
        self.assertEqual(self.source_bytes(c, plane, 2, 2), bytes(255 - v for v in coverage))
      path, _ = self.bundle(c, tmp)
      out = convert.Catalog(Path(tmp)/'roundtrip')
      convert.portable_bundle(path, out)
      self.assertEqual(out.brushes, c.brushes)

 def test_tangent_build_up_uses_selected_image_stamp_instead_of_normal(self):
    with tempfile.TemporaryDirectory() as tmp:
      coverage = bytes((0, 64, 128, 255))
      data = pipe([frame(2, 2, coverage), frame(4, 2, rgba(4, 2), 4)])
      c, _ = self.imported(tmp, data, engine='tangentnormal', application=1,
                           extra='<param name="PaintOpAction">1</param><param name="FlowValue">0</param>')
      self.assertEqual(c.skipped, [])
      brush = c.brushes[0]
      d = brush['descriptor']
      self.assertNotIn('tangentNormal', d)
      self.assertEqual(d['flow'], 1)
      tip = d['tip']
      self.assertEqual(tip['animation']['mode'], 'incremental')
      for plane in tip['color']['frames'][0]:
        self.assertEqual(self.source_bytes(c, plane, 2, 2), bytes(255 - v for v in coverage))
      self.assertIn('tangentColorGih', {note['feature'] for note in brush['compatibility']})

 def test_tangent_image_stamp_wash_retains_selected_frame_rgb(self):
    with tempfile.TemporaryDirectory() as tmp:
      coverage = bytes((0, 64, 128, 255))
      original = rgba(2, 2)
      data = pipe([frame(2, 2, coverage), frame(2, 2, original, 4)])
      c, _ = self.imported(tmp, data, engine='tangentnormal', application=1,
                           extra='<param name="PaintOpAction">2</param>')
      self.assertEqual(c.skipped, [])
      d = c.brushes[0]['descriptor']
      self.assertEqual(d['tangentNormal']['alphaDarken'], 'creamy')
      self.assertEqual(d['behavior']['rendering']['accumulation'], 'alphaDarken')
      tip = d['tip']
      selected = tip['animation']['frames'][1]
      self.assertEqual(self.source_bytes(c, selected, 2, 2), original[3::4])
      for channel, plane in enumerate(tip['color']['frames'][1]):
        self.assertEqual(self.source_bytes(c, plane, 2, 2), original[channel::4])
      path, _ = self.bundle(c, tmp)
      out = convert.Catalog(Path(tmp)/'roundtrip')
      convert.portable_bundle(path, out)
      self.assertEqual(out.brushes, c.brushes)

 def test_pixel_gradient_wash_preserves_unequal_paired_frames(self):
    with tempfile.TemporaryDirectory() as tmp:
      coverage = bytes((0, 64, 128, 255))
      original = rgba(4, 2)
      data = pipe([frame(2, 2, coverage), frame(4, 2, original, 4)])
      c, _ = self.imported(tmp, data, application=3,
                           extra='<param name="PaintOpAction">2</param>')
      self.assertEqual(c.skipped, [])
      d = c.brushes[0]['descriptor']
      self.assertEqual(d['behavior']['rendering']['accumulation'], 'alphaDarken')
      tip = d['tip']
      animation = tip['animation']
      self.assertEqual(animation['geometry']['frames'][1]['sourceWidth'], 4)
      self.assertEqual(self.source_bytes(c, animation['frames'][1], 4, 2), original[3::4])
      gray = tip['color']['gradient']
      self.assertEqual(self.source_bytes(c, gray['grayFrames'][0], 2, 2), bytes(255 - v for v in coverage))
      path, _ = self.bundle(c, tmp)
      out = convert.Catalog(Path(tmp)/'roundtrip')
      convert.portable_bundle(path, out)
      self.assertEqual(out.brushes, c.brushes)

 def test_tangent_gradient_wash_retains_selected_frame_alpha_and_gray(self):
    with tempfile.TemporaryDirectory() as tmp:
      coverage = bytes((0, 64, 128, 255))
      data = pipe([frame(2, 2, coverage), frame(2, 2, rgba(2, 2), 4)])
      c, _ = self.imported(tmp, data, engine='tangentnormal', application=3,
                           extra='<param name="PaintOpAction">2</param>')
      self.assertEqual(c.skipped, [])
      d = c.brushes[0]['descriptor']
      self.assertEqual(d['tangentNormal']['alphaDarken'], 'creamy')
      tip = d['tip']
      gray = tip['color']['gradient']
      self.assertEqual(gray['sampling'], 'filteredGray-v1')
      self.assertEqual(self.source_bytes(c, tip['animation']['frames'][0], 2, 2), b'\xff' * 4)
      self.assertEqual(self.source_bytes(c, gray['grayFrames'][0], 2, 2), bytes(255 - v for v in coverage))
      path, _ = self.bundle(c, tmp)
      out = convert.Catalog(Path(tmp)/'roundtrip')
      convert.portable_bundle(path, out)
      self.assertEqual(out.brushes, c.brushes)

 def test_tangent_build_up_maps_lightness_to_the_generated_normal(self):
    with tempfile.TemporaryDirectory() as tmp:
      coverage = bytes((0, 64, 128, 255))
      original = rgba(2, 2)
      data = pipe([frame(2, 2, coverage), frame(2, 2, original, 4)])
      c, _ = self.imported(tmp, data, engine='tangentnormal', application=2,
                           extra='<param name="PaintOpAction">1</param>'
                                 '<param name="Tangent/directionType">1</param>'
                                 '<param name="Tangent/swizzleRed">1</param>')
      self.assertEqual(c.skipped, [])
      d = c.brushes[0]['descriptor']
      self.assertEqual(d['tangentNormal']['direction'], 'direction')
      self.assertEqual(d['tangentNormal']['channels'], [1, 2, 4])
      tip = d['tip']
      self.assertEqual(tip['material']['strength'], 1)
      self.assertEqual(tip['animation']['mode'], 'incremental')
      alpha = tip['animation']['frames']
      self.assertEqual(self.source_bytes(c, alpha[0], 2, 2), bytes([255] * 4))
      self.assertEqual(self.source_bytes(c, alpha[1], 2, 2), original[3::4])
      self.assertEqual(self.source_bytes(c, tip['material']['grayFrames'][0], 2, 2),
                       bytes(255 - v for v in coverage))
      path, _ = self.bundle(c, tmp)
      out = convert.Catalog(Path(tmp)/'roundtrip')
      convert.portable_bundle(path, out)
      self.assertEqual(out.brushes, c.brushes)

 def test_tangent_lightness_wash_retains_selected_frame_alpha(self):
    with tempfile.TemporaryDirectory() as tmp:
      original = rgba(2, 2)
      data = pipe([frame(2, 2, bytes((0, 64, 128, 255))), frame(2, 2, original, 4)])
      c, _ = self.imported(tmp, data, engine='tangentnormal', application=2,
                           extra='<param name="PaintOpAction">2</param>'
                                 '<param name="FlowValue">0</param>')
      self.assertEqual(c.skipped, [])
      d = c.brushes[0]['descriptor']
      self.assertEqual(d['version'], 273)
      self.assertEqual(d['flow'], 1)
      self.assertEqual(d['tangentNormal']['alphaDarken'], 'creamy')
      self.assertEqual(d['behavior']['rendering']['accumulation'], 'alphaDarken')
      tip = d['tip']
      selected = tip['animation']['frames'][1]
      self.assertEqual(self.source_bytes(c, selected, 2, 2), original[3::4])
      path, _ = self.bundle(c, tmp)
      out = convert.Catalog(Path(tmp)/'roundtrip')
      convert.portable_bundle(path, out)
      self.assertEqual(out.brushes, c.brushes)

 def test_rgba_pipe_explicit_alpha_mask_keeps_native_angular_selector(self):
    data = pipe([frame(2, 2, rgba(2, 2), 4), frame(4, 2, rgba(4, 2), 4)], mode='angular')
    with tempfile.TemporaryDirectory() as tmp:
      c, _ = self.imported(tmp, data, application=0,
                           extra='<param name="PaintOpAction">1</param>')
      self.assertEqual(c.skipped, [])
      tip = c.brushes[0]['descriptor']['tip']
      self.assertEqual(tip['animation']['mode'], 'angular')
      self.assertEqual(tip['animation']['geometry']['frames'][1]['sourceWidth'], 4)
      self.assertNotIn('color', tip)
      self.assertNotIn('material', tip)

 def test_pixel_image_stamp_wash_preserves_rgb_for_angular_selection(self):
    original = rgba(4, 2)
    data = pipe([frame(2, 2, rgba(2, 2), 4), frame(4, 2, original, 4)], mode='angular')
    with tempfile.TemporaryDirectory() as tmp:
      c, _ = self.imported(tmp, data, application=1,
                           extra='<param name="PaintOpAction">2</param>')
      self.assertEqual(c.skipped, [])
      d = c.brushes[0]['descriptor']
      self.assertEqual(d['behavior']['rendering']['accumulation'], 'alphaDarken')
      tip = d['tip']
      self.assertEqual(tip['animation']['mode'], 'angular')
      for channel, plane in enumerate(tip['color']['frames'][1]):
        self.assertEqual(self.source_bytes(c, plane, 4, 2), original[channel::4])
      path, _ = self.bundle(c, tmp)
      out = convert.Catalog(Path(tmp)/'roundtrip')
      convert.portable_bundle(path, out)
      self.assertEqual(out.brushes, c.brushes)

 def test_pixel_lightness_wash_pairs_gray_and_alpha_in_selected_frame(self):
    coverage = bytes((0, 64, 128, 255))
    original = rgba(4, 2)
    data = pipe([frame(2, 2, coverage), frame(4, 2, original, 4)], mode='xtilt')
    with tempfile.TemporaryDirectory() as tmp:
      c, _ = self.imported(tmp, data, application=2,
                           extra='<param name="PaintOpAction">2</param>')
      self.assertEqual(c.skipped, [])
      d = c.brushes[0]['descriptor']
      self.assertEqual(d['behavior']['rendering']['accumulation'], 'alphaDarken')
      tip = d['tip']
      self.assertEqual(tip['animation']['mode'], 'xtilt')
      self.assertEqual(self.source_bytes(c, tip['animation']['frames'][1], 4, 2), original[3::4])
      self.assertEqual(self.source_bytes(c, tip['material']['grayFrames'][0], 2, 2), bytes(255-v for v in coverage))
      path, _ = self.bundle(c, tmp)
      out = convert.Catalog(Path(tmp)/'roundtrip')
      convert.portable_bundle(path, out)
      self.assertEqual(out.brushes, c.brushes)

 def test_pixel_gradient_wash_retains_multidimensional_selection(self):
    originals = [frame(2, 2, rgba(2, 2), 4), frame(4, 2, rgba(4, 2), 4)]
    data = b'Own\n2 dim:2 ncells:2 rank0:2 sel0:pressure rank1:1 sel1:constant\n'+b''.join(originals)
    with tempfile.TemporaryDirectory() as tmp:
      c, _ = self.imported(tmp, data, application=3,
                           extra='<param name="PaintOpAction">2</param>')
      self.assertEqual(c.skipped, [])
      d = c.brushes[0]['descriptor']
      self.assertEqual(d['tip']['animation']['mode'], 'dimensions')
      self.assertEqual(d['behavior']['rendering']['accumulation'], 'alphaDarken')
      path, _ = self.bundle(c, tmp)
      out = convert.Catalog(Path(tmp)/'roundtrip')
      convert.portable_bundle(path, out)
      self.assertEqual(out.brushes, c.brushes)

 def test_tangent_color_preserves_sensor_selector_and_roundtrips(self):
    originals = [frame(2, 2, rgba(2, 2), 4), frame(4, 2, rgba(4, 2), 4)]
    cases = (
      (1, 2, 'angular', pipe(originals, mode='angular')),
      (2, 1, 'xtilt', pipe(originals, mode='xtilt')),
      (3, 2, 'dimensions', b'Own\n2 dim:2 ncells:2 rank0:2 sel0:pressure rank1:1 sel1:constant\n'+b''.join(originals)),
    )
    for application, action, selector, data in cases:
      with self.subTest(application=application, selector=selector), tempfile.TemporaryDirectory() as tmp:
        c, _ = self.imported(tmp, data, engine='tangentnormal', application=application,
                             extra=f'<param name="PaintOpAction">{action}</param>')
        self.assertEqual(c.skipped, [])
        d = c.brushes[0]['descriptor']
        self.assertEqual(d['tip']['animation']['mode'], selector)
        self.assertEqual(d['tip']['animation']['geometry']['frames'][1]['sourceWidth'], 4)
        self.assertEqual(d['behavior']['rendering']['accumulation'], 'alphaDarken' if action == 2 else 'directOver')
        path, _ = self.bundle(c, tmp)
        out = convert.Catalog(Path(tmp)/'roundtrip')
        convert.portable_bundle(path, out)
        self.assertEqual(out.brushes, c.brushes)

 def test_tangent_wash_keeps_selected_frame_geometry(self):
    original = rgba(4, 2)
    data = pipe([frame(2, 2, bytes((0, 64, 128, 255))), frame(4, 2, original, 4)])
    for application in (1, 2, 3):
      with self.subTest(application=application), tempfile.TemporaryDirectory() as tmp:
        c, _ = self.imported(tmp, data, engine='tangentnormal', application=application,
                             extra='<param name="PaintOpAction">2</param>')
        self.assertEqual(c.skipped, [])
        d = c.brushes[0]['descriptor']
        self.assertEqual(d['tangentNormal']['alphaDarken'], 'creamy')
        animation = d['tip']['animation']
        selected = animation['geometry']['frames'][1]
        self.assertEqual((selected['sourceWidth'], selected['sourceHeight']), (4, 2))
        self.assertEqual(self.source_bytes(c, animation['frames'][1], 4, 2), original[3::4])
        path, _ = self.bundle(c, tmp)
        out = convert.Catalog(Path(tmp)/'roundtrip')
        convert.portable_bundle(path, out)
        self.assertEqual(out.brushes, c.brushes)

 def test_tangent_lightness_keeps_selected_frame_geometry(self):
    with tempfile.TemporaryDirectory() as tmp:
      original = rgba(4, 2)
      data = pipe([frame(2, 2, bytes((0, 64, 128, 255))), frame(4, 2, original, 4)])
      c, _ = self.imported(tmp, data, engine='tangentnormal', application=2,
                           extra='<param name="PaintOpAction">1</param>'
                                 '<param name="Tangent/directionType">2</param>')
      self.assertEqual(c.skipped, [])
      d = c.brushes[0]['descriptor']
      self.assertEqual(d['version'], 216)
      self.assertEqual(d['tangentNormal']['direction'], 'rotation')
      tip = d['tip']
      selected = tip['animation']['geometry']['frames'][1]
      self.assertEqual((selected['sourceWidth'], selected['sourceHeight']), (4, 2))
      alpha = tip['animation']['frames'][1]
      gray = tip['material']['grayFrames'][1]
      self.assertEqual(self.source_bytes(c, alpha, 4, 2), original[3::4])
      self.assertEqual(c.assets[gray]['size'], c.assets[alpha]['size'])
      path, _ = self.bundle(c, tmp)
      out = convert.Catalog(Path(tmp)/'roundtrip')
      convert.portable_bundle(path, out)
      self.assertEqual(out.brushes, c.brushes)

 def test_explicit_lightness_keeps_opaque_gray_in_an_indexed_only_pixel_pipe(self):
    with tempfile.TemporaryDirectory() as tmp:
      originals = (bytes((0, 64, 128, 255)), bytes((16, 48, 96, 192)))
      data = pipe([frame(2, 2, coverage) for coverage in originals])
      c, _ = self.imported(tmp, data, application=2)
      self.assertEqual(c.skipped, [])
      tip = c.brushes[0]['descriptor']['tip']
      for i, coverage in enumerate(originals):
        self.assertEqual(self.source_bytes(c, tip['animation']['frames'][i], 2, 2), bytes([255] * 4))
        gray = tip['material']['grayFrames'][i]
        self.assertEqual(self.source_bytes(c, gray, 2, 2), bytes(255 - v for v in coverage))

 def test_same_size_rgba_descriptor_and_assets_are_exactly_baseline84(self):
    with tempfile.TemporaryDirectory()as tmp:
      data=pipe([frame(4,2,rgba(4,2),4),frame(4,2,rgba(4,2),4)])
      c,path=self.imported(tmp,data,application=1)
      spec=importlib.util.spec_from_file_location('baseline_variable_gih',ACTUAL);baseline=importlib.util.module_from_spec(spec);spec.loader.exec_module(baseline)
      prior=convert.Catalog(Path(tmp)/'prior');baseline.convert_krita(path,prior,{'own.gih':data})
      self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes,prior.brushes);self.assertEqual(c.brushes[0]['descriptor']['version'],84)
      self.assertNotIn('geometry',c.brushes[0]['descriptor']['tip']['animation']);self.assertEqual(c.assets,prior.assets)
      for aid in c.assets:self.assertEqual((c.output/c.assets[aid]['file']).read_bytes(),(prior.output/prior.assets[aid]['file']).read_bytes())
 def test_portable_roundtrip_preserves_geometry_and_rgba_without_new_pixels(self):
    with tempfile.TemporaryDirectory()as tmp:
      c,_=self.imported(tmp,pipe([frame(4,2,rgba(4,2),4),frame(8,5,rgba(8,5),4)]),application=1)
      self.assertEqual(c.skipped,[]);p,_=self.bundle(c,tmp);out=convert.Catalog(Path(tmp)/'portable');convert.portable_bundle(p,out)
      self.assertEqual(c.brushes,out.brushes);self.assertEqual(c.assets,out.assets)
 def test_portable_rejects_bad_geometry_before_writing_any_cas(self):
    with tempfile.TemporaryDirectory()as tmp:
      c,_=self.imported(tmp,pipe([frame(4,2,rgba(4,2),4),frame(8,5,rgba(8,5),4)]),application=1);self.assertEqual(c.skipped,[])
      p,data=self.bundle(c,tmp)
      changes=[lambda d:d.update(version=84),lambda d:d['tip']['animation']['geometry']['frames'][1].update(sourceWidth=17),lambda d:d['tip']['animation']['geometry']['frames'][1]['maskBounds'].update(x=-0.0),lambda d:d['tip']['animation']['geometry']['frames'].pop(),lambda d:d['tip']['color']['frames'][1].__setitem__(0,d['tip']['color']['planes'][0]),lambda d:d['tip']['animation']['geometry'].update(extra=True),lambda d:d['tip']['animation']['geometry']['frames'][0].update(sourceHeight=True)]
      for index,change in enumerate(changes):
        bad=copy.deepcopy(data);change(bad['library']['brushes'][0]['descriptor']);p.write_text(json.dumps(bad));out=convert.Catalog(Path(tmp)/('bad'+str(index)))
        with self.subTest(index=index),self.assertRaisesRegex(ValueError,'GIH'):convert.portable_bundle(p,out)
        self.assertEqual(out.brushes,[]);self.assertEqual(out.assets,{});self.assertEqual(list(out.output.iterdir()),[])

 def test_portable_plain_parent_cannot_smuggle_a_variable_grayscale_child(self):
    with tempfile.TemporaryDirectory()as tmp:
      c,_=self.imported(tmp,pipe([frame(4,2,range(8)),frame(8,6,range(48))]));self.assertEqual(c.skipped,[])
      p,data=self.bundle(c,tmp);d=data['library']['brushes'][0]['descriptor'];child=copy.deepcopy(d)
      d['tip']={'kind':'round','hardness':1,'aspect':1,'angle':0,'rotation':'fixed'}
      d.setdefault('behavior',{})['dual']={'brush':child,'sampling':'independent','blendMode':'multiply'}
      p.write_text(json.dumps(data));out=convert.Catalog(Path(tmp)/'nested')
      with self.assertRaisesRegex(ValueError,'Variable GIH child'):convert.portable_bundle(p,out)
      self.assertEqual(list(out.output.iterdir()),[])

 def test_variable_gih_guard_rejects_every_non_pixel_family(self):
    from variable_gih import validate_variable_gih_descriptor
    with tempfile.TemporaryDirectory()as tmp:
      c,_=self.imported(tmp,pipe([frame(4,2,range(8)),frame(8,6,range(48))]));self.assertEqual(c.skipped,[])
      d=c.brushes[0]['descriptor'];sizes={aid:asset['size']for aid,asset in c.assets.items()}
      validate_variable_gih_descriptor(d,sizes)
      for family in ['spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal']:
        bad=copy.deepcopy(d);bad[family]={}
        with self.subTest(family=family),self.assertRaisesRegex(ValueError,'Unsupported variable GIH geometry combination'):validate_variable_gih_descriptor(bad,sizes)
