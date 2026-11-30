# Krita MyPaint colour sampling

New root KPP imports and JSON MyPaint brushes in Krita bundles with active
smudge select the rectangular surface sampler. Untimed direct-tilt KPP uses
revision 257. Timed, erasing, and bundle profiles keep their respective input
and erase rules and carry the explicit sampling field. Saved profiles lacking
the field and standalone MyPaint imports use their recorded tiled sampler.

Krita bd6e8d0 MyPaintSurface::getColorImpl uses an integer rectangle centred at
the brush location, the outer-circle test, signed Qt-rounded weights and an
alpha-weighted colour mix. At centre (16, 16), radius 4, the corner at (12, 12)
gets weight 255. Grafetto accumulates the signed weights in 64-bit integers,
using premultiplied Q15 target pixels and returning rounded U8 channel values.
The sampled layer, colour space and quantization can differ from native Krita.

The pinned libmypaint kernel bounds its computed sampling radius at 1000 px.
Before reading a tile, the sampler flushes pending dabs for that tile. A painted
tile is read directly. Other tiles share one read-only 64 × 64 page, independent
of the writable transaction pool. The per-recorded-input quantization point
also applies during replay and stroke completion.

## Freehand input for new imports

The root MyPaint descriptor records `inputPolicy: "krita-freehand-v1"` for
new KPP, bundled and standalone MyPaint imports. The policy follows the brush
as it moves through timer, host refresh, external erase and sampling profiles.
Saved descriptors without the field keep their original tilt scale, first call
and final zero-pressure request.

Krita passes both signed tilt axes directly to libmypaint. The kernel clamps
each axis to [−1, 1] and computes its own declination and ascension. At every
paint request the host reads the native STROKE_STARTED state. When inactive it
submits the current pressure and position twice, with 1 s then 15 ms. When
active it uses the absolute difference from the previous recorded request time,
in seconds. Libmypaint can clear this state when pressure falls below the stroke
threshold. The same rule therefore applies after a release within a stroke or
across a replay chunk boundary. Grafetto forwards recorded zero-pressure
requests and closes the stroke after the last admitted request. Closing alone
does not draw a synthetic dab. Freehand retains the imported slow_tracking
base and mappings, as does Krita's KisToolBrush. Other Krita tools reset the
base when constructing their paintop.

This describes paint requests after host scheduling. Browser device events,
Krita smoothing and their generated request times can differ. The source
comparison covers the host contract, without a device or pixel comparison.
[Krita MyPaint paintop](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/mypaint/MyPaintPaintOp.cpp#L43-L85)
and [freehand endPaint](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/ui/tool/kis_tool_freehand_helper.cpp#L703).

## Mapping inputs in libmypaint 1.6.1

The host supplies position, pressure, tilt and elapsed time. The kernel builds
the following 18 mapping inputs for each update in
`third_party/libmypaint/mypaint-brush.c`.

| Mapping inputs | Source |
| --- | --- |
| pressure | Device pressure scaled by the exponential pressure gain. |
| speed1, speed2 | Two independently filtered speed estimates with their own gamma curves. |
| random, stroke, custom | Kernel random sample, stroke progress capped at one, and filtered custom input. |
| direction, direction_angle | Filtered movement direction modulo 180° and 360°, respectively. |
| tilt_declination, tilt_ascension, tilt_declinationx, tilt_declinationy | Pen inclination, orientation and per-axis declination derived from the two tilt axes. |
| attack_angle | Angular difference between tilt orientation and movement direction with its 90° offset. |
| gridmap_x, gridmap_y | Clamped kernel grid coordinates. |
| brush_radius | Current logarithmic base radius. |
| viewzoom, barrel_rotation | Legacy stroke calls fix host zoom at one and barrel rotation at zero. The zoom mapping uses logarithmic radius and zoom. |

Both hosts use the legacy call, which also fixes view rotation at zero. Krita's
surface callback ignores the lock-alpha argument and handles colorize inside
the dab. Opacity mapping in the kernel and changes made by the host opacity
control are separate stages. A source comparison of these inputs does not
establish identical random sequences, device timing or pixel output.
