"""Compare the importer to a pressure_curve executable linked to pinned kritaimage."""
import argparse
import csv
import io
import math
from pathlib import Path
import subprocess
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from curve_transfer import native_transfer

# Read from the two brush files identified by SHA-256 in the accompanying note.
CASES = (
    ('Deevad Size', '0,0.316583;0.257028,0.401606;0.626506,0.779116;1,1;'),
    ('Deevad Flow', '0,0;0.62249,0.257028;0.754151,0.421788;1,1;'),
    ('Nylnook Size', '0,0.240964;0.425703,0.690763;1,1;'),
    ('Nylnook Opacity', '0,0;0.481927,0.208835;1,0.409638;'),
)


def response(curve, pressure):
    # Positive normalized pressure branch of shared evaluateBrushCurve.
    samples = curve['samples']
    position = pressure * (len(samples) - 1)
    lower, upper = math.floor(position), math.ceil(position)
    fraction = position - lower
    if fraction < curve['endpointEpsilon']:
        return samples[lower]
    if fraction > 1 - curve['endpointEpsilon']:
        return samples[upper]
    return samples[lower] + (samples[upper] - samples[lower]) * fraction


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('native_executable', type=Path)
    args = parser.parse_args()
    writer = csv.writer(sys.stdout)
    writer.writerow(('case', 'packetPressure', 'native', 'grafetto', 'absoluteError'))
    for label, source in CASES:
        curve = native_transfer(source)
        result = subprocess.run([args.native_executable.resolve(), source],
                                capture_output=True, text=True, check=True)
        for row in csv.reader(io.StringIO(result.stdout)):
            pressure, native = map(float, row)
            actual = response(curve, pressure)
            writer.writerow((label, pressure, native, actual, abs(native - actual)))


if __name__ == '__main__':
    main()
