// Shared scaffolding for engine-level integration tests (#101): a fake
// <canvas>-like object backed by MockGL (see ./mockGL.ts), a real
// PencilEngine constructed against it, and small builders for the
// structural/pixel Operations these tests append directly via
// `appendOperation` — bypassing PointerInput entirely, the same way a
// `room_state` replay or a `peer_operation` would (see the docstring on
// `appendOperation` in engine/index.ts: it is deliberately origin-agnostic).

import { nanoid } from 'nanoid'
import { isBrushLibrary, type BrushDescriptor } from '@grafetto/shared'
import hatchingCandidate from './hatching265.fixture.json'
import type {
  AreaClearOperation, AreaFillOperation, AreaPasteOperation, AreaTransformOperation, Dab, ImageImportOperation, LayerAddOperation,
  LayerDeleteOperation, LayerDuplicateOperation, LayerMergeOperation, LayerTransformOperation, SelectionShape,
  StrokeOperation,
} from '@grafetto/shared'

import { PencilEngine, type PencilEngineOptions } from '../index'
import type { Matrix3 } from '../src/raster/matrix'
import type { AccumulationBuffer } from '../src/buffers/AccumulationBuffer'
import type { CheckpointStore } from '../src/oplog/checkpointStore'
import type { ILayerBuffer } from '../src/buffers/ILayerBuffer'
import { __setPaperLoaderForTesting } from '../src/paper/paperLoader'
import { PAPER_BAKE_RESOLUTION } from '../src/paper/paperConstants'
import type { PointerData } from '../src/input/PointerInput'
import { TiledLayerBuffer } from '../src/buffers/TiledLayerBuffer'
import { TILE_SIZE, tileWorldRect } from '../src/buffers/tileMath'
import { MockGL, type MockLocation, type UniformValue } from './mockGL'

// jsdom is not used (vitest env is 'node' — see root vitest.config.ts), so
// rAF/cancelAnimationFrame don't exist; PencilEngine's constructor/destroy
// call them unconditionally. Stub once, process-wide.
if (typeof globalThis.requestAnimationFrame === 'undefined') {
  globalThis.requestAnimationFrame = ((cb: FrameRequestCallback): number =>
    setTimeout(() => cb(Date.now()), 0) as unknown as number) as typeof requestAnimationFrame
  globalThis.cancelAnimationFrame = ((id: number): void => clearTimeout(id as unknown as ReturnType<typeof setTimeout>)) as typeof cancelAnimationFrame
}

// Real fetch()/DecompressionStream (paperLoader.ts's default loader) don't
// exist in vitest's 'node' environment — no browser, no dev server to fetch
// from. Install a synchronous, deterministic stand-in once, process-wide,
// same pattern as the rAF stub above — individual tests that care about the
// *loading* behavior itself (cache hits, placeholder-then-swap) install
// their own fake via __setPaperLoaderForTesting and should call
// __resetPaperLoaderForTesting (or re-install this one) in an afterEach/
// finally so they don't leak into later test files.
// LUMINANCE_ALPHA: 2 bytes/texel (R=height, A=precomputed graphite-catch —
// see paperNoise.ts's paperCatchValue).
__setPaperLoaderForTesting(async () => new Uint8Array(PAPER_BAKE_RESOLUTION * PAPER_BAKE_RESOLUTION * 2).fill(128))

interface FakeCanvas {
  width: number
  height: number
  clientWidth: number
  clientHeight: number
  style: Record<string, string>
  getContext: (type: string) => MockGL | null
  addEventListener: () => void
  removeEventListener: () => void
  getBoundingClientRect: () => { left: number; top: number; width: number; height: number }
  setPointerCapture: () => void
  toBlob: (cb: (b: Blob | null) => void) => void
}

/** A canvas-shaped object good enough for PencilEngine's constructor and
 *  PointerInput — real pointer events are never dispatched in these tests
 *  (structural/pixel ops are appended directly), so the handlers here just
 *  need to exist, not do anything. */
/** (#470) A `document` with just enough on it for the export path.
 *
 *  Export used to reach `document.createElement('canvas')` only for an
 *  infinite room, and no node test ever took that branch — a bounded room
 *  exported straight off its own (mock) canvas, because its canvas was the
 *  sheet at 1:1. Viewport rendering ends that: every room now composes the
 *  rect it is exporting offscreen and turns the pixels into a PNG through a
 *  2D canvas, so the harness needs one to exist.
 *
 *  Installed once, lazily, and only when the environment genuinely has no
 *  document — a jsdom-flavoured run, or a real browser, keeps its own. The
 *  stub's toBlob resolves null exactly like the mock canvas's does: these
 *  tests assert that export completes, never what the PNG contains, which is
 *  not something a mock GL context could answer anyway. */
function ensureExportDocument(): void {
  if (typeof globalThis.document !== 'undefined') return
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => ({
        width: 0, height: 0,
        getContext: () => ({ putImageData: () => {} }),
        toBlob: (cb: (blob: Blob | null) => void) => cb(null),
      }),
    },
  })
  if (typeof globalThis.ImageData === 'undefined') {
    // Only ever constructed, never read back, so the shape is all it needs.
    Object.defineProperty(globalThis, 'ImageData', {
      configurable: true,
      // Plain assignment rather than parameter properties: the project builds
      // with erasableSyntaxOnly, which forbids the shorthand.
      value: class {
        data: Uint8ClampedArray
        width: number
        height: number
        constructor(data: Uint8ClampedArray, width: number, height: number) {
          this.data = data
          this.width = width
          this.height = height
        }
      },
    })
  }
}

