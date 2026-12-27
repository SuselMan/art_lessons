import { readToolValues, type ToolSettingsValue } from '../../../lib/tools/toolSchemas'
import { DRAWING_TOOLS, NON_DRAWING_TOOLS, type EditorTool } from '../../../stores/slices/toolSlice'

export const SETUP_KEY = 'al_quick_setups_v1'
export const SETUP_COUNT = 5
export interface QuickSetup {
  tool: EditorTool
  slot: number
  values: ToolSettingsValue
  name: string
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
      result.push({ tool: item.tool, slot: item.slot, name: typeof item.name === 'string' ? item.name.slice(0, 40) : '',
        values })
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
