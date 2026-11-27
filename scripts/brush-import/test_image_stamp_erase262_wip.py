import unittest
from PIL import Image
from image_stamp_erase262 import image_stamp_erase_alpha, is_png_native_image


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

    def test_other_formats_remain_closed(self):
        with self.assertRaises(ValueError):image_stamp_erase_alpha(Image.new('L',(1,1)))


if __name__=='__main__':unittest.main()