function createMockCanvas(width: number, height: number): FakeCanvas {
  ensureExportDocument()
  const gl = new MockGL()
  return {
    width, height, clientWidth: width, clientHeight: height,
    style: {},
    getContext: () => gl,
    addEventListener: () => {},
    removeEventListener: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height }),
    setPointerCapture: () => {},
    toBlob: cb => cb(null),
  }
}

export interface TestEngine {
  engine: PencilEngine
  canvas: FakeCanvas
}

export function createTestEngine(
  options: PencilEngineOptions = {},
  size: { width?: number; height?: number } = {},
): TestEngine {
  const { width = 8, height = 8 } = size
  const canvas = createMockCanvas(width, height)
  const engine = new PencilEngine(canvas as unknown as HTMLCanvasElement, options)
  // (#536, §17.72) Drawing spread over frames stops at a slice's time budget,
  // which a slow CI runner reaches where a laptop does not - and a test then
  // reads a stroke that is half drawn. Without a budget every slice runs to
  // the drawing's end; a test of the spreading sets its own.
  ;(engine as unknown as { _sliceLimits: { budgetMs: number } })._sliceLimits.budgetMs = Infinity
  return { engine, canvas }
}

// ─── White-box access ──────────────────────────────────────────────────────
//
// PencilEngineAPI intentionally exposes no buffer/checkpoint read access —
// there is no product reason a caller would need it. These tests are
// specifically about the private replay/checkpoint machinery (#101), so they
// reach past the public API on purpose. One centralized, documented cast
// beats scattering `as any` through every test.

interface EngineInternals {
  _layers: Map<string, ILayerBuffer>
  _checkpoints: CheckpointStore
  _onStart: (e: PointerData) => void
  _onMove: (e: PointerData) => void
  _onEnd: (e: PointerData) => void
  _onPredict: (samples: PointerData[]) => void
  _compositeFBO: AccumulationBuffer
  // #301 white-box access — see readCompositePixels below.
  _composeToFBO: (needCompositeFBO?: boolean) => void
  // #145 white-box access — see buildExportComposite below. (#494) Lives on
  // Exporter (src/export/Exporter.ts) now.
  _exporter: {
    buildContentComposite: (rect?: { x: number; y: number; width: number; height: number } | null) => { bounds: { x: number; y: number; width: number; height: number }; buffer: AccumulationBuffer } | null
  }
  // #134-follow-up / #301 white-box access — see assemblyPad/compositeCenterFor/
  // screenToWorldFor/rotateMatrixInvFor below. (#494) The camera lives on
  // Camera (src/raster/Camera.ts) now.
  _camera: {
    assemblyPad: () => { padX: number; padY: number }
    liveFrame: () => { centerX: number; centerY: number; scale: number }
    screenToWorldMatrix: () => Matrix3
    rotateMatrixInv: () => Matrix3
  }
  // Live gizmo-drag preview (#120/#139) — see LayerPreviews and its
  // PreviewTile (src/raster/layerPreviews.ts). Structurally identical,
  // redeclared here rather than imported from the engine's internals since
  // there's no product reason a real caller would ever need this shape —
  // same reasoning as the rest of this file's white-box access.
  _previews: { tiles: Map<string, Array<{ originX: number; originY: number; buffer: AccumulationBuffer }>> }
  // #141 white-box access — see paperTextureSize/paperTextureWrap/
  // lastPaperDabUniform below.
  gl: MockGL
  // (#494) The paper lives on PaperState (src/paper/PaperState.ts). ready()
  // resolves once its async load has swapped the placeholder for the real
  // baked texture — see that class's own field comments.
  _paper: { readonly texture: object; ready(): Promise<void> }
  // (#494) The instanced stamp program's uniforms live on StampPainter now.
  _stamps: { instUni: Record<string, MockLocation | null>; uniforms: Record<string, MockLocation | null> }
  _handleContextRestored: () => void
  // #245 white-box access — see inProgressStrokeDabs below.
  _strokeDabs: Dab[]
  // Marker chunk stitching white-box access — see markerReplayChunk below.
  _replayRibbonChunks: Map<string, { strokeId: string; scratch: object; lastDab: Dab }>
  // (#479) white-box access — see takeCheckpointNow below.
  _takeCheckpoint: (layerId: string) => void
}

function internals(engine: PencilEngine): EngineInternals {
  return engine as unknown as EngineInternals
}

export function hasLayerBuffer(engine: PencilEngine, layerId: string): boolean {
  return internals(engine)._layers.has(layerId)
}

/** Bounded-mode-only helper (see index.tiledStroke.test.ts /
 *  index.tiledTransform.test.ts for the tile-aware equivalent,
 *  readTilePixels/allResident, that infinite-canvas tests use instead).
 *  Reads specifically the tile at world origin (0,0) — a bounded room's
 *  own visible page (see _makeLayerBuffer: its tile size is its own canvas
 *  size, rooted at world origin) — rather than "whatever allResident()
 *  happens to return first": #142 means a layer_transform can leave a
 *  bounded layer with more than one resident tile (content dragged past
 *  the visible page's edge lands in an *adjacent* tile instead of being
 *  destroyed), and allResident()'s Map iteration order doesn't guarantee
 *  the origin tile comes first. A never-painted layer has *zero* resident
 *  tiles (#142: every layer, bounded or infinite, now lazily creates its
 *  TiledLayerBuffer tile(s) on first paint, unlike the old always-eager
 *  BoundedLayerBuffer) — synthesized as an all-transparent buffer the same
 *  size as _compositeFBO (always exactly canvas.width x canvas.height,
 *  regardless of mode) so callers asserting "a fresh layer reads as all
 *  zero" don't need their own special case for it. */
export function readLayerPixels(engine: PencilEngine, layerId: string): Uint8Array | null {
  const buf = internals(engine)._layers.get(layerId)
  if (!buf) return null
  const resident = buf.allResident().find(t => t.originX === 0 && t.originY === 0)
  if (resident) return resident.buffer.readPixels()
  const { width, height } = internals(engine)._compositeFBO
  return new Uint8Array(width * height * 4)
}

