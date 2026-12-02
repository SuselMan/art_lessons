import copy
import tempfile
import unittest
from pathlib import Path

from convert import validate_portable_profile
from independent_mask190 import independent_mask190_scope
from master_size260 import build_master260_candidate


def candidate():
    tip={'kind':'procedural','aspect':1,'angle':0,'rotation':'fixed','profile':{'kind':'standard','shape':'ellipse'}}
    child={'version':260,'model':'stamp','tip':copy.deepcopy(tip),'paperInteraction':0,'sizeByPressure':[[0,0],[1,1]],'behavior':{'version':2,'rendering':{'blendMode':'normal','accumulation':'alphaDarken'}}}
    return {'version':260,'model':'stamp','tip':tip,'sizeByPressure':[[0,0],[1,1]],'behavior':{'version':2,'rendering':{'blendMode':'normal','accumulation':'alphaDarken'},'dual':{
        'brush':child,'blendMode':'multiply','sampling':'independent',
        'sizePolicy':{'kind':'master260','coefficient':.001,'maxDiameter':3000}}}}


class MasterSize260WipTests(unittest.TestCase):
    def test_public_import_matches_prototype_from_original_kpp(self):
        from native_mask190 import lower_pair
        from krita_import import _preset_impl,convert_krita
        from brush_contract import Catalog
        from test_krita_size_strength import authored
        settings={'PaintOpAction':'2','MaskingBrush/Enabled':'true','MaskingBrush/UseMasterSize':'true',
                  'MaskingBrush/Preset/brush_definition':
                  '<Brush type="auto_brush" spacing=".1"><MaskGenerator type="circle" ratio="1" diameter="20"/></Brush>'}
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for coefficient in ('.001','10'):
                raw=authored({**settings,'MaskingBrush/MasterSizeCoeff':coefficient})
                row=lower_pair(raw,'own.kpp',Catalog(root/('proto'+coefficient)),{},_preset_impl,{},allow_master260=True)
                self.assertEqual(row['descriptor']['version'],260)
                self.assertTrue(any(n['feature']=='maskingMasterSize260' and n['status']=='approximate' for n in row['compatibility']))
                self.assertEqual(row['descriptor']['behavior']['dual']['sizePolicy']['coefficient'],float(coefficient))
                path=root/(coefficient+'.kpp');path.write_bytes(raw)
                public=Catalog(root/('public'+coefficient));convert_krita(path,public)
                self.assertEqual(public.skipped,[])
                actual=public.brushes[0]['descriptor']
                self.assertEqual(actual['version'],260)
                self.assertEqual(actual['behavior']['dual']['sizePolicy'],row['descriptor']['behavior']['dual']['sizePolicy'])
                repeat=Catalog(root/('repeat'+coefficient));convert_krita(path,repeat)
                self.assertEqual(repeat.brushes[0]['descriptor']['id'],actual['id'])

    def test_timed_and_outside_scope_stay_rejected(self):
        from krita_import import convert_krita
        from brush_contract import Catalog
        from test_krita_size_strength import authored
        settings={'PaintOpAction':'2','MaskingBrush/Enabled':'true','MaskingBrush/UseMasterSize':'true',
                  'MaskingBrush/MasterSizeCoeff':'10','MaskingBrush/Preset/brush_definition':
                  '<Brush type="auto_brush" spacing=".1"><MaskGenerator type="circle" ratio="1" diameter="20"/></Brush>'}
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for name,extra in [('timed',{'PaintOpSettings/isAirbrushing':'true'}),('too_large',{'MaskingBrush/MasterSizeCoeff':'100001'}),('zero',{'MaskingBrush/MasterSizeCoeff':'0'})]:
                path=root/(name+'.kpp');path.write_bytes(authored({**settings,**extra}))
                catalog=Catalog(root/('out-'+name));convert_krita(path,catalog)
                self.assertFalse(catalog.brushes);self.assertTrue(catalog.skipped)

    def test_public_qvariant_master_flag_and_nonfinite_coefficient(self):
        from krita_import import convert_krita
        from brush_contract import Catalog
        from test_krita_size_strength import authored
        settings={'PaintOpAction':'2','MaskingBrush/Enabled':'true',
                  'MaskingBrush/Preset/brush_definition':
                  '<Brush type="auto_brush" spacing=".1"><MaskGenerator type="circle" ratio="1" diameter="20"/></Brush>'}
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            # KisPropertiesConfiguration::getBool is QVariant::toBool: "yes" is true.
            imported=[]
            for i,flag in enumerate(('yes','true')):
                path=root/('flag'+str(i)+'.kpp');path.write_bytes(authored({**settings,'MaskingBrush/UseMasterSize':flag,'MaskingBrush/MasterSizeCoeff':'10'}))
                catalog=Catalog(root/('flag'+str(i)));convert_krita(path,catalog)
                self.assertEqual(catalog.skipped,[]);imported.append(catalog.brushes[0]['descriptor']['behavior']['dual']['sizePolicy'])
            self.assertEqual(imported[0],imported[1]);self.assertEqual(imported[0]['coefficient'],10)
            path=root/'inf.kpp';path.write_bytes(authored({**settings,'MaskingBrush/UseMasterSize':'true','MaskingBrush/MasterSizeCoeff':'1e309'}))
            catalog=Catalog(root/'inf');convert_krita(path,catalog)
            self.assertEqual(catalog.brushes,[]);self.assertTrue(catalog.skipped)

    def test_real_lowered_pixel_pair_reaches_closed_prototype_scope(self):
        from native_mask190 import lower_pair
        from krita_import import _preset_impl
        from brush_contract import Catalog
        from test_krita_size_strength import authored
        settings={'PaintOpAction':'2','MaskingBrush/Enabled':'true','MaskingBrush/UseMasterSize':'true',
                  'MaskingBrush/MasterSizeCoeff':'1','MaskingBrush/Preset/brush_definition':
                  '<Brush type="auto_brush" spacing=".1"><MaskGenerator type="circle" ratio="1" diameter="20"/></Brush>'}
        raw=authored(settings)
        with tempfile.TemporaryDirectory() as tmp:
            parent=lower_pair(raw,'own.kpp',Catalog(Path(tmp)/'out'),{},_preset_impl,{})['descriptor']
            child=parent['behavior']['dual']['brush']
            result=build_master260_candidate(parent,child,'multiply',.001,raw)
        self.assertTrue(independent_mask190_scope(result))
        self.assertEqual(result['behavior']['dual']['sizePolicy']['coefficient'],.001)
        validate_portable_profile(result)

    def test_constructor_captures_ratio_and_keeps_input_unchanged(self):
        source=candidate();parent=copy.deepcopy(source);child=parent['behavior'].pop('dual')['brush']
        parent['version']=child['version']=190
        prior=copy.deepcopy((parent,child))
        small=build_master260_candidate(parent,child,'multiply',.001,b'source')
        large=build_master260_candidate(parent,child,'multiply',10,b'source')
        self.assertEqual((parent,child),prior)
        self.assertEqual(small['behavior']['dual']['sizePolicy']['maxDiameter'],3000)
        self.assertNotEqual(small['id'],large['id'])
        with self.assertRaises(ValueError):validate_portable_profile(small)

    def test_policy_scope_and_public_fail_closed(self):
        root=candidate()
        self.assertTrue(independent_mask190_scope(root))
        with self.assertRaises(ValueError):validate_portable_profile(root)
        for key,value in [('coefficient',0),('coefficient',float('nan')),('maxDiameter',3001)]:
            bad=copy.deepcopy(root);bad['behavior']['dual']['sizePolicy'][key]=value
            self.assertFalse(independent_mask190_scope(bad))
        bad=copy.deepcopy(root);bad['tip']['animation']={}
        self.assertFalse(independent_mask190_scope(bad))


if __name__=='__main__':unittest.main()
