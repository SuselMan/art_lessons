# Rare brush modes in the Deevad and Nylnook bundles

The reference is Krita 6.0.4.1 on Linux and an RGBA8 canvas. Original KPP presets
from both bundles were loaded in Krita and imported through Grafetto's bundle
converter. Chromium replayed the same representative tablet paths in WebGL
with the preset's native size, two foreground colors, an explicit background
color, and the same striped translucent canvas. The paths include short and
long strokes, crossing strokes and a stationary press.

| Preset | Mechanism | Krita changed pixels | Grafetto changed pixels | Common changed pixels |
| --- | --- | ---: | ---: | ---: |
| Deevad Hard Edge Textured Block | Texture cutoff and threshold | 25235 | 26813 | 23532 |
| Deevad Water Edges | Secondary mask | 19097 | 19590 | 18445 |
| Deevad Wet Modeling | Parallel smudge | 20567 | 23793 | 18462 |
| Deevad Glazing Round Mix | Parallel smudge | 22734 | 23129 | 22148 |
| Deevad Texture Feeding Canvas | HSV texture | 33368 | 32139 | 27403 |
| Nylnook Basic Fill | Greater | 5383 | 5482 | 5222 |
| Nylnook Basic Rotation G | Greater | 3537 | 2297 | 2170 |
| Nylnook Basic | Greater | 3981 | 4014 | 3763 |
| Nylnook Block & Mix G | Foreground/background mix | 19036 | 12607 | 11544 |
| Nylnook Ink Ball | Particle Wash | 969 | 888 | 418 |
| Nylnook Ink Particles | Particle Wash | 845 | 941 | 403 |
| Nylnook Paint Simple Watercolor | Foreground/background mix | 35862 | 28911 | 23704 |
| Nylnook Paint Textured Colors G | Foreground/background mix | 46193 | 44501 | 40436 |

Counts compare each output with the original canvas in premultiplied RGBA.
Common coverage records overlap, independently of color. Exact bundle bytes
are identified by SHA-256.

- `Deevad_25.01.bundle` — `3ffb70e88bd9c71e436a1fa77eeea9f40b178352ca5e441424a8b00fdc2a1c43`
- `nylnook-v2-gen.bundle` — `103b0a1cb1eb4d110ac1770b054803da1b03cdd327f823121a094e589e964ef2`

Greater has similar coverage for Fill and Basic and less coverage for Rotation G.
Block & Mix and Simple Watercolor also have less coverage in Grafetto. The Particle
presets have similar changed-pixel totals and different trajectories. The largest
premultiplied color differences occur in the HSV texture, secondary mask, and Ink
Particles samples. These are inputs to the separate stroke likeness review.
