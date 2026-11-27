import copy
import unittest

from convert import validate_portable_profile
from independent_mask190 import independent_mask190_scope


def candidate():
    child={'version':260,'model':'stamp','tip':{'kind':'round'},'paperInteraction':0,'behavior':{'version':2}}
    return {'version':260,'model':'stamp','tip':{'kind':'round'},'behavior':{'version':2,'dual':{
        'brush':child,'blendMode':'multiply','sampling':'independent',
        'sizePolicy':{'kind':'master260','coefficient':.001,'maxDiameter':3000}}}}


class MasterSize260WipTests(unittest.TestCase):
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
