import type { BrushBlendMode } from './brushBehavior.js'

/** (#613) A room's layer structure — rasters, folders, the order arrays —
 *  and the ids every room starts with. */

// Presentation order is independent of the brush shader ABI. Stroke coverage
// and dab-only alpha operations are deliberately excluded.
export const LAYER_BLEND_GROUPS = {
  standard: ['normal'],
  darken: ['darken', 'multiply', 'colorBurn', 'linearBurn', 'darkerColor', 'easyBurn', 'gammaDark', 'shadeIFS', 'fogDarkenIFS'],
  lighten: ['lighten', 'screen', 'colorDodge', 'add', 'lighterColor', 'easyDodge', 'gammaLight', 'gammaIllumination', 'luminositySAI', 'tintIFS', 'fogLightenIFS'],
  contrast: ['overlay', 'softLight', 'hardLight', 'vividLight', 'linearLight', 'pinLight', 'hardMix', 'hardOverlay', 'softLightPhotoshop', 'softLightIFS', 'softLightPegtop', 'hardMixPhotoshop', 'kritaHardMix', 'kritaHardMixSofter', 'flatLight', 'superLight'],
  inversion: ['difference', 'exclusion', 'subtract', 'divide', 'negation', 'grainExtract', 'grainMerge'],
  color: ['hue', 'saturation', 'color', 'luminosity'],
  lighting: ['glow', 'reflect', 'heat', 'freeze', 'glowHeat', 'heatGlow', 'reflectFreeze', 'freezeReflect', 'heatGlowFreezeReflectHybrid', 'lambertLighting', 'lambertLightingGamma22', 'penumbraA', 'penumbraB', 'penumbraC', 'penumbraD'],
  arithmetic: ['allanon', 'additiveSubtractive', 'arcTangent', 'geometricMean', 'parallel', 'interpolation', 'interpolation2x', 'pNormA', 'pNormB'],
  hsv: ['hsvColor', 'hsvHue', 'hsvSaturation', 'hsvIncreaseSaturation', 'hsvDecreaseSaturation', 'hsvValue', 'hsvIncreaseValue', 'hsvDecreaseValue'],
  hsi: ['hsiColor', 'hsiHue', 'hsiSaturation', 'hsiIncreaseSaturation', 'hsiDecreaseSaturation', 'hsiIntensity', 'hsiIncreaseIntensity', 'hsiDecreaseIntensity'],
  hsl: ['hslColor', 'hslHue', 'hslSaturation', 'hslIncreaseSaturation', 'hslDecreaseSaturation', 'hslLightness', 'hslIncreaseLightness', 'hslDecreaseLightness'],
  hsy: ['hsyTint', 'hsyLuminize', 'hsyIncreaseSaturation', 'hsyDecreaseSaturation', 'hsyIncreaseLuminosity', 'hsyDecreaseLuminosity'],
  binary: ['xor', 'or', 'and', 'nand', 'nor', 'xnor', 'implication', 'not_implication', 'converse', 'not_converse'],
  modulo: ['modulo', 'modulo_continuous', 'divisive_modulo', 'divisive_modulo_continuous', 'modulo_shift', 'modulo_shift_continuous'],
  normals: ['pixelCombineNormal', 'pixelTangentNormalMap'],
} as const satisfies Record<string, readonly BrushBlendMode[]>
export const LAYER_BLEND_MODES = Object.values(LAYER_BLEND_GROUPS).flat()
export type LayerBlendMode = typeof LAYER_BLEND_MODES[number]

export type TextStyle = {
  color: string
  size: number
  font?: string
  face?: string
  underline?: boolean
  strike?: boolean
}

// Runs cover the entire value in order. End offsets use DOM UTF-16 indices.
export type TextRun = TextStyle & { end: number }

export type LayerText = TextStyle & {
  runs?: TextRun[]
  matrix?: import('./layerOperations.js').HomographyMatrixTuple
  value: string
  x: number
  y: number
  width?: number
  align?: 'left' | 'center' | 'right'
  direction?: 'auto' | 'ltr' | 'rtl'
  kerning?: boolean
  lineHeight?: number // percent
  tracking?: number // px
}

export function validLayerText(text: LayerText): boolean {
  return !!text && typeof text.value === 'string' && text.value.length <= 2048 &&
    (text.width === undefined || (Number.isInteger(text.width) && text.width > 0 && text.width <= 8192)) &&
    (text.align === undefined || ['left', 'center', 'right'].includes(text.align)) &&
    (text.direction === undefined || ['auto', 'ltr', 'rtl'].includes(text.direction)) &&
    (text.kerning === undefined || typeof text.kerning === 'boolean') &&
    (text.lineHeight === undefined || (Number.isInteger(text.lineHeight) && text.lineHeight >= 50 && text.lineHeight <= 400)) &&
    (text.tracking === undefined || (Number.isFinite(text.tracking) && text.tracking >= -100 && text.tracking <= 500)) &&
    [text.x, text.y].every(n => Number.isInteger(n) && Math.abs(n) <= 8192) &&
    (text.matrix === undefined || (Array.isArray(text.matrix) && text.matrix.length === 9 &&
      text.matrix.every(n => Number.isFinite(n) && Math.abs(n) < 1e8))) &&
    validTextStyle(text) && validRuns(text)
}

