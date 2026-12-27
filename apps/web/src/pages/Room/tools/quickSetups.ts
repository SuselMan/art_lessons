import { linearScale } from '../../../lib/tools/sliderScale'
import { LINER_SIZE_LABELS, readToolValues, toolSettingDescriptor, type ToolSettingsValue } from '../../../lib/tools/toolSchemas'
import { DRAWING_TOOLS, NON_DRAWING_TOOLS, type EditorTool } from '../../../stores/slices/toolSlice'

export const SETUP_KEY = 'al_quick_setups_v1'
export const SETUP_COUNT = 5
export interface QuickSetup {
  tool: EditorTool
  slot: number
  values: ToolSettingsValue
}
// A saved setup is independent of the current tool and palette.
export function setupPreview({ tool, values }: QuickSetup) {
  const shape = tool === 'shape'
  const stroke = shape && values.strokeOn !== false && Array.isArray(values.strokeColor) ? values.strokeColor : null
  const color = shape ? (values.fillOn && values.kind !== 'line' ? values.fillColor : null) : values.color
  const fill = Array.isArray(color) ? color : null
  const width = shape ? (stroke ? values.strokeWidth : null) : values.size
  const size = typeof width === 'number' ? String(Number(width.toFixed(2)))
    : tool === 'liner' && typeof width === 'string' ? width : ''
  if (!size && !fill && !stroke) return null
  // Match the slider, including logarithmic sizes and brush-specific limits.
  let fraction = 1
  if (typeof width === 'number') {
    const range = toolSettingDescriptor(tool, shape ? 'strokeWidth' : 'size', values)?.valueType
    if (range?.kind === 'numberRange') {
      fraction = (range.scale ?? linearScale).toPosition(width, range.min, range.max)
    }
  } else if (tool === 'liner' && size) {
    fraction = LINER_SIZE_LABELS.indexOf(size) / (LINER_SIZE_LABELS.length - 1)
  }
  return { fill, stroke, size, fraction: Math.max(0, Math.min(1, fraction)), opacity: typeof values.opacity === 'number' ? values.opacity : 1 }
}

export function annotationSetup(tool: EditorTool) {
  return tool.startsWith('annotate')
}

export function parseSetups(raw: string | null): QuickSetup[] {
  const result: QuickSetup[] = []
  if (!raw) return result
  try {
    const items: unknown = JSON.parse(raw)
    if (!Array.isArray(items)) return result
    for (const item of items) {
      if (!item || ![...DRAWING_TOOLS, ...NON_DRAWING_TOOLS].includes(item.tool) || item.tool === 'grid' ||
          !Number.isInteger(item.slot) || item.slot < 0 || item.slot >= SETUP_COUNT ||
          !item.values || typeof item.values !== 'object' || Array.isArray(item.values) ||
          result.some(s => s.slot === item.slot && annotationSetup(s.tool) === annotationSetup(item.tool))) continue
      const values = readToolValues(item.tool, item.values, true)
      // MyPaint's range depends on the brush catalog, which can arrive after
      // local storage. Validate the precise diameter again at selection time.
      if (item.tool === 'digitalBrush' && String(values.brush).startsWith('imported-') &&
          Number.isFinite(item.values.size) && item.values.size > 0) values.size = item.values.size
      result.push({ tool: item.tool, slot: item.slot, values })
    }
  } catch { return [] }
  return result
}

// Fixed rays keep earlier shortcuts stationary as new ones arrive. At a corner
// tilt the entire arc away from the adjacent edge, leaving space for the badge.
export function setupOffset(slot: number, x: number, y: number, width: number, height: number) {
  const radius = 120
  const side = x > width / 2 ? -1 : 1
  const space = Math.min(y, height - y) - 26
  const tilt = Math.max(0, 0.86 - Math.asin(Math.min(1, Math.max(0, space / radius))))
  const angle = [0, -1, 1, -2, 2][slot] * 0.43 + (y < height / 2 ? tilt : -tilt)
  return { x: side * radius * Math.cos(angle), y: radius * Math.sin(angle) }
}
