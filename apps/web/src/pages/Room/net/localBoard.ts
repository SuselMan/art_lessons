import { localPalette } from './localPalette'
import { inCreationOrder } from './offlineReview'
import { ifInactive, withSpace } from './storagePressure'
import type { LocalSnapshot } from './snapshotRestore'
import type { Operation, Participant, ServerToClientEvents } from '@grafetto/shared'
import { localAuthor } from '../../../lib/browser/localAuthor'
import type { CreatorNavState } from './joinFlow'
import { createIndexedDbOutboxStorage, type OutboxEntry } from './outboxStorage'

type State = Parameters<ServerToClientEvents['room_state']>[0]
interface Board {
  author: string
  id: string
  lessonId?: string
  page?: State['lesson']['boards'][number]
  snapshotSeq?: number
  snapshotReady?: boolean
  evicted?: boolean
  visited?: number
  draft?: CreatorNavState
  room: CreatorNavState['room'] & Partial<Pick<State['room'], 'accessMode' | 'closedAt'>>
  self: Participant
  palette: string[]
  frozen: boolean
  head: number
  updated: number
}

export interface LocalBoard extends Board {
  snapshot?: LocalSnapshot
  operations: Operation[]
  pending: string[]
}

let database: Promise<IDBDatabase> | undefined
function open() {
  return database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('grafetto-local-boards' + (import.meta.env.VITE_SCOPED_PREVIEW === '1' ? import.meta.env.BASE_URL : ''), 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('boards', { keyPath: ['author', 'id'] })
      req.result.createObjectStore('operations')
    }
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result
      db.onversionchange = () => { db.close(); database = undefined }
      resolve(db)
    }
  }).catch(error => { database = undefined; throw error })
}

function read<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

const range = (author: string, id: string) => IDBKeyRange.bound([author, id, 1], [author, id, Number.MAX_SAFE_INTEGER])

// Only advertise a board if every server sequence is present. In particular,
// a snapshot's suffix alone cannot reproduce what was on the page.
function update(author: string, id: string, operations: Operation[], board?: Board, snapshot?: LocalSnapshot) {
  return withSpace(id, evictOldest, () => commit(author, id, operations, board, snapshot))
}

async function commit(author: string, id: string, operations: Operation[], board?: Board, snapshot?: LocalSnapshot) {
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
      if (!next || next.evicted) return
      if (board) {
        next.visited = Date.now()
        // A reconnect may not restore a snapshot at all if the running
        // engine already has it. Keep the matching base until replaced.
        if (next.snapshotSeq && previous?.snapshotSeq === next.snapshotSeq && previous.snapshotReady) {
          next.snapshotReady = true
        } else log.delete([author, id, 0])
      }
      if (snapshot) {
        if (snapshot.index.seq !== next.snapshotSeq) return
        log.put(snapshot, [author, id, 0])
        next.snapshotReady = true
      }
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
  if (!self || room.closedAt) return
  const { id, name, paper, paperColor, infinite, canvasWidth, canvasHeight, accessMode, enabledTools, classVisibility, voiceEnabled } = room
  void update(author, id, tailOperations, {
    author, id, self, palette, frozen, lessonId: lesson.id,
    page: lesson.boards.find(b => b.id === id), snapshotSeq: state.latestSnapshotSeq ?? 0,
    head: Math.max(state.contentWatermark ?? 0, state.latestSnapshotSeq ?? 0),
    room: { id, name, paper, paperColor, infinite, canvasWidth, canvasHeight, accessMode, enabledTools, classVisibility, voiceEnabled },
    updated: Date.now(),
  }).catch(() => { /* Online editing does not depend on device capacity. */ })
}

export function cacheSnapshot(id: string, author: string, snapshot: LocalSnapshot) {
  if (author && author === localAuthor()) void update(author, id, [], undefined, snapshot).catch(() => {})
}

export function cacheOperations(id: string, author: string, ops: Operation[]) {
  if (!author || author === 'local') return
  void update(author, id, ops).catch(() => {})
}

const queue = createIndexedDbOutboxStorage(evictOldest)
export async function importBoardFile(file: File, author: string, confirmProject: () => Promise<boolean>) {
  if (file.size > 128 * 1024 * 1024 || author !== localAuthor()) throw Error('Cannot open board')
  const { decodeBoard } = await import('../../../lib/layers/boardFile')
  const doc = file.name.toLowerCase().endsWith('.psd')
    ? (await import('../../../lib/layers/psdFile')).psdBoard(await file.arrayBuffer(), file.name.slice(0, -4))
    : JSON.parse(await file.text())
  if (doc?.format === 'grafetto-project-1') {
    if (!await confirmProject()) return null
    if (author !== localAuthor()) throw Error("Author changed")
    const { importProject } = await import('./projectFile')
    return importProject(doc, author)
  }
  const { room, ops } = await decodeBoard(doc)
  if (author !== localAuthor()) throw Error('Author changed')
  const start = Date.now() - ops.length
  const entries: OutboxEntry[] = ops.map((draft, index) => ({
    roomId: room.id, attempts: 0, nextRetryAt: 0,
    op: { ...draft, id: crypto.randomUUID(), userId: author, timestamp: start + index },
  }))
  await queue.putMany(entries)
  try {
    await saveDraft({ room, accessMode: 'invite_only' }, author)
  } catch (error) {
    await queue.replace(entries, [])
    throw error
  }
  return room.id
}

