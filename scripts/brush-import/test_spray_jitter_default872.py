"""Native Spray's missing movement jitter amount defaults to zero."""
import tempfile
import unittest
from pathlib import Path

from brush_contract import Catalog
from krita_import import preset
from test_sketch_spray194 import native194


class SprayJitterDefault872Tests(unittest.TestCase):
 def test_missing_explicit_and_disabled_amount(self):
  cases=(({'Spray/jitterMovement':'true'},0),
         ({'Spray/jitterMovement':'true','Spray/jitterMoveAmount':'.25'},.25),
         ({'Spray/jitterMovement':'false','Spray/jitterMoveAmount':'.25'},0))
  for options,expected in cases:
   with self.subTest(options=options), tempfile.TemporaryDirectory() as tmp:
    record=preset(native194('spraybrush',params=options),'jitter.kpp',Catalog(Path(tmp)/'out'),{})
    self.assertAlmostEqual(record['descriptor']['spray']['jitter'],expected)
