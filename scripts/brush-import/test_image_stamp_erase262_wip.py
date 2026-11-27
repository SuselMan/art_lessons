import copy
import unittest
from PIL import Image
from image_stamp_erase262 import image_stamp_erase_alpha, is_png_native_image, image_stamp_erase_scope


class ImageStampErase262Tests(unittest.TestCase):
    def test_rgb_color_never_changes_full_source_alpha(self):
        image=Image.new('RGB',(3,1));image.putdata([(0,0,0),(255,255,255),(255,0,37)])
        self.assertEqual(list(image_stamp_erase_alpha(image).get_flattened_data()),[255,255,255])

    def test_rgba_keeps_alpha_even_for_different_rgb(self):
        image=Image.new('RGBA',(4,1));image.putdata([(0,0,0,128),(255,255,255,128),(255,0,0,0),(10,20,30,255)])
        self.assertEqual(list(image_stamp_erase_alpha(image).get_flattened_data()),[128,128,0,255])

    def test_png_native_classification(self):
        for pixel,expected in [((127,127,127,255),False),((127,127,127,0),True),((255,0,0,0),True),((1,2,3,255),True)]:
            image=Image.new('RGBA',(1,1),pixel)
            self.assertEqual(is_png_native_image(image),expected)

    def test_candidate_scope_excludes_non_erase_and_extra_components(self):
        asset='asset:'+'a'*64
        d={'version':262,'model':'stamp','paperInteraction':0,'tip':{'kind':'bitmap','mask':asset,'color':{'planes':[asset]*3}},
           'behavior':{'version':2,'erase':True,'rendering':{'mode':'buildUp','accumulation':'directOver','blendMode':'normal'}}}
        self.assertTrue(image_stamp_erase_scope(d))
        for target,key,value in [('behavior','erase',False),('behavior','timing',{}),('tip','animation',{}),('root','texture',{})]:
            bad=copy.deepcopy(d);container=bad if target=='root' else bad[target];container[key]=value
            self.assertFalse(image_stamp_erase_scope(bad))

    def test_other_formats_remain_closed(self):
        with self.assertRaises(ValueError):image_stamp_erase_alpha(Image.new('L',(1,1)))


if __name__=='__main__':unittest.main()
