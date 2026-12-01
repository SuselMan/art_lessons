"""Public Pixel KPP must not silently turn noncanonical native Wash into BuildUp."""
import base64,tempfile,unittest,zipfile
from pathlib import Path
from test_krita import kpp
from brush_contract import Catalog
from krita_import import convert_krita

class PixelActionNoncanonical(unittest.TestCase):
    def test_public_kpp_and_bundle_classify_noncanonical_values_as_wash(self):
        cases=[('zero','0',None),('three','3',None),('invalid','nonsense',None),('fraction','1.5',None),('byte-three',base64.b64encode(b'3').decode(),'bytearray')]
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for label,value,kind in cases:
                for timed,bundle in ((False,False),(True,False),(False,True)):
                    with self.subTest(label=label,timed=timed,bundle=bundle):
                        options='<param name="PaintOpAction"'+(' type="'+kind+'"' if kind else '')+'>'+value+'</param>'
                        if timed:options+='<param name="PaintOpSettings/isAirbrushing">true</param>'
                        raw=kpp(resources=options);stem='%s-%s-%s'%(label,timed,bundle);path=root/(stem+('.bundle' if bundle else '.kpp'))
                        if bundle:
                            with zipfile.ZipFile(path,'w') as z:z.writestr('paintoppresets/own.kpp',raw)
                        else:path.write_bytes(raw)
                        catalog=Catalog(root/('out-'+stem));convert_krita(path,catalog)
                        self.assertEqual(catalog.skipped,[])
                        self.assertEqual(len(catalog.brushes),1)
                        behavior=catalog.brushes[0]['descriptor']['behavior']
                        self.assertEqual(behavior['rendering']['accumulation'],'alphaDarken')
                        if timed:self.assertIn('timing',behavior)
    def test_canonical_and_missing_actions_keep_their_existing_modes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for label,value,expected in [('missing',None,'directOver'),('build','1','directOver'),('qt-one','+01','directOver'),('wash','2','alphaDarken')]:
                options='' if value is None else '<param name="PaintOpAction">'+value+'</param>'
                path=root/(label+'.kpp');path.write_bytes(kpp(resources=options));catalog=Catalog(root/('out-'+label));convert_krita(path,catalog)
                self.assertEqual(catalog.skipped,[]);self.assertEqual(catalog.brushes[0]['descriptor']['behavior']['rendering']['accumulation'],expected)
    def test_qbytearray_wash_is_supported_in_kpp_and_bundle(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);value=base64.b64encode(b'2').decode()
            for timed,bundle in ((False,False),(True,False),(False,True)):
                with self.subTest(timed=timed,bundle=bundle):
                    options='<param name="PaintOpAction" type="bytearray">'+value+'</param>'
                    if timed:options+='<param name="PaintOpSettings/isAirbrushing">true</param>'
                    raw=kpp(resources=options);name=f'{timed}-{bundle}';path=root/(name+('.bundle' if bundle else '.kpp'))
                    if bundle:
                        with zipfile.ZipFile(path,'w') as z:z.writestr('paintoppresets/own.kpp',raw)
                    else:path.write_bytes(raw)
                    catalog=Catalog(root/('out-'+name));convert_krita(path,catalog)
                    self.assertEqual(catalog.skipped,[]);d=catalog.brushes[0]['descriptor']
                    self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken')
                    if timed:self.assertIn('timing',d['behavior'])
