"""Bounded QString spellings keep the native Hatching painting mode."""
import tempfile
import unittest
import base64
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset
from test_krita import kpp


class HatchingActionQt(unittest.TestCase):
    def test_typed_bytearray_public_and_bridge(self):
        with tempfile.TemporaryDirectory() as tmp:
            for action,mode in (('1','directOver'),('+001','directOver'),(' \t+001\n','directOver'),('2','alphaDarken'),('+002','alphaDarken'),(' \t+002\n','alphaDarken')):
                with self.subTest(action=action):
                    encoded=base64.b64encode(action.encode()).decode()
                    xml='<param name="PaintOpAction" type="bytearray">'+encoded+'</param>'
                    descriptor=preset(kpp(engine='hatchingbrush',resources=xml),'same.kpp',Catalog(Path(tmp)/encoded),{})['descriptor']
                    self.assertEqual(descriptor['behavior']['rendering']['accumulation'],mode)
            encoded=base64.b64encode(b'2').decode()
            xml='<param name="PaintOpAction" type="bytearray">'+encoded+'</param><param name="Hatching/bool_opaquebackground">true</param>'
            with self.assertRaisesRegex(ValueError,'Hatching Wash223'):
                preset(kpp(engine='hatchingbrush',resources=xml),'bad.kpp',Catalog(Path(tmp)/'bad'),{})
            encoded=base64.b64encode(b'1\x00x').decode()
            xml='<param name="PaintOpAction" type="bytearray">'+encoded+'</param>'
            with self.assertRaises(ValueError):
                preset(kpp(engine='hatchingbrush',resources=xml),'nul.kpp',Catalog(Path(tmp)/'nul'),{})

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
                        load('+2', '<param name="Hatching/bool_opaquebackground">true</param>')
