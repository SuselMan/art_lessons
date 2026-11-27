import copy
import unittest

from round_marker258 import has_round_marker258_scope
import test_krita_round


class RoundMarker258ScopeTests(unittest.TestCase):
    def test_imported_root_and_rejected_extended_fields(self):
        source=test_krita_round.RoundMarkerTests().read()['descriptor']
        source['version']=258
        self.assertTrue(has_round_marker258_scope(source))
        for path,value in [
            (('behavior','rendering','blendMode'),'multiply'),
            (('behavior','dual'),{'brush':{}}),
            (('behavior','spacing','dynamics'),[]),
            (('tip','profile','antialias'),False),
            (('sizeByPressure',),[[0,2],[1,2]]),
            (('pressureSmoothingPx',),1),
            (('version',),True),
        ]:
            candidate=copy.deepcopy(source)
            obj=candidate
            for key in path[:-1]:obj=obj[key]
            obj[path[-1]]=value
            self.assertFalse(has_round_marker258_scope(candidate),path)

if __name__=='__main__':unittest.main()
