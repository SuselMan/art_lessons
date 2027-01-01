import { DEFAULT_PALETTE_COLORS } from '@grafetto/shared'

type Edit = { color: string; add: boolean }
type Palette = { base: string[]; pending: (Edit & { sent?: boolean })[] }
const fallback = new Map<string, Palette>()
const key = (author: string, lesson: string) =>
  'grafetto.palette:' + JSON.stringify([import.meta.env.BASE_URL, author, lesson])
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
const has = (colors: string[], color: string) => colors.some(c => same(c, color))

function read(id: string): Palette | undefined {
  if (fallback.has(id)) return fallback.get(id)
  try {
    const data = JSON.parse(localStorage.getItem(id) ?? 'null')
    if (Array.isArray(data?.base) && data.base.every((c: unknown) => typeof c === 'string') &&
        Array.isArray(data.pending) && data.pending.every((e: Edit) => typeof e?.color === 'string' && typeof e.add === 'boolean')) return data
  } catch { /* Storage can be disabled. */ }
}

function save(id: string, state: Palette) {
  try {
    localStorage.setItem(id, JSON.stringify(state))
    fallback.delete(id)
  } catch { fallback.set(id, state) }
}

function project({ base, pending }: Palette) {
  let colors = base
  for (const { color, add } of pending) {
    if (!add) colors = colors.filter(c => !same(c, color))
    else if (!has(colors, color)) colors = [...colors, color]
  }
  return colors
}

export function localPalette(author: string, lesson: string, cached: string[], draft: boolean) {
  const saved = read(key(author, lesson))
  return saved ? project(saved) : draft && !cached.length ? DEFAULT_PALETTE_COLORS : cached
}

// One intent per colour. Never replace the shared palette with a stale list.
export function editPalette(author: string, lesson: string, current: string[], edit: Edit, online: boolean) {
  const id = key(author, lesson)
  const { base, pending } = read(id) ?? { base: current, pending: [] }
  const next = pending.filter(e => !same(e.color, edit.color))
  // An unacknowledged request may have reached the server before disconnect.
  const sent = online || pending.some(e => same(e.color, edit.color) && e.sent)
  if (sent || has(base, edit.color) !== edit.add) next.push({ ...edit, sent })
  const state = { base, pending: next }
  save(id, state)
  return project(state)
}

// A room_state is proof of admission. Only then replay missing changes.
// Subsequent broadcasts confirm them, including no-op adds and removals.
export function receivePalette(author: string, lesson: string, base: string[], send?: (edit: Edit) => void) {
  const id = key(author, lesson)
  const pending = (read(id)?.pending ?? []).filter(e => has(base, e.color) !== e.add)
  if (send) for (const edit of pending) edit.sent = true
  save(id, { base, pending })
  if (send) for (const { color, add } of pending) send({ color, add })
  return project({ base, pending })
}
