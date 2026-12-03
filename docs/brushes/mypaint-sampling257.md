# Krita MyPaint colour sampling

New root KPP imports and raw MyPaint brushes (standalone or bundled) with active
smudge select the rectangular surface sampler. Untimed direct-tilt KPP uses
revision 257. Timed, erasing, and bundle profiles keep their respective input
and erase rules and carry the explicit sampling field. Saved profiles lacking
the field use their recorded tiled sampler.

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

The root MyPaint descriptor records `inputPolicy: "krita-freehand-v2"` for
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


## Base values applied by the host

Krita sets the three colour bases from its foreground colour. In the RGB path,
saturation below 1e-6 gives a hue of −1 degree. The new freehand policy
passes that sentinel divided by 360 to libmypaint. It also passes the
logarithm of half the recorded positive diameter, including a preset base of
−2 (diameter about 0.271 px). The kernel then evaluates mappings and clamps
the actual dab radius. Earlier policies retain the 0.2 px host base-radius
floor and their achromatic hue of zero.

A raw MYB sets EraserMode from its float eraser base rounded by Qt. From 0.5
upwards, new imports select the existing external erase callback and reset
the kernel eraser base to zero while retaining its dynamic inputs. KPP sets
this mode independently in its outer settings. A KPP composite of erase alone
selects external erase while keeping the kernel base. Both profiles replay
their recorded choice. The native lock-alpha argument is ignored. Grafetto
still uses the Q15 tiled rasterizer for normal and colorize coverage.

New Krita imports apply opacity as an absolute kernel base and preserve the
mapping ordinates. Earlier profiles scale both the base and the ordinates.
Grafetto's pressure switches can suppress selected pressure mappings. Raw MYB
loading also round-trips the radius, hardness and opacity options through
Krita's option writer, which can round curve points.

A new Krita import schedules stationary host requests only when the KPP enables
its airbrush. The kernel still uses the saved `dabs_per_second` base and mappings
to generate internal dabs over the elapsed time between host requests. Saved
descriptors with a synthetic 60 Hz clock keep their recorded timing.

## Comparison with Krita 6.0.4.1

The Flatpak recipe selects libmypaint 1.6.1, the same source revision as
Grafetto's WASM. The generated setting and input tables match all 64 settings
and 18 inputs. The pinned source rebuild with emcc 3.1.6 reproduces the checked-in
WASM byte for byte. Constants and curves reach the kernel through the same
schema. The legacy brush API takes pressure, tilt, position and elapsed time.
Several inputs are computed inside the kernel. Krita applies its paint device
LOD scale to the host radius. Grafetto renders in document coordinates and
applies view zoom separately.

Nine authored KPPs exercised the default, pressure to size, pressure to
opacity, tilt, hardness, dab density, subpixel radius, smudge and erasure in
native Krita and in Chromium with the real WASM. The default footprint was
24 px in both. At pressures 0.1, 0.49 and 1, the size curve gave 4/8/24 px in
Krita and 6/8/24 px in Grafetto. The tilt curve gave 14/30/29 px and 13/30/30 px
respectively. Both produced a visible density pattern, carried color into a
transparent strip with smudge, and erased the stroke center. Opacity, hardness
and erasure changed coverage in both, with visible edge coverage differences.
The subpixel case at log radius −2 changed two rows above the comparison
threshold in Krita and zero in Grafetto. The host forwards that base radius.
Surface coverage at subpixel scale remains an approximation.

Spatial requests in freehand strokes now follow the native spacing law even
with the airbrush off. That preserves intermediate points and their elapsed
time on the way to libmypaint without adding stationary ticks. The real WASM
and host tests covered pressure switching, diameter changes between input
events, the first event, tilt, subpixel base radius, and the timing and erase
paths. The focused run passed 27 JavaScript and 11 Python cases.
