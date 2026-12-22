import type { Room } from '@grafetto/shared'

/** The card metadata kept for the offline list.
 *
 *  Only what a card needs to *look* like a card: its title, when it was
 *  made, and the keys of the picture that goes with it. Deliberately no
 *  access material — no password, no invite list, no e-mail address, no
 *  access mode: nothing here may become a way into a room. */
export type LessonCardMeta = {
  id: string
  name: string
  createdAt: string
  /** Cache-busting key of the board's baked picture (the same `v=` the
   *  online card uses), so an offline card can ask for the very same URL
   *  the browser may already have cached. */
  thumbnailUpdatedAt?: string
  activeBoardId?: string
  ownerName?: string
  closedAt?: string
}

/** One locally stored board, as the local board store sees it. */
export type LocalRoomCard = {
  id: string
  name: string
  /** The board can be replayed from this device — it opens. */
  available: boolean
  /** Local changes are still waiting for the server. */
  pending: boolean
  updated: number
}

/** A card of the offline list: the list's metadata joined with what the
 *  device actually holds. */
export type OfflineLessonCard = LessonCardMeta & {
  available: boolean
  pending: boolean
  updated: number
}

const STORAGE_PREFIX = 'grafetto.offline.lessons.v1:'
/** A bound on what one device keeps — a list of hundreds of rooms is not
 *  what the localStorage quota is for. */
const MAX_CARDS = 200

function storageKey(author: string): string {
  return STORAGE_PREFIX + author
}

function isMeta(value: unknown): value is LessonCardMeta {
  if (typeof value !== 'object' || value === null) return false
  const meta = value as Record<string, unknown>
  return typeof meta.id === 'string' && typeof meta.name === 'string' && typeof meta.createdAt === 'string'
}

/** Reads the snapshot kept for one author. A missing, unreadable or
 *  malformed snapshot is simply "no snapshot" — never a crash on a cold
 *  start, which is exactly when this is read. */
export function readLessonCards(author: string): LessonCardMeta[] {
  if (!author) return []
  try {
    const raw = localStorage.getItem(storageKey(author))
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    const rooms = Array.isArray(parsed)
      ? parsed
      : typeof parsed === 'object' && parsed !== null
        ? (parsed as { rooms?: unknown }).rooms
        : undefined
    if (!Array.isArray(rooms)) return []
    return rooms.filter(isMeta).slice(0, MAX_CARDS)
  } catch {
    return []
  }
}

function toMeta(room: Room): LessonCardMeta {
  return {
    id: room.id,
    name: room.name,
    createdAt: room.createdAt,
    ...(room.thumbnailUpdatedAt ? { thumbnailUpdatedAt: room.thumbnailUpdatedAt } : {}),
    ...(room.activeBoardId ? { activeBoardId: room.activeBoardId } : {}),
    ...(room.ownerName ? { ownerName: room.ownerName } : {}),
    ...(room.closedAt ? { closedAt: room.closedAt } : {}),
  }
}

/** Stores the metadata of a list that loaded successfully, merged into what
 *  was stored before — a folder level loaded later adds to the list rather
 *  than replacing it. Returns the stored list, so the caller can show
 *  exactly what was kept. */
export function saveLessonCards(author: string, rooms: Room[]): LessonCardMeta[] {
  if (!author) return []
  const byId = new Map<string, LessonCardMeta>()
  for (const meta of readLessonCards(author)) byId.set(meta.id, meta)
  for (const room of rooms) byId.set(room.id, toMeta(room))
  const merged = [...byId.values()]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_CARDS)
  try {
    localStorage.setItem(storageKey(author), JSON.stringify({ savedAt: Date.now(), rooms: merged }))
  } catch {
    /* Private browsing or a full quota: the list simply isn't cached, and
     * the offline page falls back to the boards this device holds. */
  }
  return merged
}

/** Joins the two halves of the offline list.
 *
 *  The list metadata knows what a room is called and what it looks like; the
 *  local boards know what this device can actually open. A room that is in
 *  the list but not on the device is still shown — dimmed and marked as
 *  unreachable — because "it exists, but not here" is what the reader needs
 *  to know. */
export function mergeOfflineCards(meta: LessonCardMeta[], local: LocalRoomCard[]): OfflineLessonCard[] {
  const byId = new Map<string, OfflineLessonCard>()
  for (const card of meta) {
    byId.set(card.id, {
      ...card,
      available: false,
      pending: false,
      updated: Date.parse(card.createdAt) || 0,
    })
  }
  for (const card of local) {
    const known = byId.get(card.id)
    byId.set(card.id, {
      id: card.id,
      name: known?.name ?? card.name,
      createdAt: known?.createdAt ?? new Date(card.updated).toISOString(),
      ...(known?.thumbnailUpdatedAt ? { thumbnailUpdatedAt: known.thumbnailUpdatedAt } : {}),
      ...(known?.activeBoardId ? { activeBoardId: known.activeBoardId } : {}),
      ...(known?.ownerName ? { ownerName: known.ownerName } : {}),
      ...(known?.closedAt ? { closedAt: known.closedAt } : {}),
      available: card.available,
      pending: card.pending,
      updated: card.updated,
    })
  }
  return [...byId.values()].sort((a, b) => b.updated - a.updated)
}
