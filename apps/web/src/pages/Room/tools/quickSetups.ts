import { readToolValues, type ToolSettingsValue } from '../../../lib/tools/toolSchemas'
import { DRAWING_TOOLS, NON_DRAWING_TOOLS, type EditorTool } from '../../../stores/slices/toolSlice'

export const SETUP_KEY = 'al_quick_setups_v1'
export interface QuickSetup {
  tool: EditorTool
  slot: number
  values: ToolSettingsValue
}
export type QuickColor = {
  tool: 'color'
  annotations: boolean
  slot: number
  values: { color: [number, number, number] }
}
export type Shortcut = QuickSetup | QuickColor
export function isAnnotation(item: Shortcut) {
  return item.tool === 'color' ? item.annotations : annotationSetup(item.tool)
}

export function reorder(items: Shortcut[], from: number, to: number, slots: number[]) {
  const bySlot = new Map(items.map(item => [item.slot, item]))
  if (!bySlot.has(from) || !bySlot.has(to)) return items
  const ordered = slots.map(slot => bySlot.get(slot)!)
  const [moving] = ordered.splice(slots.indexOf(from), 1)
  ordered.splice(slots.indexOf(to), 0, moving)
  return ordered.map((item, index) => ({ ...item, slot: slots[index] }))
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
  return { fill, stroke, size, opacity: typeof values.opacity === 'number' ? values.opacity : 1 }
}

export function annotationSetup(tool: EditorTool) {
  return tool.startsWith('annotate')
}

export function parseSetups(raw: string | null): Shortcut[] {
  const result: Shortcut[] = []
  if (!raw) return result
  try {
    const items: unknown = JSON.parse(raw)
    if (!Array.isArray(items)) return result
    const used = [new Set<number>(), new Set<number>()]
    for (const item of items) {
      if (!item || !Number.isSafeInteger(item.slot) || item.slot < 0 ||
          !item.values || typeof item.values !== 'object' || Array.isArray(item.values)) continue
      if (item.tool === 'color') {
        const { color } = item.values
        if (typeof item.annotations === 'boolean' && Array.isArray(color) && color.length === 3 &&
            color.every(v => Number.isFinite(v) && v >= 0 && v <= 1) &&
            !used[+item.annotations].has(item.slot)) {
          used[+item.annotations].add(item.slot)
          result.push({ tool: 'color', slot: item.slot, annotations: item.annotations, values: { color: [color[0], color[1], color[2]] } })
        }
        continue
      }
      if (![...DRAWING_TOOLS, ...NON_DRAWING_TOOLS].includes(item.tool) || item.tool === 'grid' ||
          used[+annotationSetup(item.tool)].has(item.slot)) continue
      used[+annotationSetup(item.tool)].add(item.slot)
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

export interface SetupBounds { x: number; y: number; width: number; height: number }

// Fill each ring from its centre outwards. Constant arc length keeps the
// density of the original five buttons even as the angular step shrinks.
export function setupRings({ x, y, width, height }: SetupBounds, count: number) {
  const points: { x: number; y: number; ring: number; angle: number }[] = []
  const side = x > width / 2 ? -1 : 1
  const pitch = 120 * .47
  const limit = Math.hypot(Math.max(x, width - x), Math.max(y, height - y))
  for (let ring = 0; points.length < count; ring++) {
    const radius = 120 + ring * pitch
    if (radius > limit) break
    const step = pitch / radius
    const half = Math.floor(1.175 / step)
    const space = Math.max(0, Math.min(y, height - y) - 26)
    const tilt = Math.max(0, half * step - Math.asin(Math.min(1, space / radius)))
    for (let i = 0; i <= 2 * half; i++) {
      const ray = i % 2 ? -(i + 1) / 2 : i / 2
      const angle = ray * step + (y < height / 2 ? tilt : -tilt)
      if (Math.abs(angle) > Math.PI / 2) continue
      const dx = side * radius * Math.cos(angle), dy = radius * Math.sin(angle)
      if (x + dx < 25 || x + dx > width - 25 || y + dy < 25 || y + dy > height - 25) continue
      points.push({ x: dx, y: dy, ring, angle })
    }
  }
  return points
}
