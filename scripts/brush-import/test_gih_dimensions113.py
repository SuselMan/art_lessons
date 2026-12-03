"""Authored deterministic multi-axis GIH source; no redistributed stock fixture."""
import base64,copy,json,struct,tempfile,unittest,math
from pathlib import Path
import convert
from krita_import import convert_krita,gih
from test_krita import kpp

def frame(i):return struct.pack('>7I',29,2,3,3,1,0x47494d50,25)+b'\0'+bytes([255,128+i,255,128,255,128,255,128,255])
def pipe(dimensions,actual=None):
 count=math.prod(rank for mode,rank in dimensions);actual=count if actual is None else actual
 header='%d ncells:%d dim:%d '%(count,count,len(dimensions))+' '.join('rank%d:%d sel%d:%s'%(i,rank,i,mode)for i,(mode,rank)in enumerate(dimensions))
 return ('Own\n'+header+'\n').encode()+b''.join(frame(i%100)for i in range(actual))
class Dimensions113(unittest.TestCase):
 def test_rank_one_constant_pressure_and_incremental_axes(self):
  for mode in ('constant','pressure','incremental','random','angular','xtilt','ytilt','velocity'):
   for dims in ([('pressure',2),(mode,1)],[(mode,1),('pressure',2)]):
    with self.subTest(dims=dims),tempfile.TemporaryDirectory() as tmp:
     c=self.imported(tmp,dims,2);a=c.brushes[0]['descriptor']['tip']['animation']
     self.assertEqual(a['dimensions'],[{'mode':m,'rank':r} for m,r in dims])
     if mode=='velocity':self.assertTrue(any(n['feature']=='gihRankOneVelocity' and n['status']=='approximate' for n in c.brushes[0]['compatibility']))
     data={'library':c.write(),'assets':{aid:base64.b64encode((c.output/asset['file']).read_bytes()).decode() for aid,asset in c.assets.items()}}
     path=Path(tmp)/'rank-one.grafetto-brushes.json';path.write_text(json.dumps(data));out=convert.Catalog(Path(tmp)/'portable');convert.portable_bundle(path,out)
     self.assertEqual(out.brushes,c.brushes)
 def test_rank_one_alpha_tensor_up_to_1024(self):
  for dims in ([('pressure',1),('incremental',32),('xtilt',16)],[('xtilt',1),('pressure',32),('incremental',32)]):
   with self.subTest(dims=dims),tempfile.TemporaryDirectory() as tmp:
    c=self.imported(tmp,dims,2);data={'library':c.write(),'assets':{aid:base64.b64encode((c.output/a['file']).read_bytes()).decode() for aid,a in c.assets.items()}}
    path=Path(tmp)/'wide.grafetto-brushes.json';path.write_text(json.dumps(data));out=convert.Catalog(Path(tmp)/'portable');convert.portable_bundle(path,out);self.assertEqual(out.brushes,c.brushes)
 def test_rank_one_wide_native_component_imports(self):
  from independent_mask190 import COMPONENT190
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp)/'Own.kpp';p.write_bytes(kpp('<Brush type="gbr_brush" filename="own.gih"/>'));c=convert.Catalog(Path(tmp)/'out');token=COMPONENT190.set(True)
   try:convert_krita(p,c,{'own.gih':pipe([('pressure',1),('incremental',32),('xtilt',16)],2)})
   finally:COMPONENT190.reset(token)
   self.assertEqual(c.skipped,[]);self.assertEqual(len(c.brushes[0]['descriptor']['tip']['animation']['frames']),2)
 def test_rank_one_surplus_frames_same_native_strides(self):
  dims=[('pressure',2),('constant',1),('xtilt',2)];raw=pipe(dims,5).replace(b'Own\n4 ncells:4',b'Own\n5 ncells:5')
  self.assertEqual(len(gih(raw)['frames']),5)
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp)/'Own.kpp';p.write_bytes(kpp('<Brush type="gbr_brush" filename="own.gih"/>'));c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c,{'own.gih':raw});self.assertEqual(c.skipped,[])
   data={'library':c.write(),'assets':{aid:base64.b64encode((c.output/a['file']).read_bytes()).decode() for aid,a in c.assets.items()}};path=Path(tmp)/'wide.json';path.write_text(json.dumps(data));out=convert.Catalog(Path(tmp)/'portable');convert.portable_bundle(path,out);self.assertEqual(out.brushes,c.brushes)
 def test_rank_one_surplus_alpha_native_component(self):
  from independent_mask190 import COMPONENT190
  dims=[('pressure',2),('constant',1),('xtilt',2)];raw=pipe(dims,5).replace(b'Own\n4 ncells:4',b'Own\n5 ncells:5')
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp)/'Own.kpp';p.write_bytes(kpp('<Brush type="gbr_brush" filename="own.gih"/>'));c=convert.Catalog(Path(tmp)/'out');token=COMPONENT190.set(True)
   try:convert_krita(p,c,{'own.gih':raw})
   finally:COMPONENT190.reset(token)
   self.assertEqual(c.skipped,[]);self.assertEqual(len(c.brushes[0]['descriptor']['tip']['animation']['frames']),5)
 def imported(self,tmp,dims,actual):
  p=Path(tmp)/'Own.kpp';p.write_bytes(kpp('<Brush type="gbr_brush" filename="own.gih"/>'));c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c,{'own.gih':pipe(dims,actual)});self.assertEqual(c.skipped,[]);return c
 def test_genuine_two_three_four_dimensions_and_single_EOF_default_API(self):
  for dims,actual in[([('pressure',2),('xtilt',3)],5),([('pressure',2),('velocity',2),('angular',2)],3),([('pressure',2),('xtilt',2),('ytilt',2),('angular',2)],1)]:
   with self.subTest(dims=dims),tempfile.TemporaryDirectory()as tmp:
    c=self.imported(tmp,dims,actual);d=c.brushes[0]['descriptor'];a=d['tip']['animation'];self.assertEqual(d['version'],113);self.assertEqual(a['mode'],'dimensions');self.assertEqual(a['dimensions'],[{'mode':m,'rank':r}for m,r in dims]);self.assertEqual(len(a['frames']),actual);self.assertNotIn('rank',a);self.assertNotIn('geometry',a)
    if any(m=='angular'for m,r in dims):self.assertEqual(a['cursorPolicy'],'stroke-origin-v1');self.assertEqual(d['behavior']['strokeInput'],{'version':1,'initialDirection':'cursorHistory'})
    if any(m in('xtilt','ytilt')for m,r in dims):self.assertEqual(a['roundingPolicy'],'qt5-half-up-v1')
 def test_surplus_ncells_equivalent_modulo_actual_frames(self):
  dims=[('pressure',2),('incremental',2)]
  raw=pipe(dims,2).replace(b'Own\n4 ncells:4',b'Own\n12 ncells:12')
  parsed=gih(raw);self.assertEqual(parsed['nativePipeCells'],12)
  for x in range(2):
   for y in range(2):self.assertEqual((6*x+3*y)%2,(2*x+y)%2)
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp)/'Own.kpp';p.write_bytes(kpp('<Brush type="gbr_brush" filename="own.gih"/>'))
   c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c,{'own.gih':raw})
   self.assertEqual(c.skipped,[]);a=c.brushes[0]['descriptor']['tip']['animation']
   self.assertEqual(a['dimensions'],[{'mode':'pressure','rank':2},{'mode':'incremental','rank':2}])
  incompatible=pipe(dims,4).replace(b'Own\n4 ncells:4',b'Own\n12 ncells:12')
  self.assertEqual(gih(incompatible)['nativePipeCells'],12)
  for mode in ('angular','xtilt','random'):
   raw=pipe([('pressure',2),(mode,2)],2).replace(b'Own\n4 ncells:4',b'Own\n12 ncells:12')
   self.assertEqual(gih(raw)['nativePipeCells'],12)
 def test_full_portable_positive_and_closed_negative_before_outputs(self):
  with tempfile.TemporaryDirectory()as tmp:
   c=self.imported(tmp,[('pressure',2),('xtilt',2),('velocity',2),('angular',2)],3);data={'library':c.write(),'assets':{aid:base64.b64encode((c.output/a['file']).read_bytes()).decode()for aid,a in c.assets.items()}};p=Path(tmp)/'Own.grafetto-brushes.json';p.write_text(json.dumps(data));o=convert.Catalog(Path(tmp)/'round');convert.portable_bundle(p,o);self.assertEqual(o.brushes,c.brushes)
   edits=[lambda d:d.update(version=112),lambda d:d['tip']['animation'].update(rank=8),lambda d:d['tip']['animation']['dimensions'][0].update(mode='random'),lambda d:d['tip']['animation']['dimensions'][0].update(rank=256),lambda d:d['tip']['animation'].pop('roundingPolicy'),lambda d:d['tip']['animation'].pop('cursorPolicy'),lambda d:d['behavior'].pop('speedInput'),lambda d:d['behavior'].pop('strokeInput'),lambda d:d['behavior'].update(dual={'brush':copy.deepcopy(d),'blendMode':'multiply'})]
   for i,edit in enumerate(edits):
    bad=copy.deepcopy(data);edit(bad['library']['brushes'][0]['descriptor']);p.write_text(json.dumps(bad));o=convert.Catalog(Path(tmp)/('bad'+str(i)))
    with self.assertRaises(ValueError):convert.portable_bundle(p,o)
    self.assertEqual(list(o.output.iterdir()),[])
 def test_normalizes_selectors_and_rejects_incomplete_frames(self):
  # bffc45cae/44f1d4c9e: Krita maps unknown selectors to Constant, drops axes beyond dim
  # and clamps an out-of-range dim to 1; malformed frames still fail.
  for mode in['future','unknown']:
   self.assertEqual(gih(pipe([(mode,2),('pressure',2)]))['dimensions'],[{'mode':'constant','rank':2},{'mode':'pressure','rank':2}])
  data=pipe([('pressure',2),('xtilt',3)],3)
  self.assertEqual(gih(data.replace(b'sel1:xtilt',b'sel2:xtilt'))['dimensions'],[{'mode':'pressure','rank':2},{'mode':'constant','rank':3}])
  clamped=gih(data.replace(b'dim:2',b'dim:5'));self.assertEqual((clamped['mode'],clamped.get('dimensions')),('pressure',None))
  for bad in[data+b'X',data[:-1]]:
   with self.assertRaises(ValueError):gih(bad)
 def test_wide_dimensions_keep_only_actual_frames(self):
  with tempfile.TemporaryDirectory() as tmp:
   c=self.imported(tmp,[('pressure',64),('xtilt',32)],3)
   self.assertEqual(c.skipped,[])
   animation=c.brushes[0]['descriptor']['tip']['animation']
   self.assertEqual(animation['nativePipeCells'],2048)
   self.assertEqual(len(animation['frames']),3)
 def test_private_foreign_origins_do_not_claim_tensor_support(self):
  for engine,extra in[('hatchingbrush',''),('hairybrush',''),('sketchbrush','<param name="Sketch/simpleMode">true</param>'),('curvebrush','<param name="Curve/lineWidth">4</param>')]:
   with self.subTest(engine=engine),tempfile.TemporaryDirectory()as tmp:
    p=Path(tmp)/'Foreign.kpp';p.write_bytes(kpp('<Brush type="gbr_brush" filename="own.gih"/>',resources=extra,engine=engine));c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c,{'own.gih':pipe([('pressure',2),('xtilt',3)],3)})
    if engine=='hatchingbrush':
     # 46a1b1e22: Hatching owns the GIH sensor dimensions.
     self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];a=d['tip']['animation'];self.assertIn('hatching',d)
     self.assertEqual((a['mode'],a['dimensions'],len(a['frames'])),('dimensions',[{'mode':'pressure','rank':2},{'mode':'xtilt','rank':3}],3))
     continue
    if engine=='hairybrush':
     # e198b5384: Bristle samples the first GIH frame once, so it imports without pipe selection.
     self.assertEqual(c.skipped,[]);d=c.brushes[0]['descriptor'];self.assertIn('bristle',d);self.assertNotIn('animation',d['tip'])
     self.assertIn(('bristleGihInitialization','approximate'),[(n['feature'],n['status'])for n in c.brushes[0]['compatibility']])
    if engine=='sketchbrush':self.assertEqual(c.skipped,[]);self.assertEqual(c.brushes[0]['descriptor']['version'],194);self.assertEqual(c.brushes[0]['descriptor']['sketch']['mode'],'simple')
    for b in c.brushes:self.assertNotEqual(b['descriptor']['tip'].get('animation',{}).get('mode'),'dimensions')
