"""Bounded QString spellings keep the native Hatching painting mode."""
import tempfile
import unittest
import base64
import zipfile
from pathlib import Path
from brush_contract import Catalog
from krita_import import convert_krita, preset
from test_krita import kpp


class HatchingActionQt(unittest.TestCase):
    def test_public_kpp_and_bundle_keep_qbytearray_mode(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            modes={'build':(b'1\x00\xff','directOver'),'wash':(b'2\x00\xff','alphaDarken')}
            archive=root/'hatching.bundle'
            with zipfile.ZipFile(archive,'w') as bundle:
                for name,(raw,expected) in modes.items():
                    value=base64.b64encode(raw).decode('ascii')
                    prop=f'<param name="PaintOpAction" type="bytearray">{value}</param>'
                    path=root/(name+'.kpp')
                    path.write_bytes(kpp(engine='hatchingbrush',resources=prop))
                    bundle.write(path,'paintoppresets/'+path.name)
                    catalog=Catalog(root/(name+'-out'))
                    convert_krita(path,catalog)
                    self.assertEqual(catalog.skipped,[])
                    self.assertEqual(catalog.brushes[0]['descriptor']['behavior']['rendering']['accumulation'],expected)
            catalog=Catalog(root/'bundle-out')
            convert_krita(archive,catalog)
            self.assertEqual(catalog.skipped,[])
            self.assertEqual([b['descriptor']['behavior']['rendering']['accumulation'] for b in catalog.brushes],
                             ['directOver','alphaDarken'])

    def test_wash_keeps_qt_checked_thickness(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            prop=('<param name="PaintOpAction">2</param><param name="PressureThickness">no</param>'
                  '<param name="ThicknessUseCurve">false</param><param name="Hatching/thickness">4</param>')
            path=root/'wash.kpp'
            path.write_bytes(kpp(engine='hatchingbrush',resources=prop))
            catalog=Catalog(root/'out')
            convert_krita(path,catalog)
            self.assertEqual(catalog.skipped,[])
            descriptor=catalog.brushes[0]['descriptor']
            self.assertEqual(descriptor['hatching']['dynamics']['thickness'],[])
            self.assertEqual(descriptor['behavior']['rendering']['accumulation'],'alphaDarken')

    def test_full_action_conversion_path(self):
        # Qt QVariant probes: Unicode QString whitespace, arbitrary invalid
        # text, arbitrary leading zeroes and QByteArray's first NUL boundary.
        cases=(('string','\u1680+1\u3000','directOver'),('internal','1α','alphaDarken'),
               ('string','0'*300+'1','directOver'),('string','9'*300,'alphaDarken'),
               ('bytearray',b'1\x00\xff\x00'+b'x'*200,'directOver'),
               ('bytearray',b'2\x00\xff','alphaDarken'),('bytearray',b'\xff\x001','alphaDarken'),
               ('bytearray',b'\v\f1\v\f','directOver'))
        with tempfile.TemporaryDirectory() as tmp:
            for kind,value,mode in cases:
                with self.subTest(kind=kind,value=repr(value)[:30]):
                    text=base64.b64encode(value).decode() if kind=='bytearray' else value
                    xml='<param name="PaintOpAction" type="'+kind+'">'+text+'</param>'
                    d=preset(kpp(engine='hatchingbrush',resources=xml),'same.kpp',Catalog(Path(tmp)/'out'),{})['descriptor']
                    self.assertEqual(d['behavior']['rendering']['accumulation'],mode)
                    if mode=='alphaDarken':
                        with self.assertRaisesRegex(ValueError,'Hatching Wash223'):
                            preset(kpp(engine='hatchingbrush',resources=xml+'<param name="MaskingBrush/Enabled">true</param>'),'blocked.kpp',Catalog(Path(tmp)/'blocked'),{})
    def test_non_utf8_qbytearray_is_invalid_qt_integer(self):
        with tempfile.TemporaryDirectory() as tmp:
            for raw in (b'\xff',b'1\xff',b'\xa0+1'):
                with self.subTest(raw=raw):
                    xml='<param name="PaintOpAction" type="bytearray">'+base64.b64encode(raw).decode()+'</param>'
                    d=preset(kpp(engine='hatchingbrush',resources=xml),'same.kpp',Catalog(Path(tmp)/'out'),{})['descriptor']
                    self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken')
                    with self.assertRaisesRegex(ValueError,'Hatching Wash223'):
                        preset(kpp(engine='hatchingbrush',resources=xml+'<param name="MaskingBrush/Enabled">true</param>'),'blocked.kpp',Catalog(Path(tmp)/'blocked'),{})
            xml='<param name="PaintOpAction" type="bytearray">'+base64.b64encode(b'1\x00\xff').decode()+'</param>'
            d=preset(kpp(engine='hatchingbrush',resources=xml),'nul.kpp',Catalog(Path(tmp)/'nul'),{})['descriptor']
            self.assertEqual(d['behavior']['rendering']['accumulation'],'directOver')
    def test_unicode_decimal_digits_are_qt_invalid(self):
        with tempfile.TemporaryDirectory() as tmp:
            for value in ('١٢','１２','1٢','𝟙'):
                for typed in (False,True):
                    with self.subTest(value=value,typed=typed):
                        text=base64.b64encode(value.encode()).decode() if typed else value
                        attr=' type="bytearray"' if typed else ''
                        xml='<param name="PaintOpAction"'+attr+'>'+text+'</param>'
                        d=preset(kpp(engine='hatchingbrush',resources=xml),'same.kpp',Catalog(Path(tmp)/'out'),{})['descriptor']
                        self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken')
                        with self.assertRaisesRegex(ValueError,'Hatching Wash223'):
                            preset(kpp(engine='hatchingbrush',resources=xml+'<param name="MaskingBrush/Enabled">true</param>'),'blocked.kpp',Catalog(Path(tmp)/'blocked'),{})
    def test_non_bytearray_types_follow_qstring(self):
        with tempfile.TemporaryDirectory() as tmp:
            for attr_type in ('string','internal','custom'):
                for value,mode in (('+001','directOver'),('4294967297','directOver'),('0','alphaDarken'),('garbage','alphaDarken'),('','alphaDarken')):
                    with self.subTest(attr_type=attr_type,value=value):
                        xml='<param name="PaintOpAction" type="'+attr_type+'">'+value+'</param>'
                        d=preset(kpp(engine='hatchingbrush',resources=xml),'same.kpp',Catalog(Path(tmp)/'out'),{})['descriptor']
                        self.assertEqual(d['behavior']['rendering']['accumulation'],mode)
                        if mode=='alphaDarken':
                            with self.assertRaisesRegex(ValueError,'Hatching Wash223'):
                                preset(kpp(engine='hatchingbrush',resources=xml+'<param name="MaskingBrush/Enabled">true</param>'),'blocked.kpp',Catalog(Path(tmp)/'blocked'),{})
    def test_qvariant_signed_narrowing(self):
        with tempfile.TemporaryDirectory() as tmp:
            for value,mode in (('4294967297','directOver'),('2147483648','alphaDarken'),('-2147483649','alphaDarken'),('-9223372036854775808','alphaDarken'),('9223372036854775808','alphaDarken'),('-9223372036854775809','alphaDarken'),('9999999999999999999','alphaDarken'),('0'*30+'1','directOver'),('0'*30+'9223372036854775807','alphaDarken'),('9'*50,'alphaDarken')):
                for typed in (False,True):
                    with self.subTest(value=value,typed=typed):
                        text=base64.b64encode(value.encode()).decode() if typed else value
                        attr=' type="bytearray"' if typed else ''
                        xml='<param name="PaintOpAction"'+attr+'>'+text+'</param>'
                        d=preset(kpp(engine='hatchingbrush',resources=xml),'same.kpp',Catalog(Path(tmp)/'out'),{})['descriptor']
                        self.assertEqual(d['behavior']['rendering']['accumulation'],mode)
                        if value=='9223372036854775808':
                            with self.assertRaisesRegex(ValueError,'Hatching Wash223'):
                                preset(kpp(engine='hatchingbrush',resources=xml+'<param name="MaskingBrush/Enabled">true</param>'),'blocked.kpp',Catalog(Path(tmp)/'blocked'),{})
    def test_invalid_ascii_letters_use_wash_and_keep_guards(self):
        with tempfile.TemporaryDirectory() as tmp:
            for value in ('','   ','garbage','infinity','TRUE','1_0','1e2','1.5','0x10','+','--1','1\t2','1\n2','1\r2'):
                for typed in (False,True):
                    with self.subTest(value=value,typed=typed):
                        text=base64.b64encode(value.encode()).decode() if typed else value
                        attr=' type="bytearray"' if typed else ''
                        xml='<param name="PaintOpAction"'+attr+'>'+text+'</param>'
                        d=preset(kpp(engine='hatchingbrush',resources=xml),'same.kpp',Catalog(Path(tmp)/'good'),{})['descriptor']
                        self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken')
                        with self.assertRaisesRegex(ValueError,'Hatching Wash223'):
                            preset(kpp(engine='hatchingbrush',resources=xml+'<param name="MaskingBrush/Enabled">true</param>'),'blocked.kpp',Catalog(Path(tmp)/'blocked'),{})
    def test_other_signed_int32_uses_wash(self):
        with tempfile.TemporaryDirectory() as tmp:
            for value in ('0','3','-1','-2147483648','2147483647'):
                for typed in (False,True):
                    with self.subTest(value=value,typed=typed):
                        text=base64.b64encode(value.encode()).decode() if typed else value
                        attr=' type="bytearray"' if typed else ''
                        xml='<param name="PaintOpAction"'+attr+'>'+text+'</param>'
                        d=preset(kpp(engine='hatchingbrush',resources=xml),'same.kpp',Catalog(Path(tmp)/'good'),{})['descriptor']
                        self.assertEqual(d['version'],223)
                        self.assertEqual(d['behavior']['rendering']['accumulation'],'alphaDarken')
                        with self.assertRaisesRegex(ValueError,'Hatching Wash223'):
                            preset(kpp(engine='hatchingbrush',resources=xml+'<param name="MaskingBrush/Enabled">true</param>'),'blocked.kpp',Catalog(Path(tmp)/'blocked'),{})
    def test_typed_bytearray_public_and_bridge(self):
        with tempfile.TemporaryDirectory() as tmp:
            for action,mode in (('1','directOver'),('+001','directOver'),(' \t+001\n','directOver'),('2','alphaDarken'),('+002','alphaDarken'),(' \t+002\n','alphaDarken')):
                with self.subTest(action=action):
                    encoded=base64.b64encode(action.encode()).decode()
                    xml='<param name="PaintOpAction" type="bytearray">'+encoded+'</param>'
                    descriptor=preset(kpp(engine='hatchingbrush',resources=xml),'same.kpp',Catalog(Path(tmp)/encoded),{})['descriptor']
                    self.assertEqual(descriptor['behavior']['rendering']['accumulation'],mode)
            encoded=base64.b64encode(b'2').decode()
            xml='<param name="PaintOpAction" type="bytearray">'+encoded+'</param><param name="MaskingBrush/Enabled">true</param>'
            with self.assertRaisesRegex(ValueError,'Hatching Wash223'):
                preset(kpp(engine='hatchingbrush',resources=xml),'bad.kpp',Catalog(Path(tmp)/'bad'),{})
            encoded=base64.b64encode(b'1\x00\x00').decode()
            xml='<param name="PaintOpAction" type="bytearray">'+encoded+'</param>'
            d=preset(kpp(engine='hatchingbrush',resources=xml),'nul.kpp',Catalog(Path(tmp)/'nul'),{})['descriptor']
            self.assertEqual(d['behavior']['rendering']['accumulation'],'directOver')

    def test_bytearray_nul_numeric_prefix_is_qt_mode(self):
        with tempfile.TemporaryDirectory() as tmp:
            for raw,mode in ((b'1\x00x','directOver'),(b'2\x00x','alphaDarken'),(b'4294967297\x00x','directOver'),(b'0\x00x','alphaDarken'),(b'garbage\x00x','alphaDarken'),(b'\x00x','alphaDarken'),(b'1e2\x00x','alphaDarken'),(b'1\t2\x00x','alphaDarken'),(b'  \x00x','alphaDarken')):
                with self.subTest(raw=raw):
                    encoded=base64.b64encode(raw).decode()
                    xml='<param name="PaintOpAction" type="bytearray">'+encoded+'</param>'
                    d=preset(kpp(engine='hatchingbrush',resources=xml),'same.kpp',Catalog(Path(tmp)/'good'),{})['descriptor']
                    self.assertEqual(d['behavior']['rendering']['accumulation'],mode)
                    if mode=='alphaDarken':
                        with self.assertRaisesRegex(ValueError,'Hatching Wash223'):
                            preset(kpp(engine='hatchingbrush',resources=xml+'<param name="MaskingBrush/Enabled">true</param>'),'blocked.kpp',Catalog(Path(tmp)/'blocked'),{})

    def test_unicode_whitespace_has_qt_type_specific_mode(self):
        with tempfile.TemporaryDirectory() as tmp:
            for space in ('\u0085','\u00a0','\u2003','\u202f'):
                for action,mode in (('+001','directOver'),('+002','alphaDarken')):
                    with self.subTest(space=ord(space),action=action):
                        value=space+action+space
                        xml='<param name="PaintOpAction">'+value+'</param>'
                        d=preset(kpp(engine='hatchingbrush',resources=xml),'same.kpp',Catalog(Path(tmp)/'good'),{})['descriptor']
                        self.assertEqual(d['behavior']['rendering']['accumulation'],mode)
                        encoded=base64.b64encode(value.encode()).decode()
                        xml='<param name="PaintOpAction" type="bytearray">'+encoded+'</param>'
                        byte_d=preset(kpp(engine='hatchingbrush',resources=xml),'bad.kpp',Catalog(Path(tmp)/'bad'),{})['descriptor']
                        self.assertEqual(byte_d['behavior']['rendering']['accumulation'],'alphaDarken')
                        with self.assertRaisesRegex(ValueError,'Hatching Wash223'):
                            preset(kpp(engine='hatchingbrush',resources=xml+'<param name="MaskingBrush/Enabled">true</param>'),'blocked.kpp',Catalog(Path(tmp)/'blocked'),{})

    def test_public_equivalence_and_wash_guards(self):
        with tempfile.TemporaryDirectory() as tmp:
            for number, aliases in (('1', ('+1', '01', '+001', ' \t+001\n')), ('2', ('+2', '02', '+002', ' \t+002\n'))):
                def load(action, extra=''):
                    xml='<param name="PaintOpAction">'+action+'</param>'+extra
                    return preset(kpp(engine='hatchingbrush', resources=xml), 'same.kpp', Catalog(Path(tmp)/action), {})['descriptor']
                expected=load(number)
                expected.pop('id')
                for alias in aliases:
                    with self.subTest(alias=alias):
                        actual=load(alias)
                        actual.pop('id')
                        self.assertEqual(actual, expected)
                if number == '2':
                    with self.assertRaisesRegex(ValueError, 'Hatching Wash223'):
                        load('+2', '<param name="MaskingBrush/Enabled">true</param>')
