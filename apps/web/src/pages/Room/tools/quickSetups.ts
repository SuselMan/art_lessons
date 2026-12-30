import { linearScale } from '../../../lib/tools/sliderScale'
import { TOOL_SCHEMAS, toolSettingDescriptor, readToolValues, type ToolSettingsValue } from '../../../lib/tools/toolSchemas'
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
export type QuickSlider = {
  tool: 'slider'
  source: EditorTool
  key: string
  slot: number
  values: { value: number | string; position: number; text: string }
}
export type Shortcut = QuickSetup | QuickColor | QuickSlider

function sliderField(tool: EditorTool, key: string) {
  const descriptor = TOOL_SCHEMAS[tool]?.[key]
  if (!descriptor?.quickAccess) return
  const type = descriptor.valueType
  if (type.kind === 'numberRange' || (type.kind === 'enumOptions' && (descriptor.uiControls[0] === 'slider' || key === 'grade'))) return descriptor
}

export function sliderSnapshot(source: EditorTool, key: string, settings: ToolSettingsValue, slot: number): QuickSlider | undefined {
  if (!sliderField(source, key)) return
  const { valueType: type, visibleWhen } = toolSettingDescriptor(source, key, settings)
  if (visibleWhen && !visibleWhen(settings)) return
  const value = settings[key]
  if (type.kind === 'numberRange' && typeof value === 'number' && Number.isFinite(value)) {
    const position = (type.scale ?? linearScale).toPosition(value, type.min, type.max)
    return { tool: 'slider', source, key, slot, values: {
      value, position: Math.max(0, Math.min(1, position)), text: type.format?.(value) ?? String(value),
    } }
  }
  if (type.kind === 'enumOptions' && typeof value === 'string' && type.options.includes(value)) {
    const position = type.options.indexOf(value) / Math.max(1, type.options.length - 1)
    return { tool: 'slider', source, key, slot, values: { value, position, text: value } }
  }
}

export function sliderTarget(item: QuickSlider, tool: EditorTool, settings: ToolSettingsValue) {
  const field = sliderField(tool, item.key)
  if (!field || field.nameKey !== TOOL_SCHEMAS[item.source][item.key].nameKey ||
      (field.visibleWhen && !field.visibleWhen(settings))) return false
  const type = toolSettingDescriptor(tool, item.key, settings).valueType
  const { value } = item.values
  if (type.kind === 'enumOptions') return typeof value === 'string' && type.options.includes(value)
  return type.kind === 'numberRange' && typeof value === 'number' && value >= type.min && value <= type.max
}

export function isAnnotation(item: Shortcut) {
  return item.tool === 'color' ? item.annotations : annotationSetup(item.tool === 'slider' ? item.source : item.tool)
}

export function sameShortcut(a: Shortcut, b: Shortcut) {
  if (a.tool !== b.tool || isAnnotation(a) !== isAnnotation(b)) return false
  if (a.tool === 'slider' && b.tool === 'slider') {
    return a.source === b.source && a.key === b.key && a.values.value === b.values.value
  }
  const left: Record<string, unknown> = a.values
  const right: Record<string, unknown> = b.values
  return Object.keys(left).length === Object.keys(right).length && Object.entries(left).every(([key, value]) =>
    value === right[key] || (Array.isArray(value) && JSON.stringify(value) === JSON.stringify(right[key])))
}

// The wheel inserts in sequence. Floating shortcuts exchange just two slots.
export function reorder(items: Shortcut[], from: number, to: number, slots?: number[]) {
  const bySlot = new Map(items.map(item => [item.slot, item]))
  if (!bySlot.has(from) || !bySlot.has(to)) return items
  if (!slots) return items.map(item => {
    if (item.slot === from) return { ...item, slot: to }
    if (item.slot === to) return { ...item, slot: from }
    return item
  })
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
      if (item.tool === 'slider') {
        const { source, key, slot } = item
        if (![...DRAWING_TOOLS, ...NON_DRAWING_TOOLS].includes(source) || typeof key !== 'string') continue
        const occupied = used[+annotationSetup(source)]
        const type = sliderField(source, key)?.valueType
        const { value, position, text } = item.values
        if (!type || occupied.has(slot) || !Number.isFinite(position) || position < 0 || position > 1 ||
            typeof text !== 'string' || text.length > 64) continue
        if (type.kind === 'numberRange' ? !Number.isFinite(value)
          : type.kind !== 'enumOptions' || !type.options.includes(value)) continue
        occupied.add(slot)
        result.push({ tool: 'slider', source, key, slot, values: { value, position, text } })
        continue
      }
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

// Use the panel centre, never the grabbed shortcut, to pick one of two docks.
export function setupZones(panelY: number, width: number, height: number) {
  const radius = Math.max(27, Math.min(40, Math.floor((height - 212) / 4)))
  const inset = radius + Math.min(24, Math.max(10, height / 2 - 96 - 2 * radius))
  const y = panelY < height / 2 ? height - inset : inset
  const gap = radius + 12
  return { replace: { x: width / 2 - gap, y }, delete: { x: width / 2 + gap, y }, radius }
}

export const FIRST_RING_SIZE = 7

// Keep 44px circles separated by ~5px, even when the arc wraps around a corner.
export function setupRings({ x, y, width, height }: SetupBounds, count: number) {
  const points: { x: number; y: number; ring: number; angle: number }[] = []
  const side = x > width / 2 ? -1 : 1
  const zones = setupZones(y, width, height)
  const pitch = 49
  const limit = Math.hypot(Math.max(x, width - x), Math.max(y, height - y))
  for (let ring = 0; points.length < count; ring++) {
    const radius = 120 + ring * pitch
    if (radius > limit) break
    const step = pitch / radius
    const half = (FIRST_RING_SIZE - 1) / 2 + ring
    const space = Math.max(0, Math.min(y, height - y) - 26)
    const edgeTilt = Math.max(0, half * step - Math.asin(Math.min(1, space / radius)))
    // Near the middle of short screens, tip the first ring away from the drop zones.
    const dockSpace = Math.max(0, Math.abs(y - zones.replace.y) - zones.radius - 26)
    const dockTilt = Math.max(0, half * step - Math.asin(Math.min(1, dockSpace / radius)))
    const tilt = ring === 0 && !edgeTilt ? -dockTilt : edgeTilt
    for (let i = 0; i <= 2 * half; i++) {
      const ray = i % 2 ? -(i + 1) / 2 : i / 2
      const angle = ray * step + (y < height / 2 ? tilt : -tilt)
      // At a corner the last button can pass the vertical while still fitting.
      const dx = side * radius * Math.cos(angle), dy = radius * Math.sin(angle)
      if (x + dx < 25 || x + dx > width - 25 || y + dy < 25 || y + dy > height - 25) continue
      // Reserve the two targets even before a drag, so a full ring stays sortable.
      if (Math.hypot(Math.min(Math.abs(x + dx - zones.replace.x), Math.abs(x + dx - zones.delete.x)),
        y + dy - zones.replace.y) < zones.radius + 26) continue
      points.push({ x: dx, y: dy, ring, angle })
    }
  }
  return points
}
