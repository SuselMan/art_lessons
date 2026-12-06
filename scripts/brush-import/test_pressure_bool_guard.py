"""Public import retains or rejects checked flags without silent loss."""
import copy
import tempfile
import unittest
from pathlib import Path
from zipfile import ZipFile
from brush_contract import Catalog, finalize_identity
from krita_import import convert_krita, preset, _SOURCE_SCOPE
from test_usecurve_yes_public import typed
from test_krita_size_strength import authored
from test_sketch_spray194 import native194
from test_child_clock132 import params132, resources132


class PressureBoolGuard(unittest.TestCase):
    def load(self, raw, resources=None, bundle=False):
        with tempfile.TemporaryDirectory(dir='/dev/shm') as tmp:
            root=Path(tmp);path=root/('pair.bundle' if bundle else 'one.kpp')
            if bundle:
                with ZipFile(path,'w') as z:
                    z.writestr('bad.kpp',raw);z.writestr('good.kpp',authored({'PressureSize':'true'}))
            else:path.write_bytes(raw)
            catalog=Catalog(root/'out');convert_krita(path,catalog,resources or {})
            return catalog.brushes,catalog.skipped

    def make(self, role, checked, usecurve='true', typed_checked=False, **extra):
        option={'size':'Size','scatter':'Scatter','sketch':'Line width','child':'MaskingBrush/Preset/Size'}[role]
        flag=('MaskingBrush/Preset/PressureSize' if role=='child' else 'Pressure'+option)
        params={flag:checked,option+'UseCurve':usecurve,option+'Sensor':'<params id="pressure"/>',**extra}
        if role=='child':params={**params132(),'PaintOpAction':'2','MaskingBrush/Enabled':'true',**params}
        raw=native194('sketchbrush',params=params) if role=='sketch' else authored(params)
        return (typed(raw,flag,checked.encode()) if typed_checked else raw), flag

    def test_checked_matches_canonical_for_each_role(self):
        for role in ('size','scatter','sketch','child'):
            resources=resources132() if role=='child' else None
            for curve in ('true','false'):
                canonical,_=self.make(role,'true',usecurve=curve)
                for bundle in (False,True):
                    expected,errors=self.load(canonical,resources,bundle)
                    for spelling in ('yes','no'):
                        raw,_=self.make(role,spelling,usecurve=curve,typed_checked=True)
                        actual,skipped=self.load(raw,resources,bundle)
                        self.assertEqual(skipped,errors)
                        def rendering(brushes):
                            # Root and child ids both hash the original KPP bytes.
                            out=[copy.deepcopy({k:v for k,v in b['descriptor'].items() if k!='id'}) for b in brushes]
                            for d in out:d['behavior'].get('dual',{}).get('brush',{}).pop('id',None)
                            return out
                        self.assertEqual(rendering(actual),rendering(expected))

    def test_accepted_kpp_keeps_identity_derived_from_original_bytes(self):
        raw,_=self.make('size','true')
        brushes,skipped=self.load(raw)
        self.assertEqual(skipped,[])
        descriptor=brushes[0]['descriptor']
        self.assertEqual(finalize_identity(copy.deepcopy(descriptor),raw)['id'],descriptor['id'])

    def test_private_adapter_does_not_gain_public_guard(self):
        raw,_=self.make('size','yes')
        with tempfile.TemporaryDirectory(dir='/dev/shm') as tmp:
            result=preset(raw,'private.kpp',Catalog(Path(tmp)),{},_adapter_private=True)
            self.assertIsNotNone(result['descriptor']);self.assertIsNone(_SOURCE_SCOPE.get())


if __name__=='__main__':unittest.main()
