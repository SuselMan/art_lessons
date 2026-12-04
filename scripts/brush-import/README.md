---
layer: tooling
summary: импорт внешних кистей
---

# Offline brush import

Offline conversion of Procreate `.brush` / `.brushset` , Photoshop ABR 1/2 sampled and 6/7/9/10, and Krita `.kpp` / `.bundle` into Grafetto's shared `BrushDescriptor` contract. Python's standard library reads archives, keyed plist objects, Photoshop Action Descriptors and VMAL channels. Pillow decodes/resamples images; no external converter or vendor engine runs.

```sh
pnpm install --frozen-lockfile
node scripts/brush-import/build_bristle_saturation.mjs
python3 -m venv ~/.local/share/grafetto/brush-import-python
~/.local/share/grafetto/brush-import-python/bin/pip install -r scripts/brush-import/requirements.txt
~/.local/share/grafetto/brush-import-python/bin/python scripts/brush-import/convert.py \
  --output ~/.local/share/grafetto/brush-import-catalog \
  /path/to/pack.abr /path/to/pack.brushset
~/.local/share/grafetto/brush-import-python/bin/python -m unittest discover -s scripts/brush-import -v
```

The `Brush importer Python suite` workflow runs daily at 03:00 UTC on the
default branch and can also be started manually from Actions. It is independent
of PR and deployment gates. It uses a full Git checkout because regression tests
read pinned ancestor files. Missing optional historical fixtures are reported as
skips, not passes. A scheduled run checks the published default branch, not
unpushed local commits.

The build command creates the ignored `compile_bristle_saturation.mjs` helper
in this checkout. Run it after installing dependencies and before importing
brushes or running the Python suite, including in a fresh CI checkout. It is
also built by the server Dockerfile. Building the helper does not imply that
the complete Python suite passes; existing failures are tracked separately.

Pass all source packs in one invocation: `manifest.json` is replaced, not appended. Output belongs outside Git. The converter does not delete files from an existing output folder. Asset binaries absent from the new manifest are unreferenced; use a new output folder when changing source packs. Do not redistribute commercial brush assets or commit them.

For Krita ASC CDL, named KoColor profiles must be available to the importer.
Set `GRAFETTO_KRITA_ICC_PATH` to an OS-path-separated list of trusted ICC files
or directories if the profiles are outside the standard Krita and system
directories. The importer converts the controls to sRGB for the RGBA8 canvas.

## Manifest v1

- `schemaVersion: 1`
- `brushes: [{descriptor, name, source, warnings, compatibility?}]`: shared `BrushDescriptor`, UTF-8 display name, source basename, explicit approximation warnings.
- `assets: [{id, size, file}]`: `id = "asset:" + SHA256(raw)`, `file = SHA256(raw) + ".bin"`. Exactly `size * size` bytes, one unsigned 8-bit luminance channel, **white = coverage**. `size` is a power of two up to 2048. `descriptor.tip.mask` and optional `descriptor.texture.id` refer to asset IDs. Duplicate raw pixels share a single asset. The SHA covers pixel bytes, whose length determines size.
- `skipped: [{name, reasons}]`: brushes without embedded shape/grain or supported sampled tip. Missing built-in Procreate resources are never silently substituted.

Tips are centered in a transparent POT square, retaining original pixels until dimensions exceed 2048. Larger tips are proportionally resampled, with a warning. Grain is resampled to square POT; non-square grain may change aspect, reported as a warning. Alpha multiplies image luminance. ABR samples already encode positive coverage and are not inverted heuristically.

Imported descriptors have `id: imported-<24 hexadecimal digits>`, immutable preset versions4 (ABR),26 (Krita),5 (Procreate) and behavior schema2, `model: stamp` or `mixer`; the ID hashes source settings, all final rendering fields (including shape/grain content hashes), and the importer schema/version. Source file paths are not persisted. Preset identity/settings are immutable at runtime. A future importer which changes rendering must bump its import version/identity rule; it must not overwrite referenced resources.

