# Masking master size: review candidate

Version 260 is limited
to an untimed root Pixel and a procedural elliptical independent mask; other
roles and unsupported options fail closed. A captured policy applies the
parent's unpressured source diameter times the coefficient, bounded to 3000,
then applies child pressure. The KPP does not contain Krita's configurable
maximumBrushSize, so 3000 is explicitly recorded and reported as an assumed
default, not claimed native fidelity for other user configurations.

The source ratio must be finite canonical QString within 0.000001..100000;
existing ratios 0.01..8 retain their previous descriptor path and identity.
Typed coefficients, timers, noncanonical master flags and other unproven
configurations remain rejected. Versioned state and source fields are retained
in packed replay, and existing descriptor versions remain unchanged.

An isolated Chromium/SwiftShader engine probe with temporary runtime and library
gate changes drew pixels and reproduced a split stroke in one batch; a child
identity mismatch was found and fixed during this probe. This was not a native
Krita pixel comparison, full browser stack, undo, context-loss or broad GPU
verification. Re-run the opt-in harness against the final candidate before
claiming its result for the new SHA. User font/ICC, native rounding and
non-default Krita size settings remain unverified.

Source review (2026-12-01, pinned bd6e8d061d): `MaskingBrushData::read` sizes the
mask once from the unpressured master size times the coefficient and caps it at
`KisImageConfig::maxMaskingBrushSize() = min(15000, 3 * maximumBrushSize)`, which
is 3000 for the default 1000. `UseMasterSize` is read with `getBool`, so any text
except "", "0" and "false" enables it. Pixel comparison with Krita is still open.
