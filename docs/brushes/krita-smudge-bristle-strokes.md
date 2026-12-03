# Color Smudge and Bristle strokes

Comparison for Grafetto #872 against Krita 6.0.4.1 (bd6e8d0) on
Linux in RGBA8 and Grafetto in Chromium/WebGL. Both applications
imported the same nine authored KPPs. A 380 × 160 test canvas used an
empty layer, an RGBA stripe pattern with opaque, transparent and
partially transparent bands, or the same pattern on a lower layer.
Input included short and long drags, a crossing and a stationary hold.

The table reports changed pixels in the complete canvas and in the hold
region, in Krita / Grafetto order. Change means a difference greater
than three byte levels in any premultiplied channel relative to the
initial state of the painted layer.

| Preset | Canvas | Hold |
| --- | ---: | ---: |
| Modern Color Smudge, empty | 12012 / 13734 | 0 / 0 |
| Modern Color Smudge, stripes | 11806 / 13199 | 0 / 0 |
| Color Smudge, Dulling and Multiply | 9770 / 12570 | 0 / 0 |
| Color Smudge, lower layer pickup | 13256 / 13866 | 0 / 0 |
| Legacy Color Smudge, airbrush | 10090 / 12669 | 442 / 448 |
| Dry Bristle, empty | 29864 / 29528 | 0 / 0 |
| Bristle with ink depletion | 6858 / 6671 | 0 / 0 |
| Bristle with soaking and Multiply | 6466 / 6323 | 0 / 0 |
| Bristle, airbrush | 32089 / 31763 | 1631 / 1601 |

Both applications changed the active layer when pickup included
the lower layer. Bristle with depletion covered much less of the
crossing than the dry preset. The airbrush presets deposited color
during the hold, while the other presets left that region unchanged.

Coverage remains different in several Smudge cases. The short empty-layer
stroke produced zero changed pixels in Krita in two runs, including with
20 ms between input events, and 959 pixels in Grafetto. Both implementations
skip painting on the initial sample. The comparison establishes a
short-stroke difference for the separate likeness review. The logs,
fixtures, scripts and pixel captures are archived under
`~/.local/share/grafetto/issue-872/smudge-bristle/` on the development host.
