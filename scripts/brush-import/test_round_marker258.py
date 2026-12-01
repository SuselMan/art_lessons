import copy
import json
from pathlib import Path
import tempfile
import unittest

from round_marker258 import has_round_marker258_scope
import test_krita_round


class RoundMarker258ScopeTests(unittest.TestCase):
    def test_imported_root_and_rejected_extended_fields(self):
        source=test_krita_round.RoundMarkerTests().read()['descriptor']
        source['version']=258
        self.assertTrue(has_round_marker258_scope(source))
        for path,value in [
            (('behavior','rendering','blendMode'),'unmapped-composite'),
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

    def test_public_scope_eraser_pressure_spacing_and_timer_boundaries(self):
        reader=test_krita_round.RoundMarkerTests()
        eraser=reader.read({'EraserMode':'yes'})['descriptor']
        self.assertEqual(eraser['version'],258)
        self.assertIs(eraser['behavior']['erase'],True)
        dynamic=reader.read({'PressureSpacing':'true','SpacingSensor':'<params id="pressure"/>'})['descriptor']
        self.assertEqual(dynamic['version'],258)
        self.assertTrue(has_round_marker258_scope(dynamic))
        from timing195_corpus import corpus195
        from krita_import import preset, DEFAULT_NATIVE_INPUT_POLICY
        from brush_contract import Catalog
        raw=next(data for label,engine,data in corpus195() if label=='host-default-roundmarker')
        with tempfile.TemporaryDirectory() as tmp:
            timed=preset(raw,'marker.kpp',Catalog(Path(tmp)/'out'),{},_default_input_policy=DEFAULT_NATIVE_INPUT_POLICY)
        self.assertEqual(timed['descriptor']['version'],195)

    def test_public_portable_roundtrip_rejects_forged_scope(self):
        from brush_contract import Catalog
        from convert import portable_bundle
        row=test_krita_round.RoundMarkerTests().read()
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);catalog=Catalog(root/'source');catalog.brushes.append(row)
            envelope={'library':catalog.write(),'assets':{}}
            path=root/'portable.json';path.write_text(json.dumps(envelope))
            restored=Catalog(root/'restored');portable_bundle(path,restored)
            self.assertEqual(restored.brushes,[row])
            envelope['library']['brushes'][0]['descriptor']['behavior']['rendering']['blendMode']='unmapped-composite'
            path.write_text(json.dumps(envelope))
            with self.assertRaisesRegex(ValueError,'Round Marker258'):
                portable_bundle(path,Catalog(root/'bad'))

if __name__=='__main__':unittest.main()
