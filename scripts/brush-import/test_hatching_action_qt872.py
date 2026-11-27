"""Bounded QString spellings keep the native Hatching painting mode."""
import tempfile
import unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset
from test_krita import kpp


class HatchingActionQt(unittest.TestCase):
    def test_public_equivalence_and_wash_guards(self):
        with tempfile.TemporaryDirectory() as tmp:
            for number, aliases in (('1', ('+1', '01', '+001')), ('2', ('+2', '02', '+002'))):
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