// ─── Infinite-canvas (tiled) white-box access (#133 Phase 1) ───────────────

/** Resident tile count for any layer, bounded or infinite (#142: every
 *  layer is a TiledLayerBuffer now) — 0 if it doesn't exist or nothing has
 *  painted into it yet. A bounded layer's canvas fitting within a single
 *  TILE_SIZE tile in both dimensions (true of any preset up to 1024x1024)
 *  still shows 1 once painted, same as it always effectively was — larger
 *  presets (e.g. A4 at 1240x1754) legitimately span more than one. */
export function residentTileCount(engine: PencilEngine, layerId: string): number {
  const buf = internals(engine)._layers.get(layerId)
  return buf instanceof TiledLayerBuffer ? buf.tileCount : 0
}

/** (#144) Evicted-but-recoverable tile count for any layer — 0 if it
 *  doesn't exist, isn't tiled, or (the common case) has never evicted
 *  anything. Distinguishes "eviction actually happened" from
 *  residentTileCount merely staying at or under some cap, which alone can't
 *  tell "evicted something" apart from "never touched enough tiles to need
 *  to." */
export function evictedTileCount(engine: PencilEngine, layerId: string): number {
  const buf = internals(engine)._layers.get(layerId)
  return buf instanceof TiledLayerBuffer ? buf.evictedTileCount : 0
}

/** Reads back one specific tile's pixels by tile coordinate (see
 *  engine/src/buffers/tileMath.ts) — null if that tile isn't resident (or the layer
 *  doesn't exist / isn't tiled). Used to assert content landed on (or
 *  didn't land on) a specific tile after a tile-straddling stroke or a
 *  transform bake that moves content across a tile boundary. `tileW/tileH`
 *  default to TILE_SIZE (infinite rooms' own tile size, and every existing
 *  caller's expectation) — a bounded-room test wanting its *own* (canvas-
 *  sized) second/third/etc. tile must pass its actual tile size explicitly
 *  (see _makeLayerBuffer's docstring in engine/index.ts for why that
 *  differs from TILE_SIZE for bounded rooms). */
export function readTilePixels(
  engine: PencilEngine, layerId: string, tileX: number, tileY: number, tileW = TILE_SIZE, tileH = TILE_SIZE,
): Uint8Array | null {
  const buf = internals(engine)._layers.get(layerId)
  if (!buf) return null
  const rect = tileWorldRect(tileX, tileY, tileW, tileH)
  const target = buf.allResident().find(t => t.originX === rect.minX && t.originY === rect.minY)
  return target ? target.buffer.readPixels() : null
}

/** (#365) Every resident tile texture of a layer — the handles a test needs
 *  to ask MockGL what mip state the composite left them in (see
 *  MockGL.getMipmapGenerations/getMinFilter). Empty if the layer doesn't
 *  exist. */
export function layerTileTextures(engine: PencilEngine, layerId: string): WebGLTexture[] {
  const buf = internals(engine)._layers.get(layerId)
  return buf ? buf.allResident().map(t => t.buffer.texture) : []
}

/** Reads back the final on-screen composite (#122) — every visible layer/
 *  folder-child blended together, *before* the paper-color display pass
 *  (which MockGL never rasterizes — see its module docstring). Used by
 *  index.recompositeCache.test.ts to check the below/above split-cache
 *  optimization never diverges from a guaranteed-fresh full recompute of
 *  the same layer state.
 *
 *  (#301) Recomposes on demand rather than reading whatever _display() left
 *  behind: an infinite room's on-screen path doesn't populate _compositeFBO
 *  at all any more (it composes _assemblyFBO straight to the screen — see
 *  _composeToFBO's own comment), so this asks for the canvas-sized rotated
 *  copy the same way the export/transparent paths do. Composing is
 *  idempotent for a given layer state, so this stays a pure read as far as
 *  every caller is concerned. */
export function readCompositePixels(engine: PencilEngine): Uint8Array {
  const eng = internals(engine)
  eng._composeToFBO(true)
  return eng._compositeFBO.readPixels()
}

// ─── exportPNG infinite-room composite (#145) ──────────────────────────────

export interface ExportComposite {
  x: number
  y: number
  width: number
  height: number
  // RGBA8, GL-row-order (bottom-up) — same convention readCompositePixels/
  // AccumulationBuffer.readPixels already give; see
  // Exporter.buildContentComposite's own doc comment.
  pixels: Uint8Array
}

/** White-box hook into exportPNG's infinite-room composite-building step
 *  (#145) — Exporter.buildContentComposite() itself. Returns the union content-
 *  bounds rect plus that rect's raw (unblended, premultiplied-color/
 *  coverage-alpha) pixels, or null if every layer is empty.
 *
 *  This is the layer these tests can actually assert on: exportPNG's own
 *  final output isn't mockable end-to-end — MockGL deliberately never
 *  rasterizes the paper-blend/display-transparent passes (see mockGL.ts's
 *  module docstring), and the engine's PNG encoding step reaches for
 *  `document.createElement('canvas')`, which doesn't exist in vitest's
 *  'node' environment (see the root vitest.config.ts) — so a test exercising
 *  the full exportPNG() call with real content on an infinite-room engine
 *  would throw, not just fail an assertion. buildContentComposite is the
 *  exact boundary where "pixels MockGL can rasterize" ends and "the DOM-only
 *  PNG encoding step" begins, so that's what this reaches past — same
 *  documented, centralized reach-past-private-fields pattern as every other
 *  helper in this file. */