function validTextStyle(text: TextStyle) {
  return [text.underline, text.strike].every(v => v === undefined || typeof v === 'boolean') &&
    (text.font === undefined || (typeof text.font === 'string' && text.font.length <= 256 && !/[\x00-\x1f]/.test(text.font))) &&
    (text.face === undefined || (typeof text.face === 'string' && /^(1|[1-9]00|1000)i?$/.test(text.face))) &&
    Number.isInteger(text.size) && text.size >= 6 && text.size <= 1024 &&
    typeof text.color === 'string' && /^#[0-9a-f]{6}$/i.test(text.color)
}

function validRuns({ runs, value }: LayerText) {
  if (runs === undefined) return true
  if (!Array.isArray(runs) || !runs.length || runs.length > value.length) return false
  let start = 0
  const fonts = new Set<string>()
  for (const run of runs) {
    if (!run || !Number.isInteger(run.end) || run.end <= start || run.end > value.length ||
      !validTextStyle(run) || /[\uD800-\uDBFF]/.test(value.charAt(run.end - 1))) return false
    fonts.add(JSON.stringify([run.font, run.face]))
    start = run.end
  }
  return start === value.length && fonts.size <= 32
}

export interface RasterLayer {
  placed?: import('./placedImage.js').PlacedImage
  textOnly?: boolean
  text?: LayerText
  blendMode?: LayerBlendMode
  maskFor?: string
  clipped?: boolean
  alphaLocked?: boolean
  kind: 'layer'
  id: string
  name: string
  opacity: number   // 0–1
  visible: boolean
  // (#488) Two locks, and the asymmetry between them is the point:
  //   `locked`      — a shared guard against anyone's hand, the owner's
  //                   included. Anyone may set it and anyone may take it off.
  //   `ownerLocked` — the room owner reserving a layer: it stops everyone
  //                   *but* the owner, and only the owner can release it.
  // Both travel in the log (`layer_lock` / `layer_owner_lock`). `locked` used
  // to be per-user view state that never became an operation, which made it
  // behave backwards — it did not survive its own author's reload, and it did
  // reach everyone else through the snapshot's layerState.
  locked?: boolean
  ownerLocked?: boolean
}

export interface LayerFolder {
  kind: 'folder'
  id: string
  name: string
  opacity: number
  visible: boolean
  collapsed: boolean
  locked?: boolean
  ownerLocked?: boolean
  children: string[]  // ordered ids, top→bottom
  /** A server-owned root for a personal assignment canvas. */
  assignmentFolder?: true
}

export type LayerItem = RasterLayer | LayerFolder

export interface LayerState {
  sheet?: { w: number; h: number }
  backgroundColor?: string
  items: Record<string, LayerItem>
  rootOrder: string[]    // top→bottom; index 0 = topmost layer
  activeId: string
  selectedIds: string[]
}

/** (#623) Whether stored JSON is shaped like a LayerState, at the top level.
 *  The snapshot index hands back what some client once uploaded, typed
 *  `unknown` on the wire (see SnapshotIndex); this is the check that turns it
 *  into a LayerState, instead of a cast that would let a malformed row through
 *  to the engine. It does not walk the items — a bad item is the restore's to
 *  survive, the same as it always was. */
export function isLayerStateShape(value: unknown): value is LayerState {
  if (typeof value !== 'object' || value === null) return false
  if (!('items' in value) || !('rootOrder' in value) || !('activeId' in value) || !('selectedIds' in value)) return false
  const { items, rootOrder, activeId, selectedIds } = value
  return typeof items === 'object' && items !== null && !Array.isArray(items)
    && Array.isArray(rootOrder) && rootOrder.every(id => typeof id === 'string')
    && typeof activeId === 'string'
    && Array.isArray(selectedIds)
}

export const BACKGROUND_LAYER_ID = 'background'

/**
 * The layers an operation applies to, in one shape whichever form it was
 * recorded in (#412).
 *
 * `layer_opacity` and `layer_visibility` used to name a single `layerId` and
 * now carry a `layerIds` list. Both forms are permanently valid to *read*:
 * the singular one is written into the operation logs of every room created
 * before #412, and those logs are replayed verbatim on every join. Only the
 * plural form is ever written from here on.
 *
 * Every reader goes through this. A `op.layerId` left somewhere would work
 * perfectly against old rooms and silently ignore every mass change made in
 * new ones — the kind of failure that shows up as "sometimes it doesn't
 * apply" months later.
 */
export function operationLayerIds(op: { layerId?: string; layerIds?: string[] }): string[] {
  if (op.layerIds) return op.layerIds
  return op.layerId === undefined ? [] : [op.layerId]
}

// The two layers every room starts with. Neither is ever produced by a
// `layer_add` operation — they are baked into the client's initial
// LayerState (see makeInitialLayerState) and therefore exist from seq 0 with
// nothing in the operation log to prove it. Anything that reconstructs "which
// layers exist" by folding over the log alone (the server's `aliveIds`
// mirror, #289) MUST seed itself from this list, or it will treat the initial
// layer as never-created and reject every delete/merge/transform touching it.
export const INITIAL_LAYER_ID = 'layer-1'
export const IMPLICIT_LAYER_IDS: readonly string[] = [BACKGROUND_LAYER_ID, INITIAL_LAYER_ID]

/** Identifies the same layer in the lesson's tree and any snapshot of its
 * assignment folder. Existing canvases can contain identical local IDs. */
export function assignmentLayerId(folderId: string, layerId: string): string {
  return `assignment:${folderId.length}:${folderId}:${layerId}`
}
