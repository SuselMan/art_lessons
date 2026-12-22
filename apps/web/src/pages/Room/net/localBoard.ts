import type { Operation, Participant, ServerToClientEvents } from '@grafetto/shared'
import { localAuthor } from '../../../lib/browser/localAuthor'
import type { CreatorNavState } from './joinFlow'
import { createIndexedDbOutboxStorage, type OutboxEntry } from './outboxStorage'

type State = Parameters<ServerToClientEvents['room_state']>[0]
interface Board {
  author: string
  id: string
  draft?: CreatorNavState
  room: CreatorNavState['room'] & Partial<Pick<State['room'], 'accessMode' | 'closedAt'>>
  self: Participant
  palette: string[]
  frozen: boolean
  head: number
  updated: number
}

export interface LocalBoard extends Board {
  operations: Operation[]
  pending: string[]
}

let database: Promise<IDBDatabase> | undefined
function open() {
  return database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('grafetto-local-boards', 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('boards', { keyPath: ['author', 'id'] })
      req.result.createObjectStore('operations')
    }
    req.onerror = () => reject(req.error)
    req.onsuccess = () => resolve(req.result)
  }).catch(error => { database = undefined; throw error })
}

function read<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

const range = (author: string, id: string) => IDBKeyRange.bound([author, id, 0], [author, id, Number.MAX_SAFE_INTEGER])

// Only advertise a board if every server sequence is present. In particular,
// a snapshot's suffix alone cannot reproduce what was on the page.
async function update(author: string, id: string, operations: Operation[], board?: Board) {
  const db = await open()
  const tx = db.transaction(['boards', 'operations'], 'readwrite')
  const boards = tx.objectStore('boards')
  const log = tx.objectStore('operations')
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    const req = boards.get([author, id])
    req.onsuccess = () => {
      const previous: Board | undefined = req.result
      if (board?.draft && previous) { tx.abort(); return }
      const next = board ?? previous
      if (!next) return
      next.head = Math.max(next.head, previous?.head ?? 0)
      for (const op of operations) {
        if (!op.seq) continue
        next.head = Math.max(next.head, op.seq)
        log.put(op, [author, id, op.seq])
      }
      next.updated = Date.now()
      boards.put(next)
    }
  })
}

export async function saveDraft(draft: CreatorNavState, author: string) {
  if (draft.password || draft.invites?.length) throw new Error('Access settings require a connection')
  const { id } = draft.room
  await update(author, id, [], {
    author, id, draft, room: { ...draft.room, accessMode: draft.accessMode },
    self: { userId: author, name: '', role: 'owner', frozen: false, color: '#888888', boardId: id },
    palette: [], frozen: false, head: 0, updated: Date.now(),
  })
}

export function cacheRoom(state: State, author: string) {
  const { room, lesson, participants, palette, frozen, tailOperations } = state
  const self = participants.find(p => p.userId === author)
  if (!self || room.id !== lesson.id || room.closedAt) return
  const { id, name, paper, paperColor, infinite, canvasWidth, canvasHeight, accessMode, enabledTools, classVisibility, voiceEnabled } = room
  void update(author, id, tailOperations, {
    author, id, self, palette, frozen, head: Math.max(state.contentWatermark ?? 0, state.latestSnapshotSeq ?? 0),
    room: { id, name, paper, paperColor, infinite, canvasWidth, canvasHeight, accessMode, enabledTools, classVisibility, voiceEnabled },
    updated: Date.now(),
  }).catch(() => { /* Online editing does not depend on device capacity. */ })
}

export function cacheOperations(id: string, author: string, ops: Operation[]) {
  if (!author || author === 'local') return
  void update(author, id, ops).catch(() => {})
}

export async function localBoards(author: string) {
  const db = await open()
  const boards: Board[] = await read(db.transaction('boards').objectStore('boards')
    .getAll(IDBKeyRange.bound([author], [author, []])))
  const log = db.transaction('operations').objectStore('operations')
  const counts = await Promise.all(boards.map(b => read(log.count(range(author, b.id)))))
  return boards.filter((b, i) => counts[i] === b.head).sort((a, b) => b.updated - a.updated)
}

export function replayLocal(author: string, head: number, confirmed: Operation[], entries: OutboxEntry[]) {
  if (confirmed.length !== head || confirmed.some((op, i) => op.seq !== i + 1)) return null
  const known = new Set(confirmed.map(op => op.id))
  const pending = entries.filter(e => e.op.userId === author && !known.has(e.op.id) &&
    !e.heldReason && !e.recovery && !e.generatorHistoryPending && e.generatorTerminalReject === undefined)
    .sort((a, b) => a.op.timestamp - b.op.timestamp).map(e => e.op)
  return { operations: [...confirmed, ...pending], pending: pending.map(op => op.id) }
}

export async function loadLocalBoard(id: string, draftsOnly: boolean): Promise<LocalBoard | null> {
  const author = localAuthor()
  if (!author) return null
  const db = await open()
  const tx = db.transaction(['boards', 'operations'])
  const board: Board | undefined = await read(tx.objectStore('boards').get([author, id]))
  if (!board || (draftsOnly && !board.draft)) return null
  const ops = await read<Operation[]>(tx.objectStore('operations').getAll(range(author, id)))
  const replay = replayLocal(author, board.head, ops, await createIndexedDbOutboxStorage().getAll(id))
  return replay && author === localAuthor() ? { ...board, ...replay } : null
}