export function buildExportComposite(engine: PencilEngine): ExportComposite | null {
  const result = internals(engine)._exporter.buildContentComposite()
  if (!result) return null
  const pixels = result.buffer.readPixels()
  result.buffer.destroy()
  return { ...result.bounds, pixels }
}

// ─── Live gizmo-drag preview (#120/#139) white-box access ──────────────────

export interface PreviewTileSnapshot {
  originX: number
  originY: number
  pixels: Uint8Array
}

/** Snapshots every scratch tile previewLayerTransform currently has staged
 *  for `layerId` — [] if that layer has no live preview at all (never
 *  called previewLayerTransform, or its preview was cleared/collapsed to
 *  nothing). Reads each tile's own AccumulationBuffer directly rather than
 *  going through the full display/composite pipeline, so a test can check
 *  the preview's own staged content (position + pixels) in isolation from
 *  whether the camera/viewport happens to have it on screen. */
export function readTransformPreviewTiles(engine: PencilEngine, layerId: string): PreviewTileSnapshot[] {
  const tiles = internals(engine)._previews.tiles.get(layerId)
  if (!tiles) return []
  return tiles.map(({ originX, originY, buffer }) => ({ originX, originY, pixels: buffer.readPixels() }))
}

/** Identity (WebGLTexture handle), not content, per currently-staged preview
 *  tile — a perf regression test's tool, not a correctness one: proves
 *  whether previewLayerTransform is reusing an existing scratch
 *  AccumulationBuffer across frames or destroying/recreating it every call
 *  (the latter was a real GPU alloc/dealloc-churn bug found testing on an
 *  underpowered device — every pointermove during a drag recreated a full
 *  page-sized texture+framebuffer). Keyed by world origin so a test can
 *  compare identity for "the same tile" across two previewLayerTransform
 *  calls. */
export function readTransformPreviewTextureIds(engine: PencilEngine, layerId: string): Map<string, unknown> {
  const tiles = internals(engine)._previews.tiles.get(layerId) ?? []
  return new Map(tiles.map(t => [`${t.originX},${t.originY}`, t.buffer.texture]))
}

export function checkpointCountFor(engine: PencilEngine, layerId: string): number {
  return internals(engine)._checkpoints.all().filter(cp => cp.layerId === layerId).length
}

/** (#467) How many bytes this engine's checkpoints actually hold. The pinned
 *  ones are exempt from the byte budget and are held for the life of the room,
 *  so "how big is this" is the whole question that file answers. */
export function checkpointBytes(engine: PencilEngine): number {
  return internals(engine)._checkpoints.totalBytes()
}

/** #134-follow-up white-box access: how much bigger the assembly buffer is
 *  than the real canvas, per axis, *rounded to the nearest whole pixel* —
 *  see Camera.assemblyPad's own doc comment (src/raster/Camera.ts). Both components
 *  are integers by construction (Math.round always returns one); what a
 *  test actually wants to check is that the engine *uses* this padding
 *  (rather than the assembly buffer's raw half-size) when placing content
 *  and rotating it back — see index.tiledDisplay.test.ts's blur-regression
 *  test for that end-to-end check. */
export function assemblyPad(engine: PencilEngine): { padX: number; padY: number } {
  return internals(engine)._camera.assemblyPad()
}

/** #134-follow-up white-box access: the pixel position within the on-screen
 *  composite target that the camera's own world point (wx, wy) maps to — the
 *  live CameraFrame's centre, which every _composeToFBO derives fresh from the
 *  current camera and canvas (#494). See CameraFrame.centerX in
 *  src/raster/cameraFrame.ts for why, for an infinite room, this must differ from
 *  canvas.width/2 by an exact integer (not any fractional amount) to avoid
 *  a permanent, uniform bilinear-resample blur on every frame. */
export function compositeCenterFor(engine: PencilEngine): { x: number; y: number } {
  const frame = internals(engine)._camera.liveFrame()
  return { x: frame.centerX, y: frame.centerY }
}

/** #301 white-box access: the two destination-driven inverse mappings
 *  PAPER_COMPOSE_FRAG runs on every screen pixel — screen px -> world (what
 *  the paper grain is sampled through) and screen px -> assembly px (what
 *  the strokes are sampled through). MockGL never rasterizes that shader
 *  (see its module docstring), so the only way to check the two agree — and
 *  therefore that grain and strokes land on the same world position — is to
 *  compare the matrices themselves against where the composite actually put
 *  content. See index.tiledDisplay.test.ts's paper-alignment test. */
export function screenToWorldFor(engine: PencilEngine): Matrix3 {
  return internals(engine)._camera.screenToWorldMatrix()
}

/** #301 white-box access: composite-target pixels per world unit — min(1,
 *  zoom) for an infinite room, i.e. NOT the camera's zoom above 1. See
 *  CameraFrame.scale in src/raster/cameraFrame.ts. */
export function compositeScaleFor(engine: PencilEngine): number {
  return internals(engine)._camera.liveFrame().scale
}

export function rotateMatrixInvFor(engine: PencilEngine): Matrix3 {
  return internals(engine)._camera.rotateMatrixInv()
}

// ─── Paper-texture white-box access (#141) ─────────────────────────────────
//
// MockGL deliberately doesn't rasterize DAB_FRAG's/PAPER_BLEND_FRAG's paper-
// height sampling or PAPER_GEN_FRAG's noise generation (see mockGL.ts's
// module docstring), so a pixel readback can't observe whether a dab's
// paper-UV uniforms came out world-position-correct, or whether the paper
// texture itself was created at the right size/wrap mode. These reach past
// MockGL's own introspection getters (readUniform/getTextureSize/
// getTextureWrap — all read-only, never influencing any rasterization
// behavior) the same documented way the rest of this file reaches past
// PencilEngine's private fields.

