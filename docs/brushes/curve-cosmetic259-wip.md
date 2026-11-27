# Curve zero width: inactive prototype and authoring blocker

This branch does not activate 259. `curve-cosmetic259.prototype.patch` preserves
an incomplete prototype for inspection; it must not be applied as a fix.

Pinned Krita `KisCurveOpOptionData::read` uses `getInt` without a fallback, so
missing `Curve/lineWidth` becomes zero. `KisCurvePaintOp::paintLine` multiplies
it by the line-width response and LOD, then constructs `QPen` with width zero.
`KisPainter::drawPainterPath` renders that pen into its QImage mask with only
translation; QPen zero is a one-device-pixel cosmetic pen. A Qt5 QImage probe
confirmed width zero occupies one pixel both at painter scale 1 and scale 2,
while width one becomes two pixels at scale 2. Native line antialiasing and
GPU placement are not proven identical to the existing capsule approximation.

The naive prototype permanently fixes rendered width at one and is **wrong
after user resize**: pinned `KisCurvePaintOpSettings::setPaintOpSize(qreal)`
assigns the value to integer `curve_line_width`, changing subsequent paint ops
to an ordinary nonzero pen. Its line-width slider range is 1–100. Grafetto's
`toolSlice` records only `size` and `opacity` per brush; `useToolSync` calls
`engine.setSize` both on synchronization and after user changes, so a size of
1 alone cannot distinguish an untouched missing-zero preset from a deliberate
choice of 1. `sourceDefaults.sizePx` cannot represent that distinction as a
stable rendering identity. Zero history is a separate issue: native empties
the list then accesses its first element, so this scope must require history.

Before any activation: define an explicit per-brush authored size state and
the transition from cosmetic zero to nonzero width; preserve that state across
selection/preferences, stroke-start snapshots, author/preview and replay; put
the state or resulting width in the versioned stroke format and validate it on
server/remote/plain/packed/END paths. Confirm qreal-to-int truncation and UI
clamping on the actual Krita build. New and old descriptor and stroke identities
must stay separate. Add two-stroke regression for unchanged initial width versus
user setting size to the same value 1, plus changes to fractional size, clone,
live and cold replay, Qt/native raster comparison. The prototype lacks a Python
portable validator and contains no completed authoring or replay integration.

The current public importer accepts a missing line width as width one, so it can
silently diverge; explicit zero is rejected. A narrow fail-closed guard for the
missing field is a possible independent fix, but it does not implement the
mechanism and needs regression checks across ordinary/timed/child entry points.
