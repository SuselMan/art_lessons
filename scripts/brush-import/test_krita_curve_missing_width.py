import tempfile
import unittest
import zipfile
from pathlib import Path

from brush_contract import Catalog
from krita_import import convert_krita
from test_krita import kpp


class MissingCurveWidthTests(unittest.TestCase):
    def test_public_import_rejects_missing_and_zero_but_keeps_explicit_width(self):
        cases=(('missing','',False),('timed-missing','<param name="PaintOpSettings/isAirbrushing">true</param>',False),('zero','<param name="Curve/lineWidth">0</param>',False),
               ('explicit','<param name="Curve/lineWidth">1</param>',True))
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for name,resources,accepted in cases:
                with self.subTest(name=name):
                    path=root/(name+'.kpp');path.write_bytes(kpp(engine='curvebrush',resources=resources,implicit_curve_width=name in ('missing','timed-missing')))
                    catalog=Catalog(root/('out-'+name));convert_krita(path,catalog)
                    self.assertEqual(len(catalog.brushes),int(accepted))
                    self.assertEqual(len(catalog.skipped),int(not accepted))
                    if name in ('missing','timed-missing'):self.assertIn('missing lineWidth',catalog.skipped[0]['reasons'][0])
                    if accepted:self.assertEqual(catalog.brushes[0]['sourceDefaults']['sizePx'],1)

    def test_bundle_continues_after_missing_width(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);path=root/'curves.bundle'
            with zipfile.ZipFile(path,'w') as bundle:
                bundle.writestr('paintoppresets/missing.kpp',kpp(engine='curvebrush',implicit_curve_width=True))
                bundle.writestr('paintoppresets/valid.kpp',kpp(engine='curvebrush',resources='<param name="Curve/lineWidth">4</param>'))
            catalog=Catalog(root/'out');convert_krita(path,catalog)
            self.assertEqual([row['source'] for row in catalog.brushes],['valid.kpp'])
            self.assertEqual(len(catalog.skipped),1)
            self.assertIn('missing lineWidth',catalog.skipped[0]['reasons'][0])

if __name__=='__main__':unittest.main()