## Fidelity and supported subset

Importer rendering versions **3/4/5/6/7/8/9/10/11/12/13/14/15/16** emit optional `descriptor.behavior.version: 2` and per-brush `compatibility: [{feature,status,detail}]`. Existing imported IDs and historical manifests are not rewritten; old built-in tokens intentionally resolve to the current pre-release set. `approximate` means source semantics are retained but Grafetto's formula differs or the archive transfer function is undocumented; `unsupported` identifies an active lost feature. Neither status promises Photoshop/Procreate pixel equivalence.

ABR 6/7/9/10 minor 1/2: descriptor blocks plus both the minor-1 bitmap layout and minor-2 VMAL/fixed-preamble layouts, raw/PackBits 8/16-bit samples; 16-bit converted to 8-bit coverage. Embedded grayscale/RGB `patt` records use a separate bounded VMAL reader (indexed/CMYK rejected). Computed round tips, tip transforms, shape/scatter/count dynamics, pressure/tilt/direction/fade controls, color jitter, tool options, texture and one dual component are retained. Unknown blend modes/controls, projection, pose, noise, mixer/smudge tools and foreground/background mixing produce specific compatibility notes. Legacy 1/2 sampled records are supported with bounded per-record resynchronization; computed legacy records are skipped because shape metadata is undocumented. Modern variants, patterns and legacy are synthetic-fixture tested; the owner's real reference pack is 6.2.

Procreate: signed pressure curves, source spacing down to 1e-6, shape Rotation (stroke following, distinct from pencil azimuth), random orientation per stroke, count/count jitter, moving grain settings, rendering flags, wet/burnt edges, wet-mix fields, pressure taper and one secondary archive are retained. Normalized count is approximated linearly to 1–16; published numeric blend identifiers are decoded; rendering formulas and private archive-to-handbook scales remain explicitly approximate. Small spacing is declarative: runtime must enforce its own minimum pixel step/budget. Any active Wet Mix scalar or recursive rendering selects the mixer model, including charge/dilution-only presets, so wet parameters execute rather than remaining inert on stamp. Load/pickup/strength mappings are explicitly approximate. Dry presets retain stamp. Dual components have independent spacing/scatter/count/dynamics/grain and optical Wet Mix coverage in the common renderer. Separate secondary canvas-colour pickup and final retrospective mixer-tail recomposition remain approximations. Azimuth, mapped tilt/speed/pressure dynamics execute from recorded input. Remaining unmapped scalar fields are reported individually, not silently presented as supported. Factory bundled images are never substituted when absent.

## Portable export import

Krita `.kpp` and `.bundle` are also accepted: Pixel Brush, Color Smudge approximation, erasers, circle/rect tips, embedded or bundled GBR/PNG masks and PAT/PNG grain, pressure/tilt/speed/direction curves, scatter and one independent masking brush. Animated GIH tips, SVG/text generators and specialized paint engines are reported as unsupported; missing resources are not replaced with thumbnail pixels. XML and archive limits apply before resource decoding.

The CLI also accepts `.grafetto-brushes.json`: `{library, assets: {"asset:<sha256>": "<base64 raw>"}}`. This keeps exact descriptor IDs. Envelope/counts/paths/dimensions/asset-reference/SHA256/decoded-size limits are checked before writes (360 MiB encoded, 256 MiB raw). Runtime **must still run the shared `isBrushLibrary` semantic guard** before serving/importing the resulting catalog; Python does not duplicate all TypeScript descriptor constraints. Extra payloads, nested dual components, duplicate IDs and corrupt raw bytes fail closed.

ZIP expansion, nesting, record lengths, dimensions, channel counts and RLE rows are bounded. The CLI is also invoked by the bounded server worker for uploads; runtime catalog validation remains mandatory before installation.