/** The paper texture's own GL pixel dimensions — the same fixed, offline-
 *  baked resolution for both bounded and infinite rooms (see PaperState.load);
 *  a 1x1 placeholder until `await paperReady(engine)` resolves. */
export function paperTextureSize(engine: PencilEngine): { width: number; height: number } | null {
  const eng = internals(engine)
  return eng.gl.getTextureSize(eng._paper.texture)
}

/** (#365) The paper texture's mip state: how many chains have been built for
 *  it, and whether it is currently asking to sample from one. The second is
 *  the determinism guard — outside a PAPER_COMPOSE_FRAG draw it must always
 *  be false, since the paint path shares this texture and graphite deposit
 *  must not depend on implementation-defined mip selection. */
export function paperMipState(engine: PencilEngine): { generations: number; askingForMips: boolean } {
  const eng = internals(engine)
  return {
    generations: eng.gl.getMipmapGenerations(eng._paper.texture),
    askingForMips: eng.gl.getMinFilter(eng._paper.texture) === eng.gl.LINEAR_MIPMAP_LINEAR,
  }
}

/** The paper texture's wrap mode — REPEAT for both bounded and infinite
 *  rooms (see PaperState.load/paperLoader.ts). */
export function paperTextureWrap(engine: PencilEngine): { wrapS: number; wrapT: number } | null {
  const eng = internals(engine)
  return eng.gl.getTextureWrap(eng._paper.texture)
}

/** Awaits PaperState's in-flight (or already-settled) load — see its own
 *  _ready field comment. Lets a test observe the
 *  post-load texture deterministically instead of guessing tick counts. */
export function paperReady(engine: PencilEngine): Promise<void> {
  return internals(engine)._paper.ready()
}

/** Simulates a WebGL context-restore (webglcontextrestored) without needing
 *  a real event to fire through the mock canvas's no-op addEventListener —
 *  drives PencilEngine's own private handler directly, same reach-past-
 *  private-fields pattern as simulateStroke below reaches past _onStart/
 *  _onMove/_onEnd. */
export function triggerContextRestore(engine: PencilEngine): void {
  internals(engine)._handleContextRestored()
}

/** The last value a named dab-shader uniform (e.g. 'u_paperOrigin',
 *  'u_paperTexSize') was set to for the most recently painted dab —
 *  whichever of the batched (StampPainter's instUni) or per-dab-uniform (StampPainter.uniforms) path
 *  actually ran last (MockGL always provides the ANGLE_instanced_arrays
 *  shim, so in practice this is always the batched path — see
 *  StampPainter.paintInstanced). Reads through the *instanced* program first since
 *  that's the one every real dab paint in these tests actually uses. */
export function lastPaperDabUniform(engine: PencilEngine, name: string): UniformValue | undefined {
  const eng = internals(engine)
  const loc = eng._stamps.instUni[name] ?? eng._stamps.uniforms[name]
  return loc ? eng.gl.readUniform(loc) : undefined
}

/** Like lastPaperDabUniform, but reads only the non-batched per-dab program
 *  (StampPainter.uniforms) — needed for marker (#250), whose own paint path
 *  (RibbonStrokePainter.paint) always draws through StampPainter.program
 *  directly and never StampPainter's paintInstanced/instProg (see
 *  _paintRibbonDabs' own doc comment on why marker dabs can't batch).
 *  lastPaperDabUniform's own "prefer the instanced location" order would
 *  silently read whatever some *other*, unrelated tool's instanced draw
 *  last left in that uniform (both programs compile the same shared
 *  DAB_FRAG source, so the location always resolves to something, just not
 *  to a value marker's own draw call ever touched). */
export function lastMarkerDabUniform(engine: PencilEngine, name: string): UniformValue | undefined {
  const eng = internals(engine)
  const loc = eng._stamps.uniforms[name]
  return loc ? eng.gl.readUniform(loc) : undefined
}

/** How the most recent dab draw with this u_inkMode was issued — its blend
 *  state and its u_opacity, captured at draw time (#330). Needed because the
 *  marker fires several draws per batch (nib coverage=6, nib ink=7,
 *  composite=2), and lastMarkerDabUniform can only ever see whichever ran
 *  last. See MockGL's own lastDabDraw. */
/** The gesture the replay path is currently stitching marker chunks for, if
 *  any (engine's _replayRibbonChunk). Exposed because the thing worth pinning
 *  is identity — that two operations of one gesture share a single scratch, so
 *  the second doesn't multiply over the first one's output — and identity is
 *  precisely what a pixel assertion can't see through MockGL. */
/** The most recently used replay chunk — which for every test written before
 *  #468 is simply "the one", because until washes arrived the engine kept a
 *  single slot. It keeps several now (a wash spans strokes, and other people's
 *  strokes land between them), so "the current one" means the last one touched. */
export function markerReplayChunk(engine: PencilEngine): { strokeId: string; scratch: object; lastDab: Dab } | null {
  let last: { strokeId: string; scratch: object; lastDab: Dab } | null = null
  for (const entry of internals(engine)._replayRibbonChunks.values()) last = entry
  return last
}

/** How many gestures/washes the replay side is holding open. */
export function markerReplayChunkCount(engine: PencilEngine): number {
  return internals(engine)._replayRibbonChunks.size
}

/** The chunk held for one grouping key — a wash id, or a gesture id for a
 *  stroke with no wash. Null when that key has been evicted or never existed. */
export function markerReplayChunkFor(
  engine: PencilEngine, key: string,
): { strokeId: string; scratch: object; lastDab: Dab } | null {
  return internals(engine)._replayRibbonChunks.get(key) ?? null
}

/** (#468) Widened past the marker's own three modes to cover every ribbon
 *  composite: 8 is the brush pen's, 9 is watercolor's. The helper keeps its
 *  original name because what it does is unchanged and every marker test
 *  already calls it by that name. */