const baseSeq = (b: Board) => b.snapshotReady ? b.snapshotSeq ?? 0 : 0
const suffix = (b: Board) => IDBKeyRange.bound([b.author, b.id, baseSeq(b) + 1], [b.author, b.id, Number.MAX_SAFE_INTEGER])

async function inventory(author: string) {
  const db = await open()
  const tx = db.transaction(['boards', 'operations'])
  const boards: Board[] = await read(tx.objectStore('boards').getAll(IDBKeyRange.bound([author], [author, []])))
  const log = tx.objectStore('operations')
  return Promise.all(boards.sort((a,b) => b.updated - a.updated).map(async board => {
    const available = !board.evicted && await read(log.count(suffix(board))) === board.head - baseSeq(board)
    return { board, available }
  }))
}

export async function localBoards(author: string) {
  return (await inventory(author)).filter(b => b.available).map(b => b.board)
}

export async function localRoomCards(author: string) {
  return Promise.all((await inventory(author)).map(async ({ board, available }) => ({
    id: board.id, name: board.page && board.lessonId !== board.id ? board.room.name + ' · ' + board.page.name : board.room.name,
    available, pending: !!board.draft || await queue.hasPending(board.id) && (await queue.getAll(board.id)).some(e => e.op.userId === author),
    updated: board.updated,
  })))
}

export async function evictOldest(exclude: string) {
  const author = localAuthor()
  if (!author) return false
  const db = await open()
  const candidates = (await inventory(author)).map(row => row.board)
    .filter(b => !b.evicted && !b.draft && b.id !== exclude && b.head > 0)
    .sort((a,b) => (a.visited ?? a.updated) - (b.visited ?? b.updated))
  for (const candidate of candidates) {
    const { id } = candidate
    if (await ifInactive(id, async () => {
      if (await queue.hasPending(id)) return false
      const tx = db.transaction(['boards', 'operations'], 'readwrite')
      const boards = tx.objectStore('boards')
      const current: Board | undefined = await read(boards.get([author, id]))
      if (!current || current.draft || current.evicted || current.updated !== candidate.updated ||
        current.visited !== candidate.visited) return false
      return new Promise<boolean>((resolve, reject) => {
        tx.oncomplete = () => resolve(true)
        tx.onabort = () => reject(tx.error)
        tx.objectStore('operations').delete(IDBKeyRange.bound([author, id], [author, id, []]))
        boards.put({ ...current, evicted: true, snapshotReady: false })
      })
    })) return true
  }
  return false
}

export function replayLocal(author: string, head: number, confirmed: Operation[], entries: OutboxEntry[], base = 0) {
  if (confirmed.filter(op => (op.seq ?? 0) > base).length !== head - base ||
    confirmed.some((op, i) => !op.seq || op.seq <= (confirmed[i - 1]?.seq ?? 0) || op.seq > head)) return null
  const known = new Set(confirmed.map(op => op.id))
  const pending = entries.filter(e => e.op.userId === author && !known.has(e.op.id) &&
    !e.heldReason && !e.recovery && !e.generatorHistoryPending && e.generatorTerminalReject === undefined)
    .sort(inCreationOrder).map(e => e.op)
  return { operations: [...confirmed, ...pending], pending: pending.map(op => op.id) }
}

export async function loadLocalBoard(id: string, draftsOnly: boolean): Promise<LocalBoard | null> {
  const author = localAuthor()
  if (!author) return null
  const db = await open()
  const tx = db.transaction(['boards', 'operations'])
  const board: Board | undefined = await read(tx.objectStore('boards').get([author, id]))
  if (!board || board.evicted || (draftsOnly && !board.draft)) return null
  const snapshot: LocalSnapshot | undefined = board.snapshotReady ? await read(tx.objectStore('operations').get([author, id, 0])) : undefined
  if (board.snapshotReady && snapshot?.index.seq !== board.snapshotSeq) return null
  const ops = await read<Operation[]>(tx.objectStore('operations').getAll(range(author, id)))
  const replay = replayLocal(author, board.head, ops, await queue.getAll(id), baseSeq(board))
  if (!replay || author !== localAuthor()) return null
  const visit = db.transaction('boards', 'readwrite').objectStore('boards')
  const latest = visit.get([author, id])
  latest.onsuccess = () => { if (latest.result) visit.put({ ...latest.result, visited: Date.now() }) }
  const palette = localPalette(author, board.lessonId ?? id, board.palette, !!board.draft)
  return { ...board, palette, snapshot, ...replay }
}