Format references used for independent implementation: [ag-psd ABR reader](https://github.com/Agamnentzar/ag-psd/blob/master/src/abr.ts) (MIT), [Adobe shared descriptor structures](https://www.adobe.com/devnet-apps/photoshop/fileformatashtml/), [BrushBox byte-level research](https://github.com/Stef4678/brushbox/blob/main/docs/abr-format-spec.md). No GPL implementation was copied. Tests build synthetic inputs and contain no commercial source pixels.

## QA

`QA_OUTPUT=/private/evidence QA_URL=http://127.0.0.1:5386 npx tsx e2e/brushImportQA.ts`
uses the existing browser harness against a separately running stack with the real
owner-supplied catalog. It checks picker selection, cold peer resources, two
formats, undo/redo and reload. It is not part of CI: source packs are private.
CPU/GPU differences are measured on decoded pixels, not PNG byte hashes.
`e2e/brushImportDevice.cjs` is a separate hardware witness with its own browser
which closes in finally. It reuses an installed Playwright via NODE_PATH.

The pre-release renderer was unified by explicit owner decision: old built-in tokens use the current set. See ADR017 consolidation and [research notes](RESEARCH.md) for verified facts, approximation boundaries and the deferred vendor-reference comparison.

Krita importer rendering version4 adds single/multiple sensor transfer curves through the shared runtime, up to four supported controls per target. Unsupported sensor types and non-product combination modes are reported; curve interpolation and sensor normalization require vendor calibration.


Procreate rendering5 separates Bleed/Wet Edges coverage from Blur/Pull colour
transport. Unknown MixSoftening and modulated transfer are reported explicitly;
Grade changes grain contrast rather than exhaustion. Rotated footprints are not
clipped to one radius, and mixer imprints beyond512px keep full world coverage at
bounded pickup resolution. See RESEARCH.md for approximation and migration limits.

The revision number is a compatibility label, not the sole identity: the complete descriptor and source settings are hashed, so changed settings already receive a new content ID. ABR importer version4 reads published Mixer/Smudge tool keys `wetness` and `Prs ` (strength), retaining older aliases as fallbacks. Load/mix reservoir flags remain approximate; no `dryness` interpretation is guessed.

Krita Color Smudge honours `PressureColorRate` and `PressureSmudgeRate`: unchecked/missing options map to load 0 and pickup 1; enabled options without saved Value default to 1. This correction changes the content-derived descriptor ID even with descriptor version 4, because identity covers the complete final mixer parameters and source hash. Existing ID/version resources remain immutable.

### Официальный штатный набор Krita

Воспроизводимая загрузка файлов из ревизии, указанной в манифесте штатных ресурсов. Версия приложения для сверки кистей закреплена в [эталоне совместимости Krita](../../docs/brushes/krita-compatibility.md).

```sh
python krita_stock.py --cache /path/to/private/source-cache --output /path/to/catalog
```

`krita-stock-sources.json` фиксирует размер, SHA256 и Git blob SHA1 каждого
официального файла. Повреждённый существующий cache отклоняется; скрипт его не
перезаписывает. Текущий default: Krita4 bundle, RGBA bundle и 16 loose KPP;
`--include-legacy` дополнительно включает Krita3 отдельным source group в отчёте.
Точные ID-дубликаты исключаются с записью в `stock-report.json`. Все skipped
сохраняются с причиной; импорт не означает идентичность движку Krita.

Лицензии ресурсов следует отличать от GPL приложения: `meta.xml` Krita4 и
Krita3 bundle указывает CC-0. Авторы Krita4: Deevad (David Revoy), производные
кистей Ramon Miranda, Razvanc, Radian, Wolthera, Storm, Scottyp и других.
Krita3: Timothée Giet, Ramon Miranda, David Revoy и другие. RGBA: Ramon Miranda;
точная строка лицензии «Same as default brushes in Krita». Для loose KPP нет
индивидуального license field: общий `krita/data/README` описывает CC-BY-3.0
старых GBR/GIH/VBR и credit David Revoy / Blender Foundation / Ramon Miranda,
но не устанавливает однозначно лицензию каждого нового watercolor preset.
Не маркировать все loose ресурсы CC0 без дополнительного подтверждения.
Сырые bundle, KPP и изображения в Git не включать.

Формат embedded pattern подтверждён официальными
`plugins/paintops/libpaintop/KisEmbeddedTextureData.cpp` и
`libs/image/kis_properties_configuration.cc` закреплённого commit: XML
`type="bytearray"` добавляет внешний base64 слой; затем embedded pattern
декодируется как base64 ресурс при отсутствии linked pattern. Период текстуры
берётся из исходной ширины, а не размера квадратного GPU cache. Неквадратные
текстуры и vendor texture application сохраняют предупреждение приближения.

Standard default circle/rectangle tips retain separate horizontal/vertical fades
and scale-dependent U8 sampling in a generic procedural profile shared by stamp
and mixer renderers. The supported gate is spikes2/randomness0/density1 and
constant softness1; other settings retain explicit unsupported warnings. Native
scalar/SIMD rounding and undefined hard-circle boundary conversion remain
comparison limits. Historical descriptors keep their original renderer path.

Eligible circular AA Gaussian stamp tips retain erf profile parameters instead
of a scaled bitmap. The renderer uses the actual dab radius, U8 quantization,
one-pixel AA and scalar3x3/6x6 small-tip sampling. Initial eligibility requires
ratio1/spikes2/randomness0/density1; other Gaussian tips retain the previous
sampled256 bitmap and explicit approximation warning. Wet samplers reject the
Gaussian profile. Float32 erf precision and native subpixel placement still
require GPU comparison; pixel equivalence is not claimed. Gaussian rectangles, curve generators,
spikes and random density retain explicit compatibility warnings. Krita adaptive
spacing retains its coefficient; anisotropic metrics and spacing sensors remain
subject to the renderer compatibility warning.

The stock runner resolves shared static raster resources across the selected
installed bundles, including references from loose KPP and RGBA presets.
Conflicting resources with the same basename are rejected by the resource
reader; animated GIH and SVG are still skipped instead of selecting a frame or
substituting a circle.

GIH current-stock image pipes retain all equal-sized frames and the one-dimensional
random/incremental selection mode. Random selection uses Grafetto deterministic
per-dab randomness, not the vendor RNG. Other dimension/selection modes and unequal
frame dimensions fail explicitly. Exact EOF after fewer complete GBR frames is
accepted as Krita does (official fairy-dust declares4, contains1), with an explicit
compatibility warning; partial frames are rejected. RGBA pipe pixels currently
contribute alpha only, with an unsupported-colour warning. All native static and
pipe raster tips include square `maskBounds` matching exact POT padding, including
half-texel offsets for odd dimensions; Gaussian256 masks already fill the cache.

Before publishing a stock catalog, build the current shared package
(`pnpm --filter @grafetto/shared build`). The stock CLI then runs
`node validate_catalog.mjs /path/to/catalog/manifest.json /path/to/catalog/validation.json`
and fails if the whole library or any recursive component fails the real shared
TypeScript guard. The report records manifest and guard SHA256. Python tests
alone do not establish that the server can accept the catalog.

Krita curves extend their first/last value outside defined knots, as specified
by `libs/image/kis_cubic_curve.cpp`117–125. The converter explicitly adds missing
boundary knots without changing native internal control points. This does not
remove the separate cubic-versus-linear interpolation limitation. A tight POT
with an odd short side is padded to the next POT to keep the centered square
crop inside texture bounds without shifting native mask pixels.

The stock runner additionally rasterizes the single official
`leaves-scattered.svg` using the already installed Node sharp/librsvg. This is
**offline stock only**: the helper accepts exactly20404 bytes with SHA256
`9ccd89dfbbd74096b858374700629b94413855276c8075db3f8cbef72e9baa5a` before
rendering. No arbitrary SVG upload support is enabled. The input is audited,
fixed and integrity-checked independently of the bundle. Subprocess limits:
20s timeout,96MiB JS heap, one libvips worker,1M input pixels,4MB PNG output.
Krita's SVG path renders to a white1000px canvas before mask conversion
(`libs/brush/kis_svg_brush.cpp`30–59); this is reproduced, with an explicit
Qt-versus-librsvg antialiasing approximation warning. No new dependency is
installed. General untrusted SVG needs a separate bounded safe renderer and
continues to fail explicitly.

Krita importer rendering version5 identifies the new stock conversion: animated
frames, native mask UV bounds, adaptive spacing and source default metadata.
All presets are re-identified, including brushes whose raster settings did not
change, so installing the catalog never rewrites historical version4 metadata.
Old manifests and replay resources remain immutable.

Krita rendering version6 compiles original natural-cubic knots (including corner
flags) into bounded256-sample double lookup curves. The shared scalar evaluator
uses constant-time uniform interpolation with the declared sample snapping rule;
legacy sparse curves retain their former arithmetic. Synthetic endpoint knots
are not included in the spline solve. Unsupported sensor-combination modes remain
explicit warnings. Version5 and older catalog IDs are never rewritten.

Stock manifests use compact JSON without numeric rounding: version6 LUTs plus
historical metadata can otherwise exceed the server2MiB file envelope through
whitespace alone. The CLI validation reports file bytes and rejects catalogs
over that existing quota; it never drops historical presets to fit.

Krita rendering version7 resolves image-brush application from native/legacy
flags. Plain ALPHAMASK PNGs use inverse integer Qt gray multiplied by alpha,
even when an opaque alpha channel exists; grayscale GBR retains its positive
opacity convention. GIH applies this rule to every image frame. LIGHTNESSMAP,
IMAGESTAMP and GRADIENTMAP material remains explicitly unsupported, retaining
the previous approximation; custom image-mask brightness/contrast adjustments
also report unsupported. No lightness/RGB shader is implied by this fix.

Version7 Color Smudge additionally retains initialLoad=effectiveColorRate and
SmudgeRateSmearAlpha (legacy absent defaulttrue). Dulling/smearing algorithms
remain approximate. Rebuild/validate/install a NEW version7 catalog separately;
version6 metadata/assets and the comparison baseline must remain untouched.

Krita version8 selects `mixer.source: previousCanvas` only for legacy engine,
SMEARING mode0, effective ColorRate0. Absent engine/mode use native false/0
respectively. Dulling/new-engine/foreground paint keeps approximate carried
pigment. SmudgeRate sensor curves remain unsupported and are reported when
active. This creates new immutable IDs; older catalogs must not be rewritten.
Version8 did not apply `krita_texture.py`; since version10 import compiles texture tone with it (see below).

Krita version9 retains enabled SmudgeRate curves as `mixer.pickupDynamics`,
using the common bounded (maximum4) product sensor controls and native LUTs.
Disabled options or UseCurve=false emit no dynamics; non-product combinations
and unknown/excess sensors retain explicit unsupported reports. Version8
curve limitations above describe historical resources, which remain immutable.

Krita version10 compiles multiply/subtract texture tone offline, preserving
native pattern grid in top-left POT padding, fixed/random phase flags and
product strength sensors. The scaled size and smooth filter use Qt itself
(QTransform::mapRect, 2x2 floor, KeepAspectRatio, ARGB32 SmoothTransformation,
see `krita_texture.py`); scaled grids above2048 are explicitly reported/downsampled
with native world period retained (periods above8192 rejected). Other texture
application modes retain explicitly unsupported legacy grain approximation.
New application modifies dab alpha BEFORE flow/opacity, not a pressure threshold.
Historical descriptors remain unchanged. Exact integer channel rounding and GPU
sampling still require native comparison; no pixel equivalence is claimed.

Krita version11 compiles enabled single-additive ascension Rotation sensors to
raw `tiltDirection`, including native neutral zero-tilt orientation. The native
sensor curve precedes angle strength; mapped response is .5+s*(.5-C(u)). Other
rotation sensors, mixed combinations, disabled curves and out-of-range strength
remain explicitly unsupported. Correct inverse-gray masks remain unchanged;
old opaque mask rectangles had hidden missing rotation on narrow flat tips.

Krita version12 converts native internal angles to the common clockwise screen
convention: base angle is negated (both auto and image tips), and compiled
single-additive response is .5+s*(C(u)-.5). Version11 matched the internal
scalar but missed native raster handedness; asymmetric nonzero-tilt witnesses
now verify physical leg directions. Version11 descriptors remain immutable.

Krita version13 retains stamp LIGHTNESSMAP tips as source-alpha `tip.mask` and
adjusted straight-gray `tip.material` CAS planes. Animated grayFrames are paired
by index with existing alpha animation, including repeated alpha IDs. Native
adjustments/migration compile offline; strength defaults1 when unchecked.
Active lightness-strength curves remain explicitly unsupported (constant kept).
The renderer must premultiply gray before filtering, unpremultiply the sampled
gray, apply native RGB shift/gamut lightness mapping, and premultiply final RGB
once. RGB/gradient applications and mixer lightness still use explicit unsupported
fallback; paired planes alone do not promise native filtering/rounding identity.
Version13 is shared with the separate legacy pure-dulling sampling migration;
older descriptors are immutable, and no catalog is automatically installed.

Krita version14 selects previous-canvas legacy Color Smudge only for resolved
ALPHAMASK, old engine, Normal foreground composite and MergedPaint=false.
This gate applies to pure and foreground profiles alike; other strategies keep
explicit unsupported carry approximation. Previous-canvas load/initialLoad stay0;
foreground.rate=max(1-RAW SmudgeRateValue,.2)*effectiveColorRate, with ColorRate
sensor dynamics. Unchecked SmudgeRate gives pickup1 but leaves RAW strength in
the foreground prefactor. Both raw rate settings must be finite0..1 or import
rejects them, rather than silently changing clamp order.
Mean sampling retains SmudgeRadius dynamics; missing radius strength is native3
(version<2 migrates percent/100). Native Color Smudge does not use FlowOption,
so this branch emits flow1 and no flow dynamics; existing opacity is not doubled.
Sensor fallback honours CustomOption flags before legacy CurveOption data.
Portable imports validate bounded foreground/radius controls before any writes.
Native adaptive mean/byte rounding remain approximate, not pixel equivalence.

Krita version15 retains native scatter axis placement: X along path, Y normal
to path, both independent uniform square, each using full nominal diameter
amplitude. Native integer-bbox diameter and RNG still differ. Both axes off
omit scatter. Circular SoftId/spikes2/AAoff/randomness0/density1 tips compile
native cubic coverage C(r²), using author-diameter4x lookup resolution plus2
extra samples, to a static256px bitmap. This retains non-monotonic hollow/ring
profiles instead of a hardness ramp. Ratio uses existing tip aspect mapping;
native scaled/subpixel AA and scalar/SIMD rounding remain approximate. Other
soft-generator families stay explicitly unsupported; malformed/singular curves
reject rather than fabricate a radial mask. Version14 foreground mapping is
retained, and historical descriptors remain immutable.

Krita version16 retains checked spacing strength/sensors as fixed diameter or
Krita-auto spacing profiles. Strength scales the coefficient; response applies
AFTER diameter/auto law and BEFORE native.5px distance floor. UseCurve=false
keeps configured constant strength, and updateSpacingBetweenDabs=false does not
disable pressure response. Only explicit Spacing/Isotropic=true emits isotropic.
Zero fixed/auto result uses equivalent diameter coefficient0 (same final floor),
without synthetic controls; positive auto coefficients retain the bounded.001
minimum with an explicit unsupported warning if raised. Disabled pressure spacing
leaves historical fixed spacing behavior absent, except a native saved zero or
explicit isotropic profile. Anisotropic characteristic dimensions, update clock
and subpixel distance accumulation still need calibration. Portable profile
validation checks dynamic bounds before any asset writes. Version15 scatter
and soft-curve behavior is retained; no catalog is automatically activated.

## Stage39: static radial curve lookup

Circle soft generators with spikes2, randomness0, density1, AAfalse and unchecked
Softness (missing means unchecked) compile to `tip.profile.kind: radialCurve`.
An active Sharpness option retains the prior bitmap approximation instead of
combining a threshold with this capability. Active Softness also retains that
explicit unsupported fallback, even when its current strength is constant1.
No material, animation or image-sampling combination is introduced.

The LUT keeps source-authored `R=qRound(max(W,H)*4)` independently of effective
child size. It contains R+2 clamped natural-cubic samples at j/(R+1), with corner
runs and authored outer knots preserved. The sensor identity shortcut expands to
an explicit table; sensor endpoint epsilon and sign semantics are absent.
Samples are rounded to UNORM32 big-endian words, then stored as4bytes/sample in
a zero-padded power-of-two byte square (minimum side4), using normal immutable
CAS assets without resampling. Profile `encoding` is `unorm32be`, `antialias`
is false. Portable validation requires an existing lookup asset with at least
4*(R+2) bytes and recursively validates child descriptors before any file write.

Affected descriptors and their containing parents use version31; other profile
versions remain unchanged. Independent closed-form tests cover R4/5/220/240/300/
440/2400, integer/half-step lookup positions, outer knots, corner rings, cubic
curves, endpoint values and packed quantization. These are source-law witnesses;
GPU precision, physical geometry and native pixel parity require separate QA.

## Stage41: exact native fuzzy-stroke keys

Active Krita `fuzzystroke` controls now carry
`randomSource: {kind: 'qt6Taus88', key: '<option>FuzzyStroke'}` for the pinned
Krita 6 build on 64-bit little-endian hosts. Previously imported
`qt5Taus88` controls still select their original hash. The original
QString text is retained (UTF-16 length1..128, no NUL); it is never reconstructed
from the legacy32-bit SHA tag. Same-option primary/child controls carry the same
key so the engine can preserve native keyed correlation. Disabled options still
ignore stale sensor XML. Only descriptors containing this new control, or a
child containing it, advance to version32; all other descriptors remain stable.
Portable validation accepts either the exact-key source or a historical numeric
`randomStream`, never both, and neither on other control kinds. Native sequential
per-dab RNG scheduling is not changed by this importer capability.

## Stage43: sequential XY readiness, disabled by default

`convert_krita(..., sequential_xy=False)` preserves existing output. Only an
explicit Python keyword `sequential_xy=True` can opt a compatible top-level
single Gaussian/XY-scatter descriptor into version33 and
`behavior.sequentialRandom={version:1,kind:'qt5Taus88',policy:'scatterXY'}`.
No CLI flag or stock build default enables it. The offline semantic mirror in
`sequential_xy.py` follows shared `isBrushSequentialXYCompatible`; the runtime
shared guard remains authoritative. Independent child policies and every other
random consumer/effect family are excluded. Portable validation checks the
strict policy and same semantic gate before writing output.

This is readiness, not activation or native equivalence. Live requests require
recorded gesture seeds and source allocation metadata (`sourceSize`,
`sourceScale`, codec3) supplied by the engine; the importer must not fabricate
these from authored brush defaults. GPU oracle acceptance is required before
emitting/activating a new stock catalog with this capability.

### Tangent Normal

`paintopid=tangentnormal` imports the ordinary alpha mask, size/opacity/scatter, tilt/drawing-direction/mixed normal colour, elevation sensitivity and all six RGB swizzles. Foreground colour is ignored. The author viewport rotation is recorded once per gesture; ordinary tiles/live packets/undo/replay render the same descriptor. RGB8 normals use regular layer composition, without implicit vector renormalization. Stylus Rotation mode is rejected until twist is recorded; canvas mirroring and changing viewport rotation during a gesture are not supported by this adapter. The stock `w)_Texture_Normal_Map` is supported.

### Combined sensors and Mirror

Size-like compound responses preserve scaling product/sum/max/min/difference,
signed additive sums and each leaf curve. Flat expressions are bounded to16
leaves; the option constant participates before clamping and remains applied
once by the caller. Nonunit nonlinear ColorRate, absolute size-like sensors and
unrecorded twist remain explicit limitations. Legacy product descriptors retain
previous rendering. Mirror uses one response threshold>=0.5 for enabled axes;
unchecked Mirror or two disabled axes never activates stored sensor settings.
New source formats57/58; existing operation/dab protocol is unchanged.

## Native host timing195

Genuine checked canonical KPP host timers use the [version195 native timing contract](NATIVE_TIMING195.md). The host and engine rates are independent resolved values, including native defaults1/20 and rate0 LONG_TIME. Source settings/resources and older recorded descriptors remain immutable; family callbacks derive from the retained native payload.

### Pixel Brush: radial AA, foreground/background mix, Greater

Descriptor versions 196–198 cover narrowly scoped ordinary root Pixel Brush
presets: antialiased radial curves, pressure-controlled foreground/background
mixing, and Krita's Greater alpha composite. Other combinations continue to be
reported as unsupported rather than silently treated as equivalent. Color mix
captures an opaque background for replay; the current editor supplies white and
does not expose a background-color picker. GPU floating point, color profiles,
and native integer rounding can differ from Krita.

Krita Pixel/Color Smudge HSV options retain supported per-dab and per-stroke
random sensors, including bounded saturation combinations. Mixed Hue sensors
use the native wrapped additive-angle law (`native-hue-v1`), with author-captured
stroke seed and time where required. Native color-space quantization and the
per-dab random sequence remain approximate. Other sensor combinations are still
reported as unsupported.

### Angular lightness pipes with corner fans

Version 202 covers root Pixel Brush presets combining a multidimensional angular
Lightness pipe, Wash accumulation and an authored corner fan. The recorded source
requests and random seed are retained for replay. Bounded combined saturation or
value sensors with nonunit strength use `native-hsv-strength-v1`; unsupported
sensor combinations remain explicit. Large Lightness frame banks stream through
the existing bounded GPU texture cache. Source input smoothing, native random
sequence, ICC conversion and pixel rounding can still differ from Krita.

### Spray spacing above two diameters

Krita's saved Spray/spacing is multiplied by half the diameter. Values up to 10 are accepted: the precise coefficient is stored in the source spacing profile while the legacy descriptor field remains bounded to 2. The runtime uses the source coefficient above that legacy bound; existing smaller spacing retains its historical behavior.

### Профиль ресурсов Krita

Чтобы импортировать пресет вместе с ресурсами из своего профиля Krita,
укажите папку с `resourcecache.sqlite` и нужные KPP:

```sh
python3 scripts/brush-import/export_krita_profile.py \
  --profile /path/to/krita --output with-resources.bundle brush.kpp
```

Загрузите `with-resources.bundle` через импорт кистей Grafetto или передайте
его в `convert.py`. Веб-загрузка принимает архивы до 512 МиБ. Экспортёр читает базу в режиме read-only. В архив входят
выбранные пресеты, текущие файлы поддерживаемых кистей, текстур, градиентов
и палитр, а также их имена, статус активности и исторические MD5.
Историческая ссылка разрешается в текущую версию ресурса. Экспорт читает
обычные папки ресурсов и локальные `.bundle`, включая их папки
`_modified`. Он сообщает число пропущенных записей для недоступных файлов
и неподдерживаемых форматов. База SQLite в архив не попадает. Архив содержит
файлы всех доступных ресурсов указанных типов из данного профиля.

При ручной сборке архива поместите в `META-INF/grafetto-krita-resources.json`
объект с `version: 1` и массивом `resources` в порядке регистрации. В каждой
записи укажите `member` (путь в архиве с префиксом типа ресурса),
`filename` (имя файла относительно папки типа в Krita), `name` (имя в Krita),
`active` (логическое значение) и `history` (список исторических MD5).
MD5 текущего файла вычисляется из его содержимого. При наличии обычного
манифеста Krita каждый `member` должен быть зарегистрирован в нём.