/** (#573) Every digital-brush stamp/composite draw so far, in order. */
export function brushDraws(engine: PencilEngine): { kind: 'stamp' | 'composite'; uniforms: Map<string, unknown> }[] {
  return internals(engine).gl.brushDraws
}

export function markerPassDraw(engine: PencilEngine, inkMode: 2 | 6 | 7 | 8 | 9 | 10): { blendEnabled: boolean; opacity: number; count: number } | undefined {
  return internals(engine).gl.lastDabDraw(inkMode)
}

/** Simulates checkpoint eviction (in production this happens under
 *  CHECKPOINT_BUDGET_BYTES pressure — impractical to reach honestly in a
 *  small-canvas unit test) so a rebuild is forced to fall back to full
 *  from-scratch replay instead of the checkpoint fast path. Used to exercise
 *  the recursive `StructuralOps.replayMergeInto` path for a merge-of-a-merge, which a live
 *  merge's own immediate checkpoint would otherwise always short-circuit. */
/** (#429) The live-stroke bookkeeping, one entry per in-flight gesture. White-box
 *  for the same reason the rest of this file is: the invariant that matters —
 *  a finished gesture's entry survives until its operations have claimed it,
 *  even after the *next* gesture has started streaming — is not observable
 *  from painted pixels, because repainting an already-saturated stroke can
 *  look identical while being wrong. */
export function peerLiveGestures(engine: PencilEngine): Array<{
  peerId: string; strokeId: string; paintedTotal: number; committedOffset: number; ended: boolean
}> {
  const map = (engine as unknown as { _peerLiveStrokes: Map<string, {
    peerId: string; strokeId: string; paintedTotal: number; committedOffset: number; ended: boolean
  }> })._peerLiveStrokes
  return [...map.values()].map(v => ({
    peerId: v.peerId, strokeId: v.strokeId, paintedTotal: v.paintedTotal,
    committedOffset: v.committedOffset, ended: v.ended,
  }))
}

export function clearCheckpoints(engine: PencilEngine): void {
  internals(engine)._checkpoints.clear()
}

/** (#479) Fires the checkpoint bake *now*, standing in for the idle callback
 *  `_maybeCheckpoint` schedules (#121). White-box on purpose: the bug this
 *  exists for is entirely about *when* that callback lands relative to ink
 *  that no operation describes yet, and a test that could only wait for real
 *  idle time could never place it there deliberately. */
export function takeCheckpointNow(engine: PencilEngine, layerId: string): void {
  internals(engine)._takeCheckpoint(layerId)
}

/** Element-wise comparison for the Uint8Array readPixels() returns —
 *  vitest's toEqual on typed arrays is fine too, but Array.from gives a
 *  clearer diff on failure. */
export function expectPixelsEqual(a: Uint8Array | null, b: Uint8Array | null): void {
  if (a === null || b === null) throw new Error('expectPixelsEqual: one side is null (buffer missing)')
  if (a.length !== b.length) throw new Error(`pixel buffer length mismatch: ${a.length} vs ${b.length}`)
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) throw new Error(`pixel mismatch at byte ${i}: ${a[i]} !== ${b[i]}`)
  }
}

/** Like expectPixelsEqual, but tolerant of small per-byte drift. Only use
 *  this for a comparison that legitimately crosses a checkpoint
 *  restore-then-replay-a-tail boundary: restorePixels() dequantizes an
 *  8-bit snapshot back to float, so painting further dabs on top starts
 *  from a value that can be off by up to 1/255 from the equivalent
 *  never-restored float32 accumulation — an inherent property of any
 *  8-bit-texture-backed checkpoint, not a correctness bug. A real
 *  checkpoint-selection bug (wrong layer, wrong prefix, stale snapshot)
 *  produces gross differences, far outside this tolerance. */
export function expectPixelsClose(a: Uint8Array | null, b: Uint8Array | null, maxDiff = 2): void {
  if (a === null || b === null) throw new Error('expectPixelsClose: one side is null (buffer missing)')
  if (a.length !== b.length) throw new Error(`pixel buffer length mismatch: ${a.length} vs ${b.length}`)
  for (let i = 0; i < a.length; i++) {
    const diff = Math.abs(a[i] - b[i])
    if (diff > maxDiff) throw new Error(`pixel mismatch at byte ${i}: ${a[i]} vs ${b[i]} (diff ${diff} > ${maxDiff})`)
  }
}

// ─── Live pointer-pipeline simulation (ruler tool, #89) ─────────────────────
//
// Every other integration test in this file drives the engine by appending
// pre-built Operations directly (appendOperation is deliberately
// origin-agnostic — see its docstring in index.ts), never through real
// pointer events (the mock canvas's addEventListener above is a no-op).
// That's not an option for the ruler tool: its snapping happens *inside*
// the private pointer pipeline itself (PencilEngine._onStart/_onMove via
// _snapPoint — see index.ts), not as a post-hoc transform on an already-
// built Operation. A test that wants to confirm a *recorded* stroke's dabs
// actually landed on the snapped line (not just that the pure
// snapToRuler() function is correct in isolation — see rulerSnap.test.ts)
// has to drive that exact pipeline, so this reaches past the private
// _onStart/_onMove/_onEnd the same documented, centralized way
// hasLayerBuffer/readLayerPixels above reach past _layers/_checkpoints.

/** Minimal PointerData sample — defaults are inert for the
 *  pressure/tilt/speed math (a light, straight, pen-like sample) so a
 *  caller only needs to specify what it actually cares about (position, or
 *  an explicit override). */
