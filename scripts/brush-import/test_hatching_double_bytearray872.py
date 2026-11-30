"""Hatching angle and origin use decoded QVariant QByteArray doubles."""
import base64,tempfile,unittest
from pathlib import Path
from brush_contract import Catalog
from krita_import import preset
from test_krita import kpp

class HatchingDoubleByteArray(unittest.TestCase):
    def test_typed_angle_and_origin_match_plain_input(self):
        for key,value in [('angle','45'),('origin_x','17.5'),('origin_y',' -9e-1 ')]:
            with self.subTest(key=key),tempfile.TemporaryDirectory() as tmp:
                encoded=base64.b64encode(value.encode()).decode()
                common='<param name="PaintOpAction">1</param><param name="Hatching/separation">6</param><param name="Hatching/thickness">1</param>'
                typed=common+f'<param name="Hatching/{key}" type="bytearray">{encoded}</param>'
                plain=common+f'<param name="Hatching/{key}">{value}</param>'
                a=preset(kpp(engine='hatchingbrush',resources=typed),'a.kpp',Catalog(Path(tmp)/'a'),{})['descriptor']
                b=preset(kpp(engine='hatchingbrush',resources=plain),'b.kpp',Catalog(Path(tmp)/'b'),{})['descriptor']
                self.assertNotEqual(a['id'],b['id']);a.pop('id');b.pop('id');self.assertEqual(a,b)
    def test_invalid_typed_numeric_encoding_fails_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            encoded=base64.b64encode(b'not-a-number').decode()
            data=kpp(engine='hatchingbrush',resources=f'<param name="Hatching/origin_x" type="bytearray">{encoded}</param>')
            with self.assertRaisesRegex(ValueError,'typed Hatching numeric encoding'):
                preset(data,'bad.kpp',Catalog(Path(tmp)),{})
    def test_typed_dimensions_preserve_positive_and_zero_values(self):
        for key,value in [('separation','6.5'),('thickness','1.5'),('thickness','0')]:
            with self.subTest(key=key,value=value),tempfile.TemporaryDirectory() as tmp:
                encoded=base64.b64encode(value.encode()).decode()
                common='<param name="PaintOpAction">1</param>'
                typed=common+f'<param name="Hatching/{key}" type="bytearray">{encoded}</param>'
                plain=common+f'<param name="Hatching/{key}">{value}</param>'
                a=preset(kpp(engine='hatchingbrush',resources=typed),'a.kpp',Catalog(Path(tmp)/'a'),{})['descriptor']
                b=preset(kpp(engine='hatchingbrush',resources=plain),'b.kpp',Catalog(Path(tmp)/'b'),{})['descriptor']
                self.assertNotEqual(a['id'],b['id']);a.pop('id');b.pop('id');self.assertEqual(a,b)
    def test_zero_typed_separation_is_retained(self):
        with tempfile.TemporaryDirectory() as tmp:
            data=kpp(engine='hatchingbrush',resources='<param name="Hatching/separation" type="bytearray">MA==</param>')
            self.assertEqual(preset(data,'zero.kpp',Catalog(Path(tmp)),{})['descriptor']['hatching']['separation'],0)
    def test_empty_typed_numeric_converts_to_zero(self):
        for key in ('angle','origin_x','origin_y','thickness'):
            with self.subTest(key=key),tempfile.TemporaryDirectory() as tmp:
                extra=f'<param name="Hatching/{key}" type="bytearray"></param>'
                h=preset(kpp(engine='hatchingbrush',resources=extra),'empty.kpp',Catalog(Path(tmp)),{})['descriptor']['hatching']
                actual=h['origin'][0 if key=='origin_x' else 1] if key.startswith('origin_') else h[key]
                self.assertEqual(actual,0)
    def test_empty_qstring_is_distinct_from_missing_default(self):
        with tempfile.TemporaryDirectory() as tmp:
            common='<param name="PaintOpAction">1</param>'
            def read(extra,name):return preset(kpp(engine='hatchingbrush',resources=common+extra),name,Catalog(Path(tmp)/name),{})['descriptor']['hatching']
            self.assertEqual(read('','missing')['angle'],-60)
            for i,value in enumerate(('','   ')):
                self.assertEqual(read(f'<param name="Hatching/angle">{value}</param>',f'angle{i}')['angle'],0)
                self.assertEqual(read(f'<param name="Hatching/separation">{value}</param>',f'sep{i}')['separation'],0)
    def test_typed_intervals_follow_plain_integer_and_fallback(self):
        for value in ('2','5','0','8',' +3 '):
            with self.subTest(value=value),tempfile.TemporaryDirectory() as tmp:
                encoded=base64.b64encode(value.encode()).decode()
                common='<param name="PaintOpAction">1</param><param name="Hatching/separation">6</param><param name="PressureSeparation">true</param>'
                typed=common+f'<param name="Hatching/separationintervals" type="bytearray">{encoded}</param>'
                plain=common+f'<param name="Hatching/separationintervals">{value}</param>'
                a=preset(kpp(engine='hatchingbrush',resources=typed),'a.kpp',Catalog(Path(tmp)/'a'),{})['descriptor']
                b=preset(kpp(engine='hatchingbrush',resources=plain),'b.kpp',Catalog(Path(tmp)/'b'),{})['descriptor']
                self.assertNotEqual(a['id'],b['id']);a.pop('id');b.pop('id');self.assertEqual(a,b)
    def test_typed_noninteger_active_intervals_have_unit_multiplier(self):
        with tempfile.TemporaryDirectory() as tmp:
            encoded=base64.b64encode(b'2.0').decode()
            extra=f'<param name="PressureSeparation">true</param><param name="Hatching/separationintervals" type="bytearray">{encoded}</param>'
            self.assertEqual(preset(kpp(engine='hatchingbrush',resources=extra),'fallback.kpp',Catalog(Path(tmp)),{})['descriptor']['hatching']['intervals'],1)
