import base64, json, tempfile, unittest
from pathlib import Path
import convert
from krita_import import convert_krita
from test_krita import kpp

class RectangleTests(unittest.TestCase):
 def brush(self, generator, shape, extra='', params=None):
  definition=f'<Brush type="auto_brush"><MaskGenerator id="{generator}" type="{shape}" ratio=".6" diameter="40" spikes="2" antialiasEdges="1" hfade=".4" vfade=".8" {extra}/></Brush>'
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp)/'Authored.kpp';p.write_bytes(kpp(definition,resources=''.join('<param name="'+k+'"><![CDATA['+v+']]></param>'for k,v in(params or{}).items())));c=convert.Catalog(Path(tmp)/'out');convert_krita(p,c)
   self.assertEqual(c.skipped,[])
   d=c.brushes[0]['descriptor'];convert.validate_portable_profile(d)
   return d
 def test_gaussian_rectangle_and_ellipse_preserve_independent_fades(self):
  for shape in ('rect','circle'):
   d=self.brush('gauss',shape);p=d['tip']['profile']
   self.assertEqual(p['kind'],'gaussian2D');self.assertEqual(p['shape'],'rectangle'if shape=='rect'else'ellipse')
   self.assertEqual((p['horizontalFade'],p['verticalFade']),(.4,.8));self.assertTrue(p['antialias']);self.assertGreaterEqual(d['version'],78)
 def test_soft_rectangle_uses_separable_curve(self):
  d=self.brush('soft','rect','softness=".7" curve="0,1;1,0"')
  self.assertEqual(d['tip']['profile']['kind'],'curveRectangle');self.assertGreaterEqual(d['version'],79)
 def test_curve_rectangle_table_uses_native_rectangle_grid(self):
  # Native rectangle: floatTransfer(R+1) over R intervals, indices 0..R read;
  # native circle: floatTransfer(R+2) over R+1 intervals.
  from krita_import import radial_curve_samples
  from softness_curve import raw_softness_basis
  r,rect=radial_curve_samples('0,1;1,0',20,rectangle=True)
  _,circle=radial_curve_samples('0,1;1,0',20)
  self.assertEqual((r,len(rect),len(circle)),(80,82,82))
  for i in range(r+1):self.assertAlmostEqual(rect[i],1-i/r,places=14)
  self.assertEqual((rect[r],rect[r+1]),(0,0))
  self.assertAlmostEqual(circle[r],1/(r+1),places=14)
  # Centre of the native rectangle is fully opaque: blend=t0*(1-tR)*t0*(1-tR)=1.
  self.assertEqual(int((1-rect[0]*(1-rect[r])*rect[0]*(1-rect[r]))*255),0)
  _,identity=radial_curve_samples('0,0;1,1',1,rectangle=True)
  self.assertEqual(identity,[0,.25,.5,.75,1,1])
  zero,one=raw_softness_basis('0,1;1,0',4,rectangle=True)
  self.assertEqual(one,(1,.75,.5,.25,0,0));self.assertEqual((zero[0],zero[2],zero[4],zero[5]),(1,0,0,0))
  for params,stride in [(None,4),({'PressureSoftness':'true','SoftnessValue':'1'},8)]:
   definition='<Brush type="auto_brush"><MaskGenerator id="soft" type="rect" ratio="1" diameter="20" spikes="2" antialiasEdges="1" hfade=".5" vfade=".5" softness_curve="0,1;1,0"/></Brush>'
   with tempfile.TemporaryDirectory() as tmp:
    path=Path(tmp)/'Grid.kpp';path.write_bytes(kpp(definition,resources=''.join('<param name="'+k+'"><![CDATA['+v+']]></param>'for k,v in(params or{}).items())));c=convert.Catalog(Path(tmp)/'out');convert_krita(path,c);library=c.write()
    profile=c.brushes[0]['descriptor']['tip']['profile'];self.assertEqual(profile['resolution'],80)
    raw=(c.output/next(a for a in library['assets'] if a['id']==profile['lookup'])['file']).read_bytes()
    lo,span=profile.get('minimum',0),profile.get('span',1)
    value=lambda i:lo+span*int.from_bytes(raw[i*stride+stride-4:(i+1)*stride],'big')/0xffffffff
    self.assertAlmostEqual(value(80),0,places=9)  # curve(1), not curve(80/81)
    self.assertAlmostEqual(value(40),.5,places=9)
 def test_new_profile_requires_its_revision(self):
  d=self.brush('gauss','rect');d['version']=77
  with self.assertRaises(ValueError):convert.validate_portable_profile(d)

 def test_native190_dual_preserves_procedural_rectangle_profiles(self):
  child='<Brush type="auto_brush"><MaskGenerator id="default" type="circle" ratio="1" diameter="20" spikes="2"/></Brush>'
  params={'PaintOpAction':'2','MaskingBrush/Enabled':'true','MaskingBrush/Preset/brush_definition':child}
  for generator,extra in [('gauss',''),('soft','softness_curve="0,1;1,0"')]:
   d=self.brush(generator,'rect',extra,params)
   self.assertEqual(d['version'],190);self.assertEqual(d['tip']['kind'],'procedural')
   self.assertEqual(d['tip']['profile']['kind'],'gaussian2D' if generator=='gauss' else 'curveRectangle')
   self.assertEqual(d['behavior']['dual']['sampling'],'independent');self.assertEqual(d['behavior']['dual']['brush']['version'],190)
   with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);definition=f'<Brush type="auto_brush"><MaskGenerator id="{generator}" type="rect" ratio=".6" diameter="40" spikes="2" antialiasEdges="1" hfade=".4" vfade=".8" {extra}/></Brush>'
    options='<param name="PaintOpAction">2</param><param name="MaskingBrush/Enabled">true</param><param name="MaskingBrush/Preset/brush_definition"><![CDATA['+child+']]></param>'
    source=root/'own.kpp';source.write_bytes(kpp(definition,resources=options));c=convert.Catalog(root/'native');convert_krita(source,c);self.assertEqual(c.skipped,[]);library=c.write()
    env={'library':library,'assets':{a['id']:base64.b64encode((c.output/a['file']).read_bytes()).decode() for a in library['assets']}};path=root/'portable.json';path.write_text(json.dumps(env));out=convert.Catalog(root/'portable');convert.portable_bundle(path,out);self.assertEqual(out.brushes,c.brushes)
