"""GIH rank0: missing/zero rank demotes incremental/angular like Krita sanitize().

Krita reference (pinned source, libs/brush):
  kis_pipebrush_parasite.cpp  init()        -> rank[i] starts at 0 when rank0 is absent
  kis_pipebrush_parasite.cpp  init()        -> selection[i] stays Constant when sel0 is absent
  kis_pipebrush_parasite.cpp  parser        -> an unrecognized sel0 also becomes Constant
  kis_pipebrush_parasite.cpp  sanitize()    -> rank0==0 with incremental/angular becomes constant
  kis_pipebrush_parasite.cpp  setBrushesCount() -> rank0==0 keeps brushesCount[0]=ncells
  kis_imagepipe_brush.cpp     selectPost()  -> incremental does index%rank (divide by zero)
  kis_imagepipe_brush.cpp     selectPost()  -> random does generate(0, rank-1) (empty range)
  kis_imagepipe_brush.cpp     canPaintFor() -> needsMovement blocks painting until distance>=0.5
The angular parasite keeps needsMovement=true after sanitize(), so a demoted
angular pipe is not fully supported here: it is reported, never claimed equal.
"""
import base64,json,struct,tempfile,unittest
from pathlib import Path
import convert
from krita_import import gih,convert_krita
from test_krita import kpp

def frame(i):return struct.pack('>7I',29,2,3,3,1,0x47494d50,25)+b'\0'+bytes([255,128+i,255,128,255,128,255,128,255])
def pipe(count=2,actual=2,header=None):
    head=header if header is not None else 'dim:1 ncells:%d rank0:%d sel0:%%s'%(count,count)
    return ('Own\n%d %s\n'%(count,head%('incremental')if'%s'in head else head)).encode()+b''.join(frame(i)for i in range(actual))
def header(count,extra):return 'dim:1 ncells:%d %s'%(count,extra)
def imported(tmp,head,actual=2):
    p=Path(tmp)/'Own.kpp';p.write_bytes(kpp('<Brush type="gbr_brush" filename="own.gih"/>'))
    data=('Own\n%d %s\n'%head).encode()+b''.join(frame(i)for i in range(actual))
    c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c,{'own.gih':data});return c