export function pointerSample(x: number, y: number, overrides: Partial<PointerData> = {}): PointerData {
  return { x, y, pressure: 1, tiltX: 0, tiltY: 0, speed: 0, pointerType: 'pen', timeStamp: 0, ...overrides }
}

/** Drives the engine's real (private) pointer pipeline for one whole
 *  stroke: _onStart with the first point, _onMove for every point after
 *  it (including the last — mirroring real usage, where pointerup often
 *  lands at the same spot as the preceding pointermove), then _onEnd to
 *  flush the final segment. Requires an active layer to already exist
 *  (setActiveLayer + a live buffer), same precondition real drawing has.
 *  `points.length` must be >= 2: DabSystem needs at least a start and one
 *  more sample to define any segment at all (see DabSystem's own n < 2/3
 *  guards). */
export function simulateStroke(
  engine: PencilEngine, points: Array<{ x: number; y: number }>, overrides: Partial<PointerData> = {},
): void {
  if (points.length < 2) throw new Error('simulateStroke: need at least 2 points (start + at least one more)')
  const eng = engine as unknown as EngineInternals
  const [first, ...rest] = points
  eng._onStart(pointerSample(first.x, first.y, overrides))
  for (const p of rest) eng._onMove(pointerSample(p.x, p.y, overrides))
  const last = points[points.length - 1]
  eng._onEnd(pointerSample(last.x, last.y, overrides))
}

// #138: companions to simulateStroke that drive one pipeline step at a time
// and never call _onEnd — needed for tests that inspect the live-tip (#104)
// / speculative-prediction (#92) preview buffers, both of which are
// stroke-scoped and torn down the moment _onEnd runs (see PencilEngine's
// _tipBuf/_previewBuf field comments), so a test proving anything about
// their content has to stop short of ending the stroke.

/** Drives only PencilEngine._onStart — the stroke stays open afterward
 *  (unlike simulateStroke, which always finishes with _onEnd). */
export function simulateStrokeStart(
  engine: PencilEngine, x: number, y: number, overrides: Partial<PointerData> = {},
): void {
  (engine as unknown as EngineInternals)._onStart(pointerSample(x, y, overrides))
}

/** Drives one PencilEngine._onMove call — see simulateStrokeStart. */
export function simulateStrokeMove(
  engine: PencilEngine, x: number, y: number, overrides: Partial<PointerData> = {},
): void {
  (engine as unknown as EngineInternals)._onMove(pointerSample(x, y, overrides))
}

/** Drives PencilEngine._onEnd directly, for a test that opened a stroke via
 *  simulateStrokeStart/simulateStrokeMove (rather than the all-in-one
 *  simulateStroke) and needs to control exactly when it finishes — e.g. a
 *  dwell (#245) test that advances fake timers between start and end
 *  without ever calling _onMove. */
export function simulateStrokeEnd(
  engine: PencilEngine, x: number, y: number, overrides: Partial<PointerData> = {},
): void {
  (engine as unknown as EngineInternals)._onEnd(pointerSample(x, y, overrides))
}

/** Reads the in-progress stroke's accumulated dabs before it's ended — once
 *  ended they're only visible via engine.getOperations(), but a dwell
 *  (#245) test may need to inspect state mid-stroke (e.g. right before a
 *  real-movement anchor reset). */
export function inProgressStrokeDabs(engine: PencilEngine): Dab[] {
  return internals(engine)._strokeDabs
}

/** Drives PencilEngine._onPredict (#92) with the given predicted samples —
 *  only paints anything into _previewBuf when called mid-stroke (after
 *  simulateStrokeStart/simulateStrokeMove) with `predictPointer: true` set
 *  on the engine. */
export function simulatePredictedSamples(
  engine: PencilEngine, samples: Array<{ x: number; y: number }>, overrides: Partial<PointerData> = {},
): void {
  (engine as unknown as EngineInternals)._onPredict(samples.map(s => pointerSample(s.x, s.y, overrides)))
}

// ─── Operation builders ─────────────────────────────────────────────────────

let seqCounter = 0
function nextTimestamp(): number { return ++seqCounter }

export function dab(x: number, y: number, overrides: Partial<Dab> = {}): Dab {
  return {
    x, y, pressure: 1, tiltX: 0, tiltY: 0, size: 4, aspectRatio: 1, angle: 0, opacity: 1, t: 0,
    ...overrides,
  }
}

export function makeStroke(
  userId: string, layerId: string, dabs: Dab[], overrides: Partial<StrokeOperation> = {},
): StrokeOperation {
  return {
    id: nanoid(10), type: 'stroke', userId, timestamp: nextTimestamp(),
    layerId, tool: 'pencil', preset: 'HB', color: [0.14, 0.14, 0.17], dabs,
    ...overrides,
  }
}

export function makeLayerAdd(userId: string, layerId: string, name = 'Layer', overrides: Partial<LayerAddOperation> = {}): LayerAddOperation {
  return { id: nanoid(10), type: 'layer_add', userId, timestamp: nextTimestamp(), layerId, name, ...overrides }
}

export function makeLayerDelete(userId: string, layerIds: string[], overrides: Partial<LayerDeleteOperation> = {}): LayerDeleteOperation {
  return { id: nanoid(10), type: 'layer_delete', userId, timestamp: nextTimestamp(), layerIds, ...overrides }
}

export function makeLayerMerge(
  userId: string, layerId: string, sources: Array<{ id: string; opacity: number }>,
  overrides: Partial<LayerMergeOperation> = {},
): LayerMergeOperation {
  return {
    id: nanoid(10), type: 'layer_merge', userId, timestamp: nextTimestamp(),
    layerId, name: 'Merged', sources, parentId: null, index: 0,
    ...overrides,
  }
}

