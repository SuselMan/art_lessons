"""Rebuild the six U8 channel tables consumed by the Pixel compositor."""
from pathlib import Path

from modulo_krita_oracle872 import channel
from pixel_modulo import MODULO_MODES


if __name__ == '__main__':
    output = Path(__file__).resolve().parents[2] / 'apps/web/src/engine/src/raster/kritaModulo.bin'
    output.write_bytes(bytes(
        channel(mode, source, destination)
        for mode in MODULO_MODES
        for source in range(256)
        for destination in range(256)
    ))
