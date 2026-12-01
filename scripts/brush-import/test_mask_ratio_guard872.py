import base64
import io
import tempfile
import unittest
import zipfile
from pathlib import Path
from PIL import Image, PngImagePlugin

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
                self.assertEqual(catalog.skipped,[])
                self.assertEqual(catalog.brushes[0]['descriptor']['version'],260)
                self.assertEqual(catalog.brushes[0]['descriptor']['behavior']['dual']['sizePolicy']['coefficient'],float(ratio))
            ids=[]
            for name,ratio in [('low','.01'),('high','8')]:
                catalog=imported(root,name,{'MaskingBrush/UseMasterSize':'true','MaskingBrush/MasterSizeCoeff':ratio})
                self.assertEqual(catalog.skipped,[])
                ids.append(catalog.brushes[0]['descriptor']['id'])
            self.assertNotEqual(*ids)

    def test_qt_true_noncanonical_master_flags_follow_qvariant(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for typed in (False, True):
                for value in ('yes', 'no'):
                    for ratio in ('1', '10'):
                        with self.subTest(typed=typed, value=value, ratio=ratio):
                            data=authored({**BASE,'MaskingBrush/UseMasterSize':value,'MaskingBrush/MasterSizeCoeff':ratio})
                            if typed:
                                image=Image.open(io.BytesIO(data)); text=image.info['preset']
                                old='<param name="MaskingBrush/UseMasterSize"><![CDATA['+value+']]></param>'
                                encoded=base64.b64encode(value.encode()).decode()
                                text=text.replace(old,'<param name="MaskingBrush/UseMasterSize" type="bytearray"><![CDATA['+encoded+']]></param>')
                                meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',text)
                                buf=io.BytesIO();image.save(buf,format='PNG',pnginfo=meta);data=buf.getvalue()
                            path=root/f'{typed}-{value}-{ratio}.kpp';path.write_bytes(data)
                            catalog=Catalog(root/f'out-{typed}-{value}-{ratio}');convert_krita(path,catalog)
                            # QVariant::toBool: any text except "", "0", "false" is true.
                            self.assertEqual(catalog.skipped,[])
                            reference=imported(root,f'ref-{typed}-{value}-{ratio}',{'MaskingBrush/UseMasterSize':'true','MaskingBrush/MasterSizeCoeff':ratio})
                            got=catalog.brushes[0]['descriptor'];want=reference.brushes[0]['descriptor']
                            self.assertEqual(got['version'],want['version'])
                            self.assertEqual(got['behavior']['dual'].get('sizePolicy'),want['behavior']['dual'].get('sizePolicy'))

    def test_invalid_coefficient_never_falls_back_to_one(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for typed in (False,True):
                for value in ('bogus','','1e309'):
                    for timed in (False,True):
                        with self.subTest(typed=typed,value=value,timed=timed):
                            extra={**BASE,'MaskingBrush/UseMasterSize':'true','MaskingBrush/MasterSizeCoeff':value}
                            if timed:extra['PaintOpSettings/isAirbrushing']='true'
                            data=authored(extra)
                            if typed:
                                image=Image.open(io.BytesIO(data));text=image.info['preset']
                                old='<param name="MaskingBrush/MasterSizeCoeff"><![CDATA['+value+']]></param>'
                                encoded=base64.b64encode(value.encode()).decode()
                                assert old in text
                                text=text.replace(old,'<param name="MaskingBrush/MasterSizeCoeff" type="bytearray"><![CDATA['+encoded+']]></param>')
                                meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',text)
                                buf=io.BytesIO();image.save(buf,format='PNG',pnginfo=meta);data=buf.getvalue()
                            path=root/f'{typed}-{value}-{timed}.kpp';path.write_bytes(data)
                            catalog=Catalog(root/f'out-{typed}-{value}-{timed}');convert_krita(path,catalog)
                            self.assertFalse(catalog.brushes)
                            self.assertIn('master size coefficient',catalog.skipped[0]['reasons'][0])

    def test_typed_enabled_mask_cannot_bypass_coefficient_guard(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for action in ('1','2'):
                with self.subTest(action=action):
                    data=authored({**BASE,'PaintOpAction':action,'MaskingBrush/UseMasterSize':'true','MaskingBrush/MasterSizeCoeff':'bogus'})
                    image=Image.open(io.BytesIO(data));text=image.info['preset']
                    old='<param name="MaskingBrush/Enabled"><![CDATA[true]]></param>'
                    assert old in text
                    text=text.replace(old,'<param name="MaskingBrush/Enabled" type="bytearray"><![CDATA[dHJ1ZQ==]]></param>')
                    meta=PngImagePlugin.PngInfo();meta.add_text('version','5.0');meta.add_text('preset',text)
                    buf=io.BytesIO();image.save(buf,format='PNG',pnginfo=meta)
                    path=root/(action+'.kpp');path.write_bytes(buf.getvalue())
                    catalog=Catalog(root/('out-'+action));convert_krita(path,catalog)
                    self.assertFalse(catalog.brushes)
                    self.assertTrue(catalog.skipped)

    def test_disabled_master_size_does_not_reject_unused_coefficient(self):
        with tempfile.TemporaryDirectory() as tmp:
            catalog=imported(Path(tmp),'independent',{'MaskingBrush/UseMasterSize':'false','MaskingBrush/MasterSizeCoeff':'10'})
            self.assertEqual(catalog.skipped,[])
            self.assertEqual(len(catalog.brushes),1)

    def test_bundle_keeps_valid_neighbor(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);path=root/'masks.bundle'
            with zipfile.ZipFile(path,'w') as bundle:
                bundle.writestr('paintoppresets/invalid.kpp',authored({**BASE,'MaskingBrush/MasterSizeCoeff':'bogus'}))
                bundle.writestr('paintoppresets/valid.kpp',authored({**BASE,'MaskingBrush/MasterSizeCoeff':'1'}))
            catalog=Catalog(root/'out');convert_krita(path,catalog)
            self.assertEqual([row['source'] for row in catalog.brushes],['valid.kpp'])
            self.assertIn('master size coefficient',catalog.skipped[0]['reasons'][0])


if __name__=='__main__':unittest.main()
