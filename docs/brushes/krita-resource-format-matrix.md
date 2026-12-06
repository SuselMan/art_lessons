# Krita brush resource formats

The target is the Linux distribution pinned in
[krita-compatibility.md](krita-compatibility.md). The importer handles
resources supplied as files, captured profile resources, KPP attachments,
and members of Krita bundles. The tests below cover format boundaries and
resolution with authored or captured resources.

| Resource | Checked paths |
| --- | --- |
| KPP | PNG text and post-IDAT metadata, version 2.2 and 5.0, early size limits, and 5.0 attached resources with Qt-compatible Base64. |
| Bundle and profile | Versioned captured resources, typed member lookup, matching of filenames, display names and historical MD5. Missing and corrupt registered PNG candidates leave the next eligible resource or embedded fallback available. |
| Raster tips and patterns | GBR v1/v2, static and pipe resources, grayscale and RGBA frames, PNG including 16-bit RGB, PAT including GrayA, and Qt/Pillow codec differences recorded for BMP/TIFF and JPEG patterns. |
| SVG tips and gradients | Stock raster overrides, actual bundled SVG, embedded SVG, bounds and sanitization, and captured SVG/GGR canvas gradients. |
| Adobe tips | Linked ABR sampled records v1/v2 and v6.1/v6.2 with original record ordinals and raw/RLE data. |
| MyPaint | Embedded and linked MYB, native version markers and identity. |
| Palette | GPL registration and palette lookup by the Palettize filter. |

A plain Pixel, a Pixel with a missing pattern filename, and a Pixel with
a missing pattern display name were imported in Krita 6.0.4.1 and Grafetto.
The presets used an ordinary circular tip in Wash with Multiply texturing.
Krita logged that the link failed. Its three RGBA layer buffers were
byte-identical. Chromium/WebGL likewise produced byte-identical PNGs for
the three inputs. Grafetto applies this fallback to standalone root Pixel
presets in the measured scope. Captured resource precedence, ambiguity and
the embedded fallback continue through the existing resolver.

The source of the native fallback is
`KisEmbeddedTextureData::loadLinkedPattern`, followed by
`KisTextureProperties` leaving texturing disabled after a lookup failure.
The repeat import of complete vendor and third-party bundles is tracked
separately in #872.
