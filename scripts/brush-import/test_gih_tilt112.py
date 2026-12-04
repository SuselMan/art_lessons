"""Genuine original single-dimensional equal-alpha GIH Qt5 degree selectors."""
import base64,copy,json,struct,tempfile,unittest
from pathlib import Path
import convert
from krita_import import convert_krita,gih
from test_krita import kpp

def frame(i=0,w=3,h=3,channels=1):return struct.pack('>7I',29,2,w,h,channels,0x47494d50,25)+b'\0'+bytes([128+i])*(w*h*channels)
def pipe(mode='xtilt',rank=5,actual=2,unequal=False,coloured=False):return('OwnTilt\n%d dim:1 ncells:%d rank0:%d sel0:%s\n'%(rank,rank,rank,mode)).encode()+b''.join(frame(i,4 if unequal and i else 3,3,4 if coloured else 1)for i in range(actual))
class Tilt112(unittest.TestCase):
 def imported(self,tmp,mode='xtilt',actual=2,extra='',engine='paintbrush',rank=5):
  path=Path(tmp)/'Own.kpp';data=kpp('<Brush type="gbr_brush" filename="own.gih"/>',resources=extra,engine=engine);path.write_bytes(data);out=convert.Catalog(Path(tmp)/'out');convert_krita(path,out,{'own.gih':pipe(mode,rank,actual)});return out
 def test_both_native_modes_default_import_without_new_capture_or_angular_gate(self):
  for mode in['xtilt','ytilt']:
   with self.subTest(mode=mode),tempfile.TemporaryDirectory()as tmp:
    c=self.imported(tmp,mode);self.assertFalse(c.skipped);d=c.brushes[0]['descriptor'];self.assertEqual(d['version'],112);self.assertEqual(d['tip']['animation']['mode'],mode);self.assertEqual(d['tip']['animation']['rank'],5);self.assertEqual(d['tip']['animation']['roundingPolicy'],'qt5-half-up-v1');self.assertEqual(len(d['tip']['animation']['frames']),2);self.assertNotIn('cursorPolicy',d['tip']['animation']);self.assertNotIn('strokeInput',d['behavior']);self.assertTrue(any(n['feature']=='gihTilt'and n['status']=='supported'for n in c.brushes[0]['compatibility']))
 def test_strided_tilt_selectors_preserve_rank_and_eof(self):
  for mode in ('xtilt','ytilt'):
   for count,rank,actual in ((4,2,4),(6,3,2),(8,4,4),(16,4,8)):
    with self.subTest(mode=mode,count=count,rank=rank,actual=actual):
     data=pipe(mode,count,actual).replace(('rank0:%d'%count).encode(),('rank0:%d'%rank).encode())
     original=gih(pipe(mode,count,actual))['frames'];parsed=gih(data)
     self.assertEqual(parsed['selectorRank'],rank)
     self.assertEqual([f.getpixel((0,0)) for f in parsed['frames']],
                      [image.getpixel((0,0)) for image in original])
     with tempfile.TemporaryDirectory() as tmp:
      path=Path(tmp)/'Own.kpp';path.write_bytes(kpp('<Brush type="gbr_brush" filename="own.gih"/>'))
      c=convert.Catalog(Path(tmp)/'out');convert_krita(path,c,{'own.gih':data})
      self.assertEqual(c.skipped,[]);a=c.brushes[0]['descriptor']['tip']['animation']
      self.assertEqual((a['mode'],a['rank'],a['roundingPolicy']),(mode,rank,'qt5-half-up-v1'))
      note=next(n for n in c.brushes[0]['compatibility'] if n['feature']=='gihTilt')
      self.assertEqual(note['status'],'approximate');self.assertIn('does not overflow',note['detail'])
   self.assertEqual(gih(pipe(mode,6,3).replace(b'rank0:6',b'rank0:3'))['nativePipeCells'],6)
 def test_single_actual_frame_collapses_static_without_unused_rank_policy_or_false_tilt_claim(self):
  with tempfile.TemporaryDirectory()as tmp:
   c=self.imported(tmp,actual=1);self.assertFalse(c.skipped);d=c.brushes[0]['descriptor'];self.assertNotIn('animation',d['tip']);self.assertLess(d['version'],112);self.assertFalse(any(n['feature']=='gihTilt'for n in c.brushes[0]['compatibility']));self.assertTrue(any(n['feature']=='gihSelection'and 'single actual EOF frame'in n['detail']for n in c.brushes[0]['compatibility']))
 def test_header_limits_actualEOF_and_historical_selectors_are_not_reinterpreted(self):
  for mode in['xtilt','ytilt']:
   # 54dc0a98a: the native int rank range replaced the old 256 cap, so a wide tilt
   # rank is admitted and only a genuinely invalid rank is rejected.
   with self.assertRaises(ValueError):gih(pipe(mode).replace(b'rank0:5',b'rank0:-1'))
   wide=gih(pipe(mode,257));self.assertEqual((wide['mode'],wide['declaredCount'],len(wide['frames'])),(mode,257,2))
   # 44f1d4c9e: Krita accepts rank 1 as a one-frame axis.
   self.assertEqual(gih(pipe(mode,1,1))['dimensions'][0],{'mode':mode,'rank':1})
   self.assertEqual(len(gih(pipe(mode,256,2))['frames']),2)
  for mode in['constant','pressure','velocity','random','incremental','angular']:self.assertEqual(gih(pipe(mode))['mode'],mode)
  # bffc45cae: a missing selector on a declared axis defaults to Constant like Krita.
  self.assertEqual(gih(pipe().replace(b'dim:1',b'dim:2'))['dimensions'],[{'mode':'xtilt','rank':5},{'mode':'constant','rank':1}])
  for data in[pipe()[:-1],pipe()+b'extra',pipe('xtilt').replace(b'rank0:5',b'rank0:-1')]:
   with self.assertRaises(ValueError):gih(data)
 def test_portable_fullroundtrip_and_rejects_before_outputs(self):
  with tempfile.TemporaryDirectory()as tmp:
   c=self.imported(tmp);self.assertFalse(c.skipped);env={'library':c.write(),'assets':{aid:base64.b64encode((c.output/a['file']).read_bytes()).decode()for aid,a in c.assets.items()}};p=Path(tmp)/'Own.grafetto-brushes.json';p.write_text(json.dumps(env));out=convert.Catalog(Path(tmp)/'good');convert.portable_bundle(p,out);self.assertEqual(out.brushes,c.brushes)
   edits=[lambda d:d.update(version=111),lambda d:d['tip']['animation'].pop('roundingPolicy'),lambda d:d['tip']['animation'].update(roundingPolicy='qt6-away-v1'),lambda d:d['tip']['animation'].update(rank=1),lambda d:d['tip']['animation'].update(rank=2147483648),lambda d:d['tip']['animation'].update(cursorPolicy='first-request-v1'),lambda d:d['behavior'].update(erase=True),lambda d:d['behavior']['rendering'].update(blendMode='multiply'),lambda d:d['tip'].update(color={'planes':[d['tip']['mask']]*3}),lambda d:d['behavior'].update(dual={'brush':copy.deepcopy(d),'blendMode':'normal','sampling':'independent'}),lambda d:d['tip']['animation'].update(mode='pressure')]
   for i,edit in enumerate(edits):
    bad=copy.deepcopy(env);edit(bad['library']['brushes'][0]['descriptor']);p.write_text(json.dumps(bad));out=convert.Catalog(Path(tmp)/('bad'+str(i)))
    with self.assertRaises(ValueError):convert.portable_bundle(p,out)
    self.assertEqual(list(out.output.iterdir()),[]);self.assertFalse(out.assets);self.assertEqual(out.brushes,[])
   # 54dc0a98a: the native int rank range replaced the old 256 cap, so the newest
   # admitted rank still round-trips through a portable bundle.
   wide=copy.deepcopy(env);wide['library']['brushes'][0]['descriptor']['tip']['animation']['rank']=2147483647;p.write_text(json.dumps(wide));out=convert.Catalog(Path(tmp)/'wide');convert.portable_bundle(p,out);self.assertEqual(out.brushes[0]['descriptor']['tip']['animation']['rank'],2147483647)
 def test_coloured_and_foreign_private_origins_remain_closed(self):
  for data in[pipe(coloured=True)]:
   with tempfile.TemporaryDirectory()as tmp:
    path=Path(tmp)/'Bad.kpp';path.write_bytes(kpp('<Brush type="gbr_brush" filename="own.gih"/>'));c=convert.Catalog(Path(tmp)/'out');convert_krita(path,c,{'own.gih':data})
    # 3a21e517f: gray RGBA frames resolve to Alpha Mask, which is scalar coverage, not a coloured pipe.
    self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];a=d['tip']['animation'];self.assertEqual(d['version'],112);self.assertNotIn('color',d['tip'])
    self.assertEqual((a['mode'],a['rank'],a['roundingPolicy'],len(a['frames'])),('xtilt',5,'qt5-half-up-v1',2))
  for engine in['hatchingbrush','sketchbrush','hairybrush','curvebrush']:
   with self.subTest(engine=engine),tempfile.TemporaryDirectory()as tmp:
    c=self.imported(tmp,engine=engine)
    if engine=='hatchingbrush':
     # 46a1b1e22: Hatching owns the GIH tilt sensor.
     self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];a=d['tip']['animation'];self.assertIn('hatching',d)
     self.assertEqual((a['mode'],a['rank'],a['roundingPolicy'],len(a['frames'])),('xtilt',5,'qt5-half-up-v1',2));continue
    if engine=='hairybrush':
     # e198b5384: Bristle samples the first GIH frame once, so it imports without pipe selection.
     self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertIn('bristle',d);self.assertNotIn('animation',d['tip'])
     self.assertIn(('bristleGihInitialization','approximate'),[(n['feature'],n['status'])for n in c.brushes[0]['compatibility']])
    if engine=='sketchbrush':
     self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertEqual(d['version'],194);a=d['tip']['animation'];self.assertEqual((a['mode'],a['rank'],a['roundingPolicy']),('xtilt',5,'qt5-half-up-v1'));self.assertEqual(len(a['frames']),2)
     env={'library':c.write(),'assets':{aid:base64.b64encode((c.output/asset['file']).read_bytes()).decode()for aid,asset in c.assets.items()}};path=Path(tmp)/'sketch.json';path.write_text(json.dumps(env));out=convert.Catalog(Path(tmp)/'portable');convert.portable_bundle(path,out);self.assertEqual(out.brushes,c.brushes)
    else:
     for row in c.brushes:self.assertFalse(row['descriptor']['tip'].get('animation',{}).get('mode')in('xtilt','ytilt'));self.assertFalse(any(n['feature']=='gihTilt'and n['status']=='supported'for n in row.get('compatibility',[])))
