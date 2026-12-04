"""Saved option switches do not imply execution of a disabled parent feature."""
from pathlib import Path
import tempfile,unittest
from test_krita import kpp
from brush_contract import Catalog
from krita_import import preset

class InactiveOptionsTests(unittest.TestCase):
    def test_pixel_ignores_smudge_color_rate_and_saved_rotation_ui_state(self):
        with tempfile.TemporaryDirectory() as directory:
            options='<param name="PressureColorRate">true</param><param name="PressureRotation_previous">true</param><param name="PressureMix">true</param>'
            result=preset(kpp(resources=options),'pixel.kpp',Catalog(Path(directory)),{})
            active=[n['detail'] for n in result['compatibility'] if n['feature']=='activeDynamics']
            self.assertEqual(active,[]);self.assertEqual(result['descriptor']['behavior']['colorMix']['version'],1)

    def test_pixel_legacy_airbrush_flag_is_not_native_timer(self):
        with tempfile.TemporaryDirectory() as directory:
            options='<param name="AirbrushOption/isAirbrushing">true</param><param name="AirbrushOption/rate">100</param>'
            result=preset(kpp(resources=options),'pixel.kpp',Catalog(Path(directory)),{})
            self.assertNotIn('timing',result['descriptor']['behavior'])
            notes=[n for n in result['compatibility'] if n['feature']=='airbrush']
            self.assertEqual(len(notes),1)
            self.assertNotEqual(notes[0]['status'],'unsupported')

    def test_disabled_texture_strength_does_not_claim_missing_dynamics(self):
        for enabled in ('false',''):
            with tempfile.TemporaryDirectory()as directory:
                xml='<param name="PressureTexture/Strength/">true</param>'
                if enabled:xml+='<param name="Texture/Pattern/Enabled">'+enabled+'</param>'
                result=preset(kpp(resources=xml),'disabled-texture.kpp',Catalog(Path(directory)),{})
                self.assertNotIn('texture',result['descriptor'])
                self.assertFalse(any(n['feature']=='activeDynamics'and'PressureTexture/Strength/'in n['detail']for n in result['compatibility']))
    def test_missing_linked_texture_retains_pixel_stroke_with_explicit_note(self):
        with tempfile.TemporaryDirectory()as directory:
            xml='<param name="PressureTexture/Strength/">true</param><param name="Texture/Pattern/Enabled">true</param><param name="Texture/Pattern/PatternFileName">missing.pat</param>'
            result=preset(kpp(resources=xml),'active-texture.kpp',Catalog(Path(directory)),{})
            self.assertNotIn('texture',result['descriptor'])
            self.assertTrue(any(note['feature']=='missingTexture' and note['status']=='supported'
                                for note in result['compatibility']))

    def test_unsuffixed_legacy_texture_strength_is_not_a_native_switch(self):
        with tempfile.TemporaryDirectory() as directory:
            result=preset(kpp(resources='<param name="PressureTexture/Strength">true</param>'),'legacy.kpp',Catalog(Path(directory)),{})
            self.assertFalse(any(n['feature']=='activeDynamics' and 'PressureTexture/Strength' in n['detail'] for n in result['compatibility']))
            self.assertTrue(any(n['feature']=='ignoredLegacyTextureStrength' and n['status']=='supported' for n in result['compatibility']))
