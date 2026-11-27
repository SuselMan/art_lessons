import copy
import tempfile
import unittest
from pathlib import Path

from convert import validate_portable_profile
from independent_mask190 import independent_mask190_scope
from master_size260 import build_master260_candidate


def candidate():
    child={'version':260,'model':'stamp','tip':{'kind':'round'},'paperInteraction':0,'sizeByPressure':[[0,0],[1,1]],'behavior':{'version':2}}
    return {'version':260,'model':'stamp','tip':{'kind':'round'},'sizeByPressure':[[0,0],[1,1]],'behavior':{'version':2,'dual':{
        'brush':child,'blendMode':'multiply','sampling':'independent',
        'sizePolicy':{'kind':'master260','coefficient':.001,'maxDiameter':3000}}}}


class MasterSize260WipTests(unittest.TestCase):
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
        with self.assertRaisesRegex(ValueError,'experimental'):validate_portable_profile(result)

    def test_constructor_captures_ratio_and_keeps_input_unchanged(self):
        source=candidate();parent=copy.deepcopy(source);child=parent['behavior'].pop('dual')['brush']
        parent['version']=child['version']=190
        prior=copy.deepcopy((parent,child))
        small=build_master260_candidate(parent,child,'multiply',.001,b'source')
        large=build_master260_candidate(parent,child,'multiply',10,b'source')
        self.assertEqual((parent,child),prior)
        self.assertEqual(small['behavior']['dual']['sizePolicy']['maxDiameter'],3000)
        self.assertNotEqual(small['id'],large['id'])
        with self.assertRaisesRegex(ValueError,'experimental'):validate_portable_profile(small)

    def test_policy_scope_and_public_fail_closed(self):
        root=candidate()
        self.assertTrue(independent_mask190_scope(root))
        with self.assertRaisesRegex(ValueError,'experimental'):validate_portable_profile(root)
        for key,value in [('coefficient',0),('coefficient',float('nan')),('maxDiameter',3001)]:
            bad=copy.deepcopy(root);bad['behavior']['dual']['sizePolicy'][key]=value
            self.assertFalse(independent_mask190_scope(bad))
        bad=copy.deepcopy(root);bad['tip']['animation']={}
        self.assertFalse(independent_mask190_scope(bad))


if __name__=='__main__':unittest.main()