export function makeLayerDuplicate(
  userId: string, layerId: string, sourceId: string,
  overrides: Partial<LayerDuplicateOperation> = {},
): LayerDuplicateOperation {
  return {
    id: nanoid(10), type: 'layer_duplicate', userId, timestamp: nextTimestamp(),
    layerId, sourceId, name: 'Copy', sourceOpacity: 1, sourceVisible: true,
    parentId: null, index: 0,
    ...overrides,
  }
}

/** A single dab, centered, that paints a fully-opaque disc covering the
 *  whole test canvas (given the small canvas sizes used in these tests). */
export function fillStroke(userId: string, layerId: string, cx: number, cy: number, radius: number): StrokeOperation {
  return makeStroke(userId, layerId, [dab(cx, cy, { size: radius * 2, pressure: 1, opacity: 1 })])
}

export function makeLayerTransform(
  userId: string,
  transforms: LayerTransformOperation['transforms'],
  overrides: Partial<LayerTransformOperation> = {},
): LayerTransformOperation {
  return { id: nanoid(10), type: 'layer_transform', userId, timestamp: nextTimestamp(), transforms, ...overrides }
}

// ─── Selection (#446) ──────────────────────────────────────────────────────

export function makeAreaTransform(
  userId: string, layerId: string, selection: SelectionShape,
  matrix: AreaTransformOperation['matrix'], overrides: Partial<AreaTransformOperation> = {},
): AreaTransformOperation {
  return {
    id: nanoid(10), type: 'area_transform', userId, timestamp: nextTimestamp(),
    layerId, selection, matrix, ...overrides,
  }
}

export function makeAreaClear(
  userId: string, layerId: string, selection: SelectionShape, overrides: Partial<AreaClearOperation> = {},
): AreaClearOperation {
  return {
    id: nanoid(10), type: 'area_clear', userId, timestamp: nextTimestamp(), layerId, selection, ...overrides,
  }
}

export function makeAreaPaste(
  userId: string, layerId: string, rect: { x: number; y: number; width: number; height: number },
  overrides: Partial<AreaPasteOperation> = {},
): AreaPasteOperation {
  return {
    id: nanoid(10), type: 'area_paste', userId, timestamp: nextTimestamp(),
    layerId, image: `test-image:${nanoid(6)}`, ...rect, ...overrides,
  }
}

// ─── Fill (#453) ───────────────────────────────────────────────────────────

export function makeAreaFill(
  userId: string, layerId: string, rect: { x: number; y: number; width: number; height: number },
  overrides: Partial<AreaFillOperation> = {},
): AreaFillOperation {
  return {
    id: nanoid(10), type: 'area_fill', userId, timestamp: nextTimestamp(),
    layerId, image: `test-image:${nanoid(6)}`, ...rect,
    // The recorded parameters, which replay never reads — present so a test
    // operation is a real one rather than a shape that only happens to work.
    seedX: rect.x + Math.floor(rect.width / 2), seedY: rect.y + Math.floor(rect.height / 2),
    color: [0.2, 0.4, 0.9], tolerance: 0.15, gapClose: 1, expand: 1, source: 'visible',
    ...overrides,
  }
}

// ─── Reference-image import (#88/#398) ─────────────────────────────────────

/** Default natural size for makeImageImport below — square, so a fixed-canvas
 *  room's fit-center placement covers a square test canvas exactly. */
const TEST_IMAGE_SIZE = 8

export function makeImageImport(
  userId: string, layerId: string, overrides: Partial<ImageImportOperation> = {},
): ImageImportOperation {
  return {
    id: nanoid(10), type: 'image_import', userId, timestamp: nextTimestamp(),
    layerId, image: `test-image:${nanoid(6)}`, width: TEST_IMAGE_SIZE, height: TEST_IMAGE_SIZE,
    ...overrides,
  }
}

/** (#398) Stands in for the browser's `Image` in vitest's 'node' environment,
 *  which has none — the engine decodes an imported reference image through it
 *  (see the engine's _decodeImage), so without this the import path cannot run in a test at
 *  all. Deliberately per-test rather than process-wide like the rAF/paper
 *  stubs above: what a test of the *import* path usually needs to control is
 *  exactly this — whether a decode succeeds, and when.
 *
 *  Resolution is always asynchronous (a microtask), matching the real thing
 *  and, more to the point, matching what makes #398 possible: nothing an
 *  `image_import` needs can be ready within the synchronous span of the
 *  `appendOperation` that applies it, unless something decoded it earlier.
 *
 *  Returns the restore function; call it in a `finally`/`afterEach` so the
 *  stub doesn't leak into later files. */
export function installFakeImageDecoder(
  { fail = false, size = TEST_IMAGE_SIZE }: { fail?: boolean; size?: number } = {},
): () => void {
  const holder = globalThis as { Image?: unknown }
  const previous = holder.Image
  holder.Image = class FakeImage {
    width = size
    height = size
    naturalWidth = size
    naturalHeight = size
    onload: (() => void) | null = null
    onerror: (() => void) | null = null
    set src(_value: string) {
      queueMicrotask(() => { if (fail) this.onerror?.(); else this.onload?.() })
    }
  }
  return () => { holder.Image = previous }
}

/** Straight alpha of one pixel of a readLayerPixels/readTilePixels readback,
 *  by (x, y) within a `width`-wide buffer. */
export function alphaAt(pixels: Uint8Array, x: number, y: number, width: number): number {
  return pixels[(y * width + x) * 4 + 3]
}

export function hatchingFixture(): BrushDescriptor {
  const library = {
    schemaVersion: 1,
    assets: [],
    skipped: [],
    brushes: [{ descriptor: structuredClone(hatchingCandidate), name: 'Hatching', source: 'test', warnings: [] }],
  }
  if (!isBrushLibrary(library)) throw new Error('Invalid Hatching test fixture')
  return library.brushes[0].descriptor
}
