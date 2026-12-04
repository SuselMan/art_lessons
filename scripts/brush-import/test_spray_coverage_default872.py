"""Coverage defaults to zero only in the native Spray reader."""
import tempfile
import unittest
from pathlib import Path

from brush_contract import Catalog
from krita_import import preset
from test_sketch_spray194 import native194


class SprayCoverageDefault872Tests(unittest.TestCase):
 def test_missing_and_explicit_coverage(self):
  for options, expected in (({'Spray/useDensity':'true'},0),
                            ({'Spray/useDensity':'true','Spray/coverage':'30'},.3)):
   with self.subTest(options=options), tempfile.TemporaryDirectory() as tmp:
    record=preset(native194('spraybrush',params=options),'coverage.kpp',Catalog(Path(tmp)/'out'),{})
    self.assertAlmostEqual(record['descriptor']['spray']['density'],expected)

 def test_inactive_density_does_not_enter_descriptor(self):
  with tempfile.TemporaryDirectory() as tmp:
   record=preset(native194('spraybrush'),'inactive.kpp',Catalog(Path(tmp)/'out'),{})
   self.assertNotIn('density',record['descriptor']['spray'])
