"""Candidate importer tests only; no production renderer is admitted."""
import base64,copy,io,tempfile,unittest,xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image
from brush_contract import Catalog,finalize_identity
from native_particle_mask212 import lower_particle_mask212,particle_mask212_scope
from test_krita import kpp

TIP='<Brush type="auto_brush"><MaskGenerator id="default" type="circle" diameter="40" ratio="1" hfade="1" vfade="1" spikes="2" antialiasEdges="1"/></Brush>'
def raw(extra=''):
 return kpp(engine='particlebrush',resources='<param name="MaskingBrush/Enabled">true</param><param name="MaskingBrush/Preset/brush_definition"><![CDATA['+TIP+']]></param>'+extra,implicit_action=True)
def candidate(data,catalog):
 image=Image.open(io.BytesIO(data));image.load();root=ET.fromstring(image.info['preset']);params={p.get('name'):p.text or '' for p in root.findall('param')}
 return lower_particle_mask212(data,root,params,'own.kpp',catalog,{})
class ParticleMask212Wip(unittest.TestCase):
 def test_qbytearray_child_is_decoded_once(self):
  encoded=base64.b64encode(TIP.encode()).decode()
  data=kpp(engine='particlebrush',resources='<param name="MaskingBrush/Enabled">true</param><param type="bytearray" name="MaskingBrush/Preset/brush_definition">'+encoded+'</param>',implicit_action=True)
  with tempfile.TemporaryDirectory()as tmp:
   from krita_import import convert_krita
   path=Path(tmp)/'particle.kpp';path.write_bytes(data);catalog=Catalog(Path(tmp)/'out')
   convert_krita(path,catalog);self.assertEqual(catalog.brushes[0]['descriptor']['version'],212)
 def test_master_and_resource_size_are_independent_of_parent_placeholder(self):
  cases=[('',1),('<param name="MaskingBrush/MasterSizeCoeff">2.5</param>',2.5),('<param name="MaskingBrush/MasterSizeCoeff">4800</param>',3000),('<param name="MaskingBrush/UseMasterSize">false</param>',40)]
  with tempfile.TemporaryDirectory()as tmp:
   for i,(extra,size) in enumerate(cases):
    data=raw(extra);result=candidate(data,Catalog(Path(tmp)/str(i)));d=result['descriptor'];dual=d['behavior']['dual']
    self.assertEqual(d['version'],212);self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken');self.assertEqual(dual['sizePolicy'],{'kind':'resource','diameter':size});self.assertEqual(dual['brush']['version'],190);self.assertEqual(finalize_identity(copy.deepcopy(d),data)['id'],d['id'])
 def test_scope_does_not_relax_old_root_or_child_contract(self):
  with tempfile.TemporaryDirectory() as tmp:
   d=candidate(raw(),Catalog(Path(tmp)))['descriptor'];self.assertTrue(particle_mask212_scope(d))
   changes=[lambda x:x.update(version=134),lambda x:x['behavior'].update(timing={}),lambda x:x['behavior']['dual'].update(sampling='inline'),lambda x:x['behavior']['dual']['sizePolicy'].update(diameter=0),lambda x:x['behavior']['dual']['brush'].update(version=189),lambda x:x['behavior']['rendering'].update(accumulation='directOver'),lambda x:x['particle'].update(count=501)]
   changes.append(lambda x:x['behavior']['dual']['brush']['tip'].update(color={'gradient':{}}))
   changes.append(lambda x:x['behavior']['dual']['brush']['behavior'].update(taper={'start':0,'end':.2,'size':1,'opacity':1,'pressure':False}))
   for change in changes:
    bad=copy.deepcopy(d);change(bad);self.assertFalse(particle_mask212_scope(bad))
 def test_eraser_mode_keeps_the_native_mask_independent(self):
  with tempfile.TemporaryDirectory() as tmp:
   data=raw('<param name="EraserMode">true</param>')
   desc=candidate(data,Catalog(Path(tmp)))['descriptor']
   self.assertTrue(particle_mask212_scope(desc))
   self.assertIs(desc['behavior']['erase'],True)
   self.assertNotIn('erase',desc['behavior']['dual']['brush']['behavior'])
 def test_rejects_build_up_timer_and_invalid_master(self):
  samples=['<param name="PaintOpAction">1</param>','<param name="PaintOpSettings/isAirbrushing">true</param>','<param name="MaskingBrush/MasterSizeCoeff">0</param>','<param name="MaskingBrush/MaskingCompositeOp">unsupported</param>']
  with tempfile.TemporaryDirectory()as tmp:
   for i,extra in enumerate(samples):
    with self.subTest(extra=extra),self.assertRaises(ValueError):candidate(raw(extra),Catalog(Path(tmp)/str(i)))
if __name__=='__main__':unittest.main()