class Rank0Zero872(unittest.TestCase):
 def test_missing_and_zero_rank_demote_incremental_and_angular(self):
  for extra in ['sel0:incremental','sel0:angular','rank0:0 sel0:incremental','rank0:0 sel0:angular']:
   with self.subTest(extra=extra):
    data=pipe(2,2,header(2,extra))
    result=gih(data)
    # Krita sanitize() demotes both modes to constant and keeps every frame.
    self.assertEqual(result['mode'],'constant')
    self.assertEqual(len(result['frames']),2)
    self.assertNotIn('selectorRank',result)
    self.assertEqual(result['rankZeroDemotion']['declaredMode'],extra.split('sel0:')[1])
    self.assertEqual(result['rankZeroDemotion']['declaredRank'],0)
 def test_velocity_rank_is_independent_of_actual_frame_count(self):
  for rank in (257, 2147483647):
   with self.subTest(rank=rank), tempfile.TemporaryDirectory() as tmp:
    head=header(rank,f'rank0:{rank} sel0:velocity')
    result=gih(pipe(rank,2,head))
    self.assertEqual((result['mode'],result['decodedCount']),('velocity',2))
    catalog=imported(tmp,(rank,head))
    self.assertEqual(catalog.skipped,[])
    animation=catalog.brushes[0]['descriptor']['tip']['animation']
    self.assertEqual((animation['rank'],len(animation['frames'])),(rank,2))
 def test_angular_rank_is_independent_of_actual_frame_count(self):
  for rank in (257, 2147483647):
   with self.subTest(rank=rank), tempfile.TemporaryDirectory() as tmp:
    head=header(rank,f'rank0:{rank} sel0:angular')
    result=gih(pipe(rank,2,head))
    self.assertEqual((result['mode'],result['decodedCount']),('angular',2))
    catalog=imported(tmp,(rank,head))
    self.assertEqual(catalog.skipped,[])
    animation=catalog.brushes[0]['descriptor']['tip']['animation']
    self.assertEqual((animation['rank'],len(animation['frames'])),(rank,2))
 def test_tilt_rank_is_independent_of_actual_frame_count(self):
  for mode in ('xtilt','ytilt'):
   with self.subTest(mode=mode), tempfile.TemporaryDirectory() as tmp:
    rank=2147483647
    head=header(rank,f'rank0:{rank} sel0:{mode}')
    catalog=imported(tmp,(rank,head))
    self.assertEqual(catalog.skipped,[])
    animation=catalog.brushes[0]['descriptor']['tip']['animation']
    self.assertEqual((animation['mode'],animation['rank'],len(animation['frames'])),(mode,rank,2))
 def test_constant_dimensions_do_not_allocate_by_rank(self):
  head='dim:2 ncells:2 rank0:2147483647 rank1:257 sel0:constant sel1:constant'
  result=gih(pipe(2,2,head))
  self.assertEqual((result['mode'],result['decodedCount'],len(result['frames'])),('constant',2,1))
 def test_wide_incremental_rank_uses_an_exact_short_cycle(self):
  rank=258
  head=header(rank,'rank0:258 sel0:incremental')
  result=gih(pipe(rank,2,head))
  self.assertEqual((result['declaredCount'],result['decodedCount'],len(result['frames'])),(rank,2,2))
  self.assertEqual([frame.tobytes() for frame in result['frames']],
                   [frame.tobytes() for frame in gih(pipe())['frames']])
  with tempfile.TemporaryDirectory() as tmp:
   catalog=imported(tmp,(rank,head))
   self.assertEqual(catalog.skipped,[])
   animation=catalog.brushes[0]['descriptor']['tip']['animation']
   self.assertEqual((animation['mode'],len(animation['frames'])),('incremental',2))
   self.assertNotIn('nativePipeCells',animation)
 def test_wide_zero_stride_pipes_retain_the_first_frame(self):
  for mode in ('incremental','random'):
   with self.subTest(mode=mode):
    head=header(2,f'rank0:2147483647 sel0:{mode}')
    result=gih(pipe(2,2,head))
    self.assertEqual((result['mode'],result['decodedCount'],len(result['frames'])),(mode,2,1))
 def test_wide_nonrepeating_selectors_keep_the_native_rank_and_stride(self):
  for mode,rank in (('incremental',257),('random',1025)):
   with self.subTest(mode=mode), tempfile.TemporaryDirectory() as tmp:
    cells=rank*3
    head=header(cells,f'rank0:{rank} sel0:{mode}')
    catalog=imported(tmp,(cells,head))
    self.assertEqual(catalog.skipped,[])
    animation=catalog.brushes[0]['descriptor']['tip']['animation']
    self.assertEqual((animation['mode'],animation['rank'],animation['nativePipeCells'],len(animation['frames'])),(mode,rank,cells,2))
 def test_rank_zero_velocity_uses_first_frame_without_movement_gate(self):
  for extra in ('sel0:velocity','rank0:0 sel0:velocity'):
   with self.subTest(extra=extra),tempfile.TemporaryDirectory() as tmp:
    parsed=gih(pipe(2,2,header(2,extra)));self.assertEqual(parsed['mode'],'constant');self.assertEqual(parsed['rankZeroDemotion']['declaredMode'],'velocity')
    c=imported(tmp,(2,header(2,extra)));self.assertEqual(c.skipped,[]);r=c.brushes[0];self.assertEqual(r['descriptor']['tip']['animation']['mode'],'constant');self.assertNotIn('strokeInput',r['descriptor']['behavior']);self.assertTrue(any(n['feature']=='gihRankZeroVelocity' for n in r['compatibility']))
    data={'library':c.write(),'assets':{aid:base64.b64encode((c.output/a['file']).read_bytes()).decode() for aid,a in c.assets.items()}};path=Path(tmp)/'velocity.grafetto-brushes.json';path.write_text(json.dumps(data));restored=convert.Catalog(Path(tmp)/'portable');convert.portable_bundle(path,restored);self.assertEqual(restored.brushes,c.brushes)
 def test_rank_zero_tilts_use_first_frame_without_movement_gate(self):
  for mode in ('xtilt','ytilt'):
   for extra in ('sel0:'+mode,'rank0:0 sel0:'+mode):
    with self.subTest(extra=extra),tempfile.TemporaryDirectory() as tmp:
     parsed=gih(pipe(2,2,header(2,extra)));self.assertEqual(parsed['mode'],'constant');self.assertEqual(parsed['rankZeroDemotion']['declaredMode'],mode)
     c=imported(tmp,(2,header(2,extra)));self.assertEqual(c.skipped,[]);r=c.brushes[0];self.assertEqual(r['descriptor']['tip']['animation']['mode'],'constant');self.assertNotIn('strokeInput',r['descriptor']['behavior']);self.assertTrue(any(n['feature']=='gihRankZeroTilt' for n in r['compatibility']))
     data={'library':c.write(),'assets':{aid:base64.b64encode((c.output/a['file']).read_bytes()).decode() for aid,a in c.assets.items()}};path=Path(tmp)/'tilt.grafetto-brushes.json';path.write_text(json.dumps(data));restored=convert.Catalog(Path(tmp)/'portable');convert.portable_bundle(path,restored);self.assertEqual(restored.brushes,c.brushes)
 def test_rank_zero_pressure_uses_first_frame_without_movement_gate(self):
  for extra in ('sel0:pressure','rank0:0 sel0:pressure'):
   with self.subTest(extra=extra),tempfile.TemporaryDirectory() as tmp:
    parsed=gih(pipe(2,2,header(2,extra)));self.assertEqual(parsed['mode'],'constant');self.assertEqual(parsed['rankZeroDemotion']['declaredMode'],'pressure')
    c=imported(tmp,(2,header(2,extra)));self.assertEqual(c.skipped,[]);r=c.brushes[0];self.assertEqual(r['descriptor']['tip']['animation']['mode'],'constant');self.assertNotIn('strokeInput',r['descriptor']['behavior']);self.assertTrue(any(n['feature']=='gihRankZeroPressure' for n in r['compatibility']))
    data={'library':c.write(),'assets':{aid:base64.b64encode((c.output/a['file']).read_bytes()).decode() for aid,a in c.assets.items()}};path=Path(tmp)/'pressure.grafetto-brushes.json';path.write_text(json.dumps(data));restored=convert.Catalog(Path(tmp)/'portable');convert.portable_bundle(path,restored);self.assertEqual(restored.brushes,c.brushes)
 def test_explicit_non_zero_rank_is_honoured(self):
  explicit=gih(pipe(2,2,header(2,'rank0:2 sel0:incremental')))
  self.assertEqual(explicit['mode'],'incremental')
  self.assertNotIn('rankZeroDemotion',explicit)
  self.assertNotIn('selectorRank',explicit)
  self.assertEqual(len(explicit['frames']),2)
  # Krita brushesCount=ncells/rank, index=seqNo%rank -> stride spaced frames.
  strided=gih(pipe(4,4,header(4,'rank0:2 sel0:incremental')))
  self.assertEqual(strided['mode'],'incremental')
  self.assertEqual(strided['selectorRank'],2)
  self.assertEqual(len(strided['frames']),2)
  self.assertEqual([f.getpixel((0,0))for f in strided['frames']],[255,255])
  self.assertNotIn('rankZeroDemotion',strided)
 def test_unsupported_rank_combinations_fail_explicitly(self):
  # 26c0abf15: a rank that does not divide ncells keeps Krita's native stride instead of failing.
  parsed=gih(pipe(6,2,header(6,'rank0:4 sel0:angular')))
  self.assertEqual((parsed['mode'],parsed['selectorRank'],parsed['cells'],len(parsed['frames'])),('angular',4,6,2))
  for count,extra in [(2,'rank0:0 sel0:random'),(2,'rank0:-1 sel0:incremental')]:
   with self.subTest(extra=extra),self.assertRaises(ValueError):gih(pipe(count,2,header(count,extra)))
 def test_demoted_angular_is_reported_and_never_claimed_supported(self):
  with tempfile.TemporaryDirectory() as tmp:
   c=imported(tmp,(2,'dim:1 ncells:2 rank0:0 sel0:angular'))
   self.assertEqual(c.skipped,[])
   record=c.brushes[0];d=record['descriptor']
   self.assertEqual(d['tip']['animation']['mode'],'dimensions')
   self.assertEqual(d['tip']['animation']['dimensions'],[{'mode':'angular','rank':1},{'mode':'constant','rank':1}])
   self.assertEqual(d['tip']['animation']['cursorPolicy'],'stroke-origin-v1')
   self.assertEqual(len(d['tip']['animation']['frames']),1)
   notes={n['feature']:n for n in record['compatibility']}
   self.assertEqual(notes['gihRankZeroAngular']['status'],'approximate')
   self.assertTrue(any('gihRankZeroAngular' in w for w in record['warnings']))
 def test_rank_zero_angular_qt_true_special_flags_fail_closed(self):
  raw=pipe(2,2,header(2,'rank0:0 sel0:angular'))
  for key in ('MaskingBrush/Enabled','Texture/Pattern/Enabled','PaintOpSettings/isAirbrushing','AirbrushOption/isAirbrushing','EraserMode','Krita/erase'):
   for value in ('yes','no','1'):
    for typed in (False,True):
     with self.subTest(key=key,value=value,typed=typed),tempfile.TemporaryDirectory() as tmp:
      text=base64.b64encode(value.encode()).decode() if typed else value;flag='<param name="'+key+'"'+(' type="bytearray"' if typed else '')+'>'+text+'</param>'
      p=Path(tmp)/'Own.kpp';p.write_bytes(kpp('<Brush type="gbr_brush" filename="own.gih"/>',resources=('<param name="PaintOpAction">2</param>' if key=='MaskingBrush/Enabled' else '')+flag));c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c,{'own.gih':raw})
      if key=='Texture/Pattern/Enabled':
       # 7f147a08b: an enabled texture without a pattern is Krita's identity, so only that flag imports.
       self.assertEqual(c.skipped,[]);record=c.brushes[0];notes={n['feature']:n['status'] for n in record['compatibility']}
       self.assertNotIn('texture',record['descriptor']);self.assertEqual(notes.get('nullTexture'),'supported');self.assertEqual(notes.get('gihRankZeroAngular'),'approximate')
       continue
      self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
 def test_demoted_incremental_is_reported(self):
  with tempfile.TemporaryDirectory() as tmp:
   c=imported(tmp,(2,'dim:1 ncells:2 sel0:incremental'))
   self.assertEqual(c.skipped,[])
   record=c.brushes[0]
   self.assertEqual(record['descriptor']['tip']['animation']['mode'],'constant')
   notes={n['feature']:n for n in record['compatibility']}
   self.assertIn('gihRankZeroSelection',notes)
   self.assertNotEqual(notes['gihRankZeroSelection']['status'],'supported')
   self.assertTrue(any('gihRankZeroSelection' in w for w in record['warnings']))
 def test_explicit_rank_keeps_incremental_mode_and_no_demotion_note(self):
  with tempfile.TemporaryDirectory() as tmp:
   c=imported(tmp,(2,'dim:1 ncells:2 rank0:2 sel0:incremental'))
   record=c.brushes[0]
   self.assertEqual(record['descriptor']['tip']['animation']['mode'],'incremental')
   self.assertFalse(any(n['feature'].startswith('gihRankZero')for n in record['compatibility']))
 def test_absent_sel0_is_the_krita_constant_default(self):
  # KisPipeBrushParasite::init() leaves selection[0] at Constant, so a header
  # without sel0 is a constant pipe: sanitize() has nothing to demote.
  plain=gih(pipe(2,2,header(2,'')))
  self.assertEqual(plain['mode'],'constant')
  self.assertEqual(len(plain['frames']),2)
  self.assertNotIn('rankZeroDemotion',plain)
  self.assertNotIn('selectorRank',plain)
  self.assertTrue(plain['defaultSelection'])
  # A declared rank stays inert under the constant selection (index 0).
  ranked=gih(pipe(4,4,header(4,'rank0:2')))
  self.assertEqual(ranked['mode'],'constant')
  self.assertEqual(len(ranked['frames']),4)
  self.assertNotIn('rankZeroDemotion',ranked)
  self.assertNotIn('selectorRank',ranked)
 def test_absent_sel0_reports_the_default_instead_of_a_demotion(self):
  with tempfile.TemporaryDirectory() as tmp:
   c=imported(tmp,(2,'dim:1 ncells:2'))
   self.assertEqual(c.skipped,[])
   record=c.brushes[0]
   self.assertEqual(record['descriptor']['tip']['animation']['mode'],'constant')
   notes={n['feature']:n for n in record['compatibility']}
   self.assertIn('gihDefaultSelection',notes)
   self.assertEqual(notes['gihDefaultSelection']['status'],'supported')
   self.assertFalse(any(n['feature'].startswith('gihRankZero')for n in record['compatibility']))
   self.assertFalse(any('gihRankZero' in w for w in record['warnings']))
 def test_unknown_sel0_falls_back_to_the_krita_constant_default(self):
  # KisPipeBrushParasite's parser knows exactly incremental/angular/random/
  # pressure/xtilt/ytilt/velocity. Every other sel value lands in its else
  # branch and becomes Constant, so Krita paints the first frame.
  for value in ('weird','Constant','Incremental'):
   with self.subTest(sel0=value):
    result=gih(pipe(2,2,header(2,'sel0:'+value)))
    self.assertEqual(result['mode'],'constant')
    self.assertEqual(len(result['frames']),2)
    self.assertNotIn('rankZeroDemotion',result)
    self.assertNotIn('selectorRank',result)
    self.assertEqual(result['unknownSelection'],value)
  # An explicit lowercase constant is what Krita ends up with anyway.
  explicit=gih(pipe(2,2,header(2,'sel0:constant')))
  self.assertEqual(explicit['mode'],'constant')
  self.assertNotIn('unknownSelection',explicit)
 def test_krita_sel_prefix_integer_conversion_and_order(self):
  # QStringView::toInt returns zero when the suffix is empty, non-numeric or
  # outside int32. Distinct keys are applied in order; sel1 is out of range.
  for key in ('sel','selection','selgarbage','sel+0','sel2147483648'):
   with self.subTest(key=key):
    result=gih(pipe(2,2,header(2,'rank0:2 '+key+':pressure')))
    self.assertEqual(result['mode'],'pressure')
    self.assertNotIn('defaultSelection',result)
  result=gih(pipe(2,2,header(2,'rank0:2 sel0:random selgarbage:pressure sel1:angular')))
  self.assertEqual(result['mode'],'pressure')
  result=gih(pipe(2,2,header(2,'rank0:2 selgarbage:pressure sel0:random')))
  self.assertEqual(result['mode'],'random')
  self.assertTrue(gih(pipe(2,2,header(2,'rank0:2 sel1:random')))['defaultSelection'])
 def test_dim_is_initially_zero_and_selection_is_processed_in_order(self):
  # KisPipeBrushParasite starts dim at 0. A selection seen before dim is
  # ignored, and an absent dim leaves the brush-index loop empty.
  for extra in ('ncells:2 rank0:2 sel0:random',
                'ncells:2 rank0:2 sel0:angular dim:1',
                'ncells:2 sel0:random rank0:2 dim:1'):
   with self.subTest(extra=extra):
    result=gih(pipe(2,2,extra))
    self.assertEqual(result['mode'],'constant')
    self.assertTrue(result['defaultSelection'])
    self.assertNotIn('rankZeroDemotion',result)
  result=gih(pipe(2,2,'ncells:2 sel0:angular dim:1 rank0:2 sel:pressure'))
  self.assertEqual(result['mode'],'pressure')
  self.assertNotIn('defaultSelection',result)
  with tempfile.TemporaryDirectory() as tmp:
   c=imported(tmp,(2,'ncells:2 rank0:2 sel0:random'))
   self.assertEqual(c.skipped,[])
   self.assertEqual(c.brushes[0]['descriptor']['tip']['animation']['mode'],'constant')
   note=next(n for n in c.brushes[0]['compatibility'] if n['feature']=='gihDefaultSelection')
   self.assertEqual(note['status'],'supported')
 def test_invalid_dimension_is_clamped_to_one_like_krita(self):
  # QStringView::toInt yields zero for invalid/overflow text; Krita replaces
  # anything outside 1..4 with one before reading later selector keys.
  for value in ('0','-1','5','bogus','2147483648'):
   with self.subTest(dim=value):
    data=pipe(2,2,'ncells:2 dim:'+value+' rank0:2 sel0:pressure')
    self.assertEqual(gih(data)['mode'],'pressure')
    with tempfile.TemporaryDirectory() as tmp:
     c=imported(tmp,(2,'ncells:2 dim:'+value+' rank0:2 sel0:pressure'))
     self.assertEqual(c.skipped,[])
     self.assertEqual(c.brushes[0]['descriptor']['tip']['animation']['mode'],'pressure')
  self.assertEqual(gih(pipe(2,2,'ncells:2 sel0:random dim:0 rank0:2'))['mode'],'constant')
  # 44f1d4c9e: after dim is clamped to one, Krita ignores sel1 and the rank1 slot is unused.
  self.assertEqual(gih(pipe(2,2,'ncells:2 dim:5 rank0:2 sel0:pressure rank1:2 sel1:random'))['mode'],'pressure')
 def test_explicit_zero_ncells_has_zero_frame_stride(self):
  # Krita clamps ncells:0 to 1, then brushesCount[0] = 1 / rank0 = 0.
  # Neither pressure nor incremental changes the resulting index (zero).
  for mode in ('pressure','incremental'):
   with self.subTest(mode=mode):
    head='dim:1 ncells:0 rank0:2 sel0:'+mode
    result=gih(pipe(2,2,head))
    self.assertEqual(result['mode'],'constant')
    self.assertEqual(result['zeroStrideSelection'],mode)
    self.assertEqual([f.getpixel((1,0)) for f in result['frames']],[128,129])
    with tempfile.TemporaryDirectory() as tmp:
     c=imported(tmp,(2,head))
     self.assertEqual(c.skipped,[])
     self.assertEqual(c.brushes[0]['descriptor']['tip']['animation']['mode'],'constant')
     self.assertTrue(any(n['feature']=='gihZeroStride' for n in c.brushes[0]['compatibility']))
  for mode in ('random','angular','xtilt'):
   self.assertEqual(gih(pipe(2,2,'dim:1 ncells:0 rank0:2 sel0:'+mode))['cells'],1)
  self.assertEqual(gih(pipe(2,2,'dim:1 ncells:0 rank0:1 sel0:pressure'))['selectorRank'],1)
 def test_missing_ncells_zero_stride_and_saved_record_identity(self):
  for mode in ('pressure','incremental'):
   with self.subTest(mode=mode),tempfile.TemporaryDirectory() as tmp:
    head='dim:1 rank0:2 sel0:'+mode
    result=gih(pipe(2,2,head))
    self.assertEqual(result['mode'],'constant')
    self.assertTrue(result['zeroStrideMissingCells'])
    (Path(tmp)/'new').mkdir();(Path(tmp)/'old').mkdir()
    new=imported(Path(tmp)/'new',(2,head))
    old=imported(Path(tmp)/'old',(2,'dim:1 ncells:2 rank0:2 sel0:'+mode))
    self.assertEqual(new.skipped,[]);self.assertEqual(old.skipped,[])
    self.assertEqual(new.brushes[0]['descriptor']['tip']['animation']['mode'],'constant')
    self.assertEqual(old.brushes[0]['descriptor']['tip']['animation']['mode'],mode)
    self.assertNotEqual(new.brushes[0]['descriptor']['id'],old.brushes[0]['descriptor']['id'])
    library=old.write()
    envelope={'library':library,'assets':{aid:base64.b64encode((old.output/asset['file']).read_bytes()).decode() for aid,asset in old.assets.items()}}
    bundle=Path(tmp)/'saved.json';bundle.write_text(json.dumps(envelope))
    restored=convert.Catalog(Path(tmp)/'restored');convert.portable_bundle(bundle,restored)
    self.assertEqual(restored.brushes,old.brushes)
 def test_missing_ncells_other_ranks_and_unsupported_effects(self):
  for mode in ('pressure','incremental'):
   for rank in (1,3,256):
    with self.subTest(mode=mode,rank=rank):
     result=gih(pipe(2,2,'dim:1 rank0:%d sel0:%s'%(rank,mode)))
     self.assertEqual(result['mode'],'constant')
     self.assertTrue(result['zeroStrideMissingCells'])
  for mode in ('random','angular','velocity','xtilt','ytilt'):
   parsed=gih(pipe(2,2,'dim:1 rank0:2 sel0:'+mode))
   self.assertEqual(parsed['cells'],0)
   self.assertEqual(parsed['mode'],mode)
  self.assertTrue(gih(pipe(2,2,'dim:1 rank0:2 sel:angular sel0:constant'))['overwrittenAngular'])
 def test_four_axis_overwritten_angular_preserves_strides(self):
  head='dim:4 ncells:16 rank0:2 rank1:2 rank2:2 rank3:2 sel0:angular sel0:pressure'
  with tempfile.TemporaryDirectory() as tmp:
   c=imported(tmp,(16,head))
   self.assertEqual(c.skipped,[])
   animation=c.brushes[0]['descriptor']['tip']['animation']
   self.assertEqual(animation['dimensions'],[{'mode':'pressure','rank':2},*([{'mode':'constant','rank':2}]*3),{'mode':'angular','rank':1}])
   self.assertEqual(animation['cursorPolicy'],'stroke-origin-v1')
 def test_overwritten_angular_keeps_native_movement_gate(self):
  # The last selector chooses the frame; a unit Angular axis preserves the gate.
  for final in ('pressure','incremental','random','velocity','xtilt','ytilt'):
   with self.subTest(final=final), tempfile.TemporaryDirectory() as tmp:
    head='dim:1 ncells:2 rank0:2 sel:angular sel0:'+final
    c=imported(tmp,(2,head))
    self.assertEqual(c.skipped,[])
    animation=c.brushes[0]['descriptor']['tip']['animation']
    self.assertEqual(animation['dimensions'],[{'mode':final,'rank':2},{'mode':'angular','rank':1}])
    self.assertEqual(animation['cursorPolicy'],'stroke-origin-v1')
  head='dim:1 ncells:2 rank0:2 sel:angular sel0:constant'
  parsed=gih(pipe(2,2,head));self.assertEqual(parsed['mode'],'constant');self.assertTrue(parsed['overwrittenAngular'])
  with tempfile.TemporaryDirectory() as tmp:
   c=imported(tmp,(2,head));self.assertEqual(c.skipped,[]);r=c.brushes[0];a=r['descriptor']['tip']['animation'];self.assertEqual(a['mode'],'dimensions');self.assertEqual(len(a['frames']),1);self.assertTrue(any(n['feature']=='gihOverwrittenAngular' and n['status']=='approximate' for n in r['compatibility']))
   data={'library':c.write(),'assets':{aid:base64.b64encode((c.output/a['file']).read_bytes()).decode() for aid,a in c.assets.items()}};p=Path(tmp)/'overwritten.json';p.write_text(json.dumps(data));restored=convert.Catalog(Path(tmp)/'portable');convert.portable_bundle(p,restored);self.assertEqual(restored.brushes,c.brushes)
  for key in ('MaskingBrush/Enabled','PaintOpSettings/isAirbrushing'):
   with self.subTest(key=key),tempfile.TemporaryDirectory() as tmp:
    p=Path(tmp)/'own.kpp';p.write_bytes(kpp('<Brush type="gbr_brush" filename="own.gih"/>',resources=('<param name="PaintOpAction">2</param>' if key=='MaskingBrush/Enabled' else '')+'<param name="'+key+'">yes</param>'));c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c,{'own.gih':pipe(2,2,head)});self.assertEqual(c.brushes,[]);self.assertTrue(c.skipped)
  # Angular seen before dim or on another axis was never active in Krita.
  self.assertEqual(gih(pipe(2,2,'sel:angular dim:1 ncells:2 rank0:2 sel0:pressure'))['mode'],'pressure')
  self.assertEqual(gih(pipe(2,2,'dim:1 ncells:2 rank0:2 sel1:angular sel0:pressure'))['mode'],'pressure')
  self.assertEqual(gih(pipe(2,2,'dim:1 ncells:2 rank0:2 sel:pressure sel0:angular'))['mode'],'angular')
 def test_multidimensional_headers_apply_ordered_rank_and_selector_writes(self):
  header = ('rank0:2 sel0:angular dim:2 ncells:6 rank1:2 rank+1:3 '
            'sel0:pressure sel1:angular sel1:random')
  parsed = gih(pipe(6, 6, header))
  self.assertEqual(parsed['dimensions'], [
      {'mode': 'pressure', 'rank': 2},
      {'mode': 'random', 'rank': 3},
      {'mode': 'angular', 'rank': 1},
  ])
 def test_unknown_sel0_keeps_every_frame_and_the_declared_rank_inert(self):
  # The rank is inert under the constant selection (selectPost keeps index 0),
  # so Krita accepts any rank with an unrecognized sel0.
  ranked=gih(pipe(4,4,header(4,'rank0:2 sel0:weird')))
  self.assertEqual(ranked['mode'],'constant')
  self.assertEqual(len(ranked['frames']),4)
  self.assertNotIn('rankZeroDemotion',ranked)
  self.assertNotIn('selectorRank',ranked)
 def test_random_selection_with_a_zero_rank_is_rejected(self):
  # Krita's sanitize() demotes only incremental/angular, so a random selection
  # with rank0=0 survives and selectPost() then asks the random source for the
  # empty range 0..-1. There is no defined frame, so it is not guessed.
  for selector in ('rank0:0 sel0:random','sel0:random'):
   with self.subTest(selector=selector),self.assertRaisesRegex(ValueError,'Boost uniform_smallint precondition'):
    gih(pipe(2,2,header(2,selector)))
 def test_unknown_sel0_reports_the_krita_constant_fallback(self):
  with tempfile.TemporaryDirectory() as tmp:
   c=imported(tmp,(2,'dim:1 ncells:2 sel0:weird'))
   self.assertEqual(c.skipped,[])
   record=c.brushes[0]
   self.assertEqual(record['descriptor']['tip']['animation']['mode'],'constant')
   notes={n['feature']:n for n in record['compatibility']}
   self.assertIn('gihUnknownSelection',notes)
   self.assertEqual(notes['gihUnknownSelection']['status'],'supported')
   self.assertFalse(any(n['feature'].startswith('gihRankZero')for n in record['compatibility']))
