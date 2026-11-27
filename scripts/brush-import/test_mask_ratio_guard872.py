import tempfile
import unittest
import zipfile
from pathlib import Path

from brush_contract import Catalog
from krita_import import convert_krita
from test_krita_size_strength import authored

BASE={'PaintOpAction':'2','MaskingBrush/Enabled':'true',
      'MaskingBrush/Preset/brush_definition':
      '<Brush type="auto_brush" spacing=".1"><MaskGenerator type="circle" ratio="1" diameter="20"/></Brush>'}


def imported(root, name, extra):
    path=root/(name+'.kpp');path.write_bytes(authored({**BASE,**extra}))
    catalog=Catalog(root/('out-'+name));convert_krita(path,catalog)
    return catalog


class MaskRatioGuard872Tests(unittest.TestCase):
    def test_public_does_not_silently_clamp_master_coefficient(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for name,ratio in [('small','.001'),('large','10')]:
                catalog=imported(root,name,{'MaskingBrush/UseMasterSize':'true','MaskingBrush/MasterSizeCoeff':ratio})
                self.assertEqual(catalog.brushes,[])
                self.assertIn('master size coefficient',catalog.skipped[0]['reasons'][0])
            ids=[]
            for name,ratio in [('low','.01'),('high','8')]:
                catalog=imported(root,name,{'MaskingBrush/UseMasterSize':'true','MaskingBrush/MasterSizeCoeff':ratio})
                self.assertEqual(catalog.skipped,[])
                ids.append(catalog.brushes[0]['descriptor']['id'])
            self.assertNotEqual(*ids)

    def test_disabled_master_size_does_not_reject_unused_coefficient(self):
        with tempfile.TemporaryDirectory() as tmp:
            catalog=imported(Path(tmp),'independent',{'MaskingBrush/UseMasterSize':'false','MaskingBrush/MasterSizeCoeff':'10'})
            self.assertEqual(catalog.skipped,[])
            self.assertEqual(len(catalog.brushes),1)

    def test_bundle_keeps_valid_neighbor(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);path=root/'masks.bundle'
            with zipfile.ZipFile(path,'w') as bundle:
                bundle.writestr('paintoppresets/invalid.kpp',authored({**BASE,'MaskingBrush/MasterSizeCoeff':'.001'}))
                bundle.writestr('paintoppresets/valid.kpp',authored({**BASE,'MaskingBrush/MasterSizeCoeff':'1'}))
            catalog=Catalog(root/'out');convert_krita(path,catalog)
            self.assertEqual([row['source'] for row in catalog.brushes],['valid.kpp'])
            self.assertIn('master size coefficient',catalog.skipped[0]['reasons'][0])


if __name__=='__main__':unittest.main()
