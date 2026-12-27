import type { LayerFolder, LayerItem, LayerState, Operation, OperationDraft, RasterLayer, LayerMoveOperation } from '@grafetto/shared'
import { composeMatrix } from '../transform/transformMath'
import { toHomography, LAYER_BLEND_MODES, assignmentLayerId, BACKGROUND_LAYER_ID, operationLayerIds, paintedLayerIds } from '@grafetto/shared'

export function isFolder(item: LayerItem): item is LayerFolder {
  return item.kind === 'folder'
}

/** Bind a stored canvas to a root folder of the lesson. Pixel restoration
 * uses the same ID mapping so changing the view can reuse the same buffers. */
export function insertAssignmentLayers(
  lesson: LayerState, folderId: string, name: string, canvas: LayerState,
): LayerState {
  const rootId = assignmentLayerId(folderId, '')
  const scopedId = (id: string) => id.startsWith(rootId) ? id : assignmentLayerId(folderId, id)
  const isBackground = (id: string) => id === BACKGROUND_LAYER_ID || id === scopedId(BACKGROUND_LAYER_ID)
  const children = (ids: string[]) => ids.filter(id => !isBackground(id)).map(scopedId)
  const previous = new Set(collectDescendants(lesson, rootId))
  const items = Object.fromEntries(Object.entries(lesson.items).filter(([id]) => !previous.has(id)))
  for (const [id, item] of Object.entries(canvas.items)) {
    if (isBackground(id)) continue
    const mappedId = scopedId(id)
    items[mappedId] = item.kind === 'folder'
      ? { ...item, id: mappedId, children: children(item.children) }
      : { ...item, id: mappedId }
  }
  items[rootId] = {
    kind: 'folder', id: rootId, name, children: children(canvas.rootOrder),
    visible: true, opacity: 1, collapsed: true, assignmentFolder: true,
  }
  const rootOrder = lesson.rootOrder.includes(rootId) ? lesson.rootOrder : [rootId, ...lesson.rootOrder]
  return { ...lesson, items, rootOrder }
}

/** A viewer's layer tree, shared by the canvas and the layers panel. The
 * assignment root is structural and is omitted from the editable view.
 * The server controls which assignment roots the client receives. */
export function projectAssignmentLayers(state: LayerState, folderId: string | null): LayerState {
  const isAssignmentFolder = (id: string) => {
    const item = state.items[id]
    return item?.kind === 'folder' && item.assignmentFolder === true
  }
  const rootId = folderId === null ? null : assignmentLayerId(folderId, '')
  const folder = rootId !== null && state.rootOrder.includes(rootId) ? state.items[rootId] : undefined
  const rootOrder = folder?.kind === 'folder' && folder.assignmentFolder
    ? [...folder.children, ...state.rootOrder.filter(id => id === BACKGROUND_LAYER_ID)]
    : state.rootOrder.filter(id => folderId === null ? !isAssignmentFolder(id) : id === BACKGROUND_LAYER_ID)
  const items = Object.fromEntries(rootOrder.flatMap(id => collectDescendants(state, id))
    .map(id => [id, state.items[id]] as const).filter(([, item]) => item !== undefined))
  const view = { ...state, items, rootOrder }
  return sanitizeSelection(view)
}

/**
 * Whether this item refuses paint *from this viewer*. Three reasons it might,
 * and they are not the same reason:
 *
 * - The background is locked unconditionally and cannot be unlocked: it is the
 *   paper, and every other rule about it already says so (it can't be moved,
 *   deleted, merged, renamed, or multi-selected — see this file's own
 *   BACKGROUND_LAYER_ID guards and the layer panel's).
 * - `locked` (#488) is the shared guard anyone may set and anyone may lift. It
 *   stops every hand, the room owner's included — that is what distinguishes it
 *   from the one below.
 * - `ownerLocked` is the owner reserving a layer, so it stops everyone *but*
 *   the owner. Hence `isOwner`: the same layer answers differently depending on
 *   who is asking, which is precisely why this cannot be read off the item
 *   alone.
 *
 * (#518) And it asks the same of every ancestor folder, exactly as
 * `isEffectivelyVisible` does — locking a folder locks what is in it, to any
 * depth. Reading the item's own flag alone was the folder half of the same
 * hole: the padlock on a folder closed, said so, and its children went on
 * taking paint. Which is why this takes the state and an id rather than a bare
 * item — a lock, like visibility, is not a property of the row you are looking
 * at.
 *
 * `isOwner` defaults to false — the stricter answer. A caller that forgets to
 * pass it then over-locks (a layer reads as locked when the owner could in fact
 * paint), which shows up as a padlock that will not open. The other default
 * would let a non-owner draw into a layer the server is about to reject the
 * strokes for, which is the same class of loss #312 exists to clean up after.
 *
 * Ask this rather than reading the flags directly, or the background ends up
 * paintable simply because nothing ever set one — which is exactly what
 * happened.
 */
export function isLayerLocked(state: LayerState, id: string, isOwner = false): boolean {
  const item = state.items[id]
  if (!item) return false
  if (id === BACKGROUND_LAYER_ID) return true
  if (lockedItself(item, isOwner)) return true
  return isLockedByAncestor(state, id, isOwner)
}

/** (#518) Whether the lock refusing this item is one of its *folders'* rather
 *  than its own — the one thing the layer row's padlock needs on top of the
 *  answer above. The row has to show a closed lock (the layer really does
 *  refuse paint) that its own click cannot open (the flag is not on this row),
 *  and those are two different facts. */
export function isLockedByAncestor(state: LayerState, id: string, isOwner = false): boolean {
  return ancestorsOf(state, id).some(pid => {
    const parent = state.items[pid]
    return !!parent && lockedItself(parent, isOwner)
  })
}

function lockedItself(item: LayerItem, isOwner: boolean): boolean {
  if (item.locked) return true
  return !!item.ownerLocked && !isOwner
}

/** (#518) Operations a lock deliberately lets through even though they touch
 *  the layer's pixels.
 *
 *  Only `layer_clear`, and only because of where it is reached from: it is an
 *  action in the layer row's own menu, next to Duplicate and Delete, it names
 *  the layer it will empty, and it asks first. That puts it with the
 *  operations the lock was never about — a lock says "my hand will not slip
 *  onto this while I draw", not "this layer is read-only" (Ilya, 31.08).
 *  Deleting the layer outright was always allowed; refusing to empty it would
 *  be a stranger rule than either.
 *
 *  Everything else that paints is refused, including the ones that reach the
 *  canvas through a tool rather than a menu — that is the whole of this
 *  issue. */
const LOCK_EXEMPT_OP_TYPES: ReadonlySet<Operation['type']> = new Set<Operation['type']>(['layer_clear'])

/** (#518) Whether the lock refuses this operation — the one question every
 *  emission site asks, so that no emission site has to remember to.
 *
 *  Asked once, in `dispatchOp`, rather than at each of the five places that
 *  paint (stroke, transform, bucket, area edit, paste). Those five were the
 *  bug: four of them never asked. A gate on the way *out* is also the only
 *  shape that stays correct as tools are added, since a new painting
 *  operation is refused by `paintedLayerIds` naming it, not by whoever writes
 *  the tool noticing that locks exist.
 *
 *  Never on the way *in*. Replay — a peer's operation, a rejoin, an undo —
 *  must apply what the log says regardless of what is locked now: a stroke
 *  drawn before the lock is part of the picture, and re-deciding it against
 *  today's flags would quietly delete work every time the room reloaded. */
export function isLockedAgainst(state: LayerState, op: OperationDraft, isOwner = false): boolean {
  return paintedLayerIds(op).some(id => {
    const layer = state.items[id]
    if (layer?.kind === 'layer' && layer.placed && op.type !== 'layer_transform' &&
        !(op.type === 'image_import' && op.placement)) return true
    if (LOCK_EXEMPT_OP_TYPES.has(op.type)) return false
    return isLayerLocked(state, id, isOwner) || (layer?.kind === 'layer' && !!layer.textOnly &&
      !(op.type === 'image_import' && op.text) && op.type !== 'layer_transform')
  })
}

/** Returns the folder id that holds the item, or null if the item is at root. */
export function parentOf(state: LayerState, id: string): string | null {
  for (const item of Object.values(state.items))
    if (isFolder(item) && item.children.includes(id)) return item.id
  return null
}

/**
 * The item's folders, nearest first, up to the root.
 *
 * (#410) Every walk over this tree carries a `seen` set, this one included,
 * and that is deliberate rather than defensive habit. Once folders nest, a
 * cycle becomes *expressible* — and a cycle is not a wrong answer, it is an
 * unbounded loop that hangs the tab. `applyMove` refuses to create one, so
 * anything a client authors is acyclic by construction; but LayerState also
 * arrives whole, from a stored snapshot (`snapshotRestore`), authored by
 * nobody present and validated by no one on the way in. A single bad snapshot
 * would otherwise hang every participant in the room at the same moment, with
 * no way back in — the tab that would let you fix it is the tab that's frozen.
 * The guard costs a Set per walk and buys immunity from that whole class.
 */
export function ancestorsOf(state: LayerState, id: string): string[] {
  const out: string[] = []
  const seen = new Set<string>([id])
  let current = parentOf(state, id)
  while (current !== null && !seen.has(current)) {
    out.push(current)
    seen.add(current)
    current = parentOf(state, current)
  }
  return out
}

/** Where a newly created layer goes: immediately above `id`, the row its
 *  author has selected, and inside the same folder if that row is in one.
 *
 *  Resolved here, at emission, because the answer depends on `activeId` —
 *  per-user view state that never enters the operation log, so no other
 *  client could reach the same conclusion by replaying (see
 *  `LayerAddOperation`). Callers put the result straight into the operation.
 *
 *  Falls back to the top for an id that isn't in the tree, which is also what
 *  an operation carrying no placement at all replays to — a layer with nowhere
 *  in particular to go goes where every layer used to.
 */
export function placementAbove(state: LayerState, id: string): { parentId: string | null; index: number } {
  const parentId = parentOf(state, id)
  if (parentId !== null) {
    const parent = state.items[parentId]
    if (isFolder(parent)) return { parentId, index: parent.children.indexOf(id) }
  }
  const index = state.rootOrder.indexOf(id)
  return { parentId: null, index: index >= 0 ? index : 0 }
}

/**
 * Whether this item reaches the screen at all: its own `visible` flag *and*
 * every ancestor folder's, since hiding a folder hides everything in it — the
 * same rule computeCompositeOrder applies when it skips a hidden folder
 * without ever looking at the children. (#410: every ancestor, not just the
 * immediate parent — a layer two folders deep is hidden by either of them.)
 *
 * Exists because "hidden" has to mean the same thing to paint as it does to
 * the compositor (#359). It didn't: the only gate on starting a stroke was
 * isLayerLocked, so a hidden layer took strokes normally — into its texture,
 * into the operation log, and out to every participant — while the compositor
 * left it out for everyone, author included. Work that is nowhere visible and
 * everywhere recorded is worse than either refusing it or showing it.
 */
export function isEffectivelyVisible(state: LayerState, id: string): boolean {
  const item = state.items[id]
  if (!item?.visible) return false
  return ancestorsOf(state, id).every(pid => !!state.items[pid]?.visible)
}

/**
 * (#557) Which ids a solo keeps on this viewer's screen, or `null` when no
 * solo is in effect.
 *
 * Solo is a *local filter* over the shared visibility, never a change to it.
 * `layer_visibility` travels in the log and hides a layer for everyone, and
 * "let me look at this one layer for a second" is a private act — the same
 * reasoning as `annotationsHidden` (#511). Because nothing shared is touched,
 * ending the solo restores exactly what the room shows now, including whatever
 * others changed in the meantime, with nothing to remember or undo.
 *
 * The set is the soloed items plus everything inside them, to any depth: solo
 * a folder and you see its contents. It only ever *removes* from the picture —
 * a soloed layer that is itself hidden, or sits in a hidden folder, stays
 * hidden, because the shared eye still means what it means.
 *
 * Ids that no longer exist are dropped rather than kept as ghosts; a peer may
 * delete the very layer you are soloing. When nothing survives the answer is
 * `null`, i.e. "no solo", not "an empty screen": a solo of nothing would leave
 * the viewer looking at blank paper with no row explaining why.
 */
export function soloKeepSet(state: LayerState, soloIds: readonly string[]): Set<string> | null {
  const keep = new Set<string>()
  for (const id of soloIds) {
    if (!state.items[id]) continue
    for (const did of collectDescendants(state, id)) keep.add(did)
  }
  return keep.size > 0 ? keep : null
}

/** (#557) `isEffectivelyVisible`, further narrowed by the local solo: what
 *  this viewer actually sees of `id`. The paint gate reads this rather than
 *  `isEffectivelyVisible` so a layer the solo has put out of view refuses
 *  strokes the same way a hidden one does (#359) — otherwise ink would land
 *  on a layer the author cannot see while every peer watches it appear. */
export function isVisibleUnderSolo(state: LayerState, id: string, soloIds: readonly string[]): boolean {
  if (!isEffectivelyVisible(state, id)) return false
  const keep = soloKeepSet(state, soloIds)
  return keep === null || keep.has(id)
}

/** Every id the panel currently shows, top→bottom: root items plus the
 *  contents of open folders, to any depth. The background is left out — it is
 *  never a selection target (see isLayerLocked's note). */
export function getVisibleOrder(state: LayerState): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const walk = (ids: string[]): void => {
    for (const id of ids) {
      if (id === BACKGROUND_LAYER_ID || seen.has(id)) continue
      seen.add(id)
      const item = state.items[id]
      if (!item) continue
      out.push(id)
      if (isFolder(item) && !item.collapsed) walk(item.children)
    }
  }
  walk(state.rootOrder)
  return out
}

/**
 * The members of a selection that actually have to be moved (#413): anything
 * whose ancestor is also selected is dropped, because it rides along inside
 * that folder.
 *
 * Without this, "select a folder and one of its layers, drag both" would move
 * the layer twice — once inside the folder and once on its own, the second
 * lifting it back out of the folder it just travelled in. It is also what makes
 * the awkward cases of a group drag stop being special: a partial selection
 * inside a folder, a folder plus loose layers, an out-of-order pick. Order is
 * preserved from the input, which callers give in the panel's own top→bottom
 * order.
 */
export function normalizeMoveSet(state: LayerState, ids: readonly string[]): string[] {
  const set = new Set(ids)
  return ids.filter(id => !ancestorsOf(state, id).some(a => set.has(a)))
}

/** Collects an id plus every descendant beneath it, to any depth. */
export function collectDescendants(state: LayerState, id: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const walk = (currentId: string): void => {
    if (seen.has(currentId)) return
    seen.add(currentId)
    out.push(currentId)
    const item = state.items[currentId]
    if (item && isFolder(item)) for (const cid of item.children) walk(cid)
  }
  walk(id)
  return out
}

// maskFor records the original target in the operation log. The current
// target follows stacking order, even after a move, undo or replay.
export function maskTargets(state: LayerState): Map<string, string> {
  const targets = new Map<string, string>()
  function scan(order: string[]) {
    let target: string | undefined
    for (const id of [...order].reverse()) {
      const row = state.items[id]
      if (row?.kind === 'layer' && row.maskFor) {
        if (target) targets.set(id, target)
      } else target = row && id !== BACKGROUND_LAYER_ID ? id : undefined
    }
  }
  scan(state.rootOrder)
  for (const row of Object.values(state.items)) if (isFolder(row)) scan(row.children)
  return targets
}

/** Walks the hierarchy bottom→top and returns raster layers with effective
 *  opacity — every enclosing folder's multiplied into the layer's own, to any
 *  depth (#410). A hidden folder is skipped whole, without looking at what is
 *  inside it, which is the same rule isEffectivelyVisible answers with.
 *  `includeHidden` keeps invisible items in the list.
 *
 *  Worth being explicit about what this multiplication is and isn't: a folder's
 *  opacity is folded into each of its layers individually, so a folder is not
 *  a *group* in the compositing sense — two overlapping strokes inside a folder
 *  at 50% do not look like one group drawn at 50%. That was already true of one
 *  level of folders; nesting just multiplies one more factor into the same
 *  chain and costs nothing extra. Real group compositing would mean a
 *  framebuffer per folder, and nothing here assumes it. */
type OrderedLayer = Pick<RasterLayer, 'id' | 'opacity' | 'blendMode'> & { clipBase?: string; mask?: boolean; folderMembers?: string[] }

function orderedLayers(state: LayerState, includeHidden: boolean): OrderedLayer[] {
  const result: OrderedLayer[] = []
  const masks = new Map<string, OrderedLayer[]>()
  const targets = maskTargets(state)
  const folders: { id: string; start: number; end: number }[] = []
  const seen = new Set<string>()
  const walk = (ids: string[], inherited: number): void => {
    let base: string | undefined
    for (const id of [...ids].reverse()) {
      if (seen.has(id)) continue
      seen.add(id)
      const item = state.items[id]
      if (!item) continue
      const visible = includeHidden || item.visible
      if (!isFolder(item) && item.maskFor) {
        const target = targets.get(id)
        if (visible && target) {
          const group = masks.get(target) ?? []
          group.push({ id, opacity: inherited * item.opacity, clipBase: target, mask: true })
          masks.set(target, group)
        }
        continue
      }
      if (isFolder(item) || !item.clipped) base = visible && !isFolder(item) && id !== BACKGROUND_LAYER_ID ? id : undefined
      if (!visible) continue
      const opacity = inherited * item.opacity
      if (isFolder(item)) {
        const start = result.length
        walk(item.children, opacity)
        if (result.length > start) folders.push({ id, start, end: result.length })
      } else if (!item.clipped || base) result.push({
        id, opacity,
        ...(item.blendMode && item.blendMode !== 'normal' && { blendMode: item.blendMode }),
        ...(item.clipped && { clipBase: base }),
      })
    }
  }
  walk(state.rootOrder, 1)
  if (!masks.size) return result
  // Close nested folders inside out, after the last child's clips and masks.
  const tails = new Map<number, OrderedLayer[]>()
  for (const { id, start, end } of folders) {
    const group = masks.get(id)
    if (!group) continue
    const folderMembers = result.slice(start, end).map(row => row.id)
    const tail = tails.get(end) ?? []
    for (const mask of group) tail.push({ ...mask, folderMembers })
    tails.set(end, tail)
  }
  return result.flatMap((item, index) => [item, ...(masks.get(item.id) ?? []), ...(tails.get(index + 1) ?? [])])
}

export function computeCompositeOrder(state: LayerState): OrderedLayer[] {
  return orderedLayers(state, false)
}

/**
 * (#520) Every layer an eraser set to "through layers" is allowed to take
 * pixels off, in composite order.
 *
 * The rule is deliberately the same one that decides whether a *single* layer
 * would accept an ordinary stroke — visible with every folder above it open,
 * and not locked against this viewer — applied to all of them at once. So a
 * cross-layer erase can never reach something a normal stroke could not, which
 * is what makes the eye and the padlock keep meaning exactly what they meant
 * before this tool existed: the way to protect a layer from it is the way you
 * already protect a layer.
 *
 * The background is excluded and cannot be opted in (Ilya, 31.08 — "нет
 * background вообще нельзя ниче делать"). Nothing here says so, and that is on
 * purpose rather than an omission: `isLayerLocked` already refuses it
 * unconditionally, and repeating the rule here would be one more place to
 * forget it.
 *
 * Built on the *composite* order rather than on `getVisibleOrder`, and the
 * difference is not cosmetic: that one enumerates what the layer panel is
 * currently showing, so it stops at a collapsed folder. A collapsed folder is
 * closed in the panel, not hidden on the canvas — its layers are still in the
 * picture, so an eraser going through the picture has to reach them. Written
 * the other way first, and a test caught it.
 *
 * Folders are not targets themselves — they hold no pixels — but both of their
 * flags reach their contents, and neither reaches it from here: a hidden folder
 * is skipped whole by the composite walk, and a locked one refuses through
 * `isLayerLocked`, which asks every ancestor (#518). Which is the point of
 * filtering on those two functions rather than on the flags: the moment "what
 * protects a layer" gained a rule, this gained it too, without knowing.
 */
export function eraseThroughTargets(state: LayerState, isOwner = false): string[] {
  return computeCompositeOrder(state)
    .map(entry => entry.id)
    .filter(id => {
      const item = state.items[id]
      return !(item?.kind === 'layer' && item.placed) && !isLayerLocked(state, id, isOwner)
    })
}

/** Bottom→top order of the given layers for merging. Hidden layers are
 *  included — a merge destroys its sources, so their pixels must be baked
 *  into the result rather than silently dropped. */
export function computeMergeOrder(state: LayerState, ids: string[]): { id: string; opacity: number }[] {
  const idSet = new Set(ids)
  return orderedLayers(state, true).filter(entry => idSet.has(entry.id))
}

// ── Operation replay (ADR 002: LayerState is derived from the operation log) ──

function clampIndex(index: number, length: number): number {
  return Math.max(0, Math.min(index, length))
}

/** Inserts an id into a container, honoring the reserved bottom slot of the
 *  background layer when targeting the root. */
/** Places `id` at `index`, and nowhere else.
 *
 *  An id must appear exactly once across `rootOrder` and every folder's
 *  `children` — it is a position, not a count. This used to splice blindly,
 *  which held only as long as no operation was ever folded in twice. On
 *  2026-07-31 that stopped being true (see rooms.ts's isCoveredBySnapshot):
 *  a restored room replayed a years-old `layer_merge` on top of a layerState
 *  that already contained its result, and the layer appeared twice in the
 *  panel — then three times, gaining a row per reload, since the corrupted
 *  order was itself uploaded and restored from.
 *
 *  Stripping first makes a repeated fold idempotent instead of cumulative.
 *  The real fix was to stop replaying those operations at all, but this is the
 *  invariant that should have made it a no-op rather than visible corruption,
 *  and it still covers the case that fix cannot: a snapshot landing between a
 *  client's room_state and its own snapshot fetch, leaving it restoring
 *  structure one boundary newer than the server filtered against. */
function insertAt(state: LayerState, items: LayerState['items'], rootOrder: string[],
  id: string, parentId: string | null, index: number): LayerState {
  const strip = (ids: string[]): string[] => ids.filter(existing => existing !== id)
  const cleanedItems = Object.fromEntries(Object.entries(items).map(([key, item]) =>
    isFolder(item) && item.children.includes(id)
      ? [key, { ...item, children: strip(item.children) }]
      : [key, item]))
  const cleanedRoot = strip(rootOrder)

  if (parentId) {
    const folder = cleanedItems[parentId]
    if (folder && isFolder(folder)) {
      const children = [...folder.children]
      children.splice(clampIndex(index, children.length), 0, id)
      return { ...state, items: { ...cleanedItems, [parentId]: { ...folder, children } }, rootOrder: cleanedRoot }
    }
    // target folder vanished from history — fall back to root top
    return { ...state, items: cleanedItems, rootOrder: [id, ...cleanedRoot] }
  }
  const order = [...cleanedRoot]
  const bg = order.indexOf(BACKGROUND_LAYER_ID)
  const at = clampIndex(index, order.length)
  order.splice(bg >= 0 ? Math.min(at, bg) : at, 0, id)
  return { ...state, items: cleanedItems, rootOrder: order }
}

/** Applies one edit to several items at once, returning the *same* state
 *  object when nothing matched — replay runs on every operation of every join,
 *  and callers upstream (overlayLocalFields, React memoization) compare by
 *  reference. */
function patchItems(
  state: LayerState,
  ids: readonly string[],
  edit: (item: LayerItem) => LayerItem,
): LayerState {
  const items = { ...state.items }
  let changed = false
  for (const id of ids) {
    const item = items[id]
    if (!item) continue
    items[id] = edit(item)
    changed = true
  }
  return changed ? { ...state, items } : state
}

/** Detaches ids from wherever they sit — `rootOrder` and every folder's
 *  `children` — without placing them anywhere. Their own subtrees are
 *  untouched: a folder's contents live in `items`, not in the list it was
 *  removed from, so a detached folder arrives at its destination whole. */
function detachAll(state: LayerState, ids: readonly string[]): LayerState {
  const gone = new Set(ids)
  const items: LayerState['items'] = {}
  for (const [id, item] of Object.entries(state.items)) {
    items[id] = isFolder(item) && item.children.some(c => gone.has(c))
      ? { ...item, children: item.children.filter(c => !gone.has(c)) }
      : item
  }
  return { ...state, items, rootOrder: state.rootOrder.filter(id => !gone.has(id)) }
}

/**
 * Relocates one item or a whole group to `(parentId, index)` — a group landing
 * as one contiguous run, in the order given (#413).
 *
 * The refusals are all-or-nothing on purpose. A group move that silently
 * dropped its illegal members would be worse than one that does nothing: the
 * user would see part of the selection move with no way to tell which rule
 * bit, and every other client folds the same partial result.
 */
function applyMove(state: LayerState, op: LayerMoveOperation): LayerState {
  const ids = operationLayerIds(op).filter(id => id !== BACKGROUND_LAYER_ID && state.items[id])
  if (ids.length === 0) return state

  // An id whose ancestor is also moving would be relocated twice — once
  // implicitly, riding inside its folder, and once explicitly, which lifts it
  // back out again. Normalising here rather than trusting the sender keeps
  // replay correct for any operation, however it was authored.
  const moving = new Set(ids)
  const roots = normalizeMoveSet(state, ids)

  if (op.parentId !== null) {
    const target = state.items[op.parentId]
    if (!target || !isFolder(target)) return state
    if (moving.has(op.parentId)) return state
    // (#410) Folders nest now, so "a folder can never become a folder's child"
    // is gone and exactly one structural refusal replaces it: a folder may not
    // move into its own descendant. Enforced *here*, in replay, and not only in
    // the panel's drag handler — every client folds every operation, so a loop
    // that slipped past a UI gate would arrive at all of them and send the
    // walks below into unbounded recursion simultaneously. The UI gate stops
    // the gesture; this stops the state.
    const targetAncestors = ancestorsOf(state, op.parentId)
    for (const id of roots) {
      const item = state.items[id]
      if (item && isFolder(item) && targetAncestors.includes(id)) return state
    }
  }

  // Detach everything *first*, then place. Doing both per item would let each
  // removal shift the indices of the movers still to come, and a scattered
  // selection would arrive interleaved with the rows it travelled past instead
  // of contiguous — which is the one thing this operation promises.
  let next = detachAll(state, roots)
  const folder = op.parentId ? next.items[op.parentId] : undefined
  const siblings = folder && isFolder(folder) ? folder.children : next.rootOrder
  const anchor = op.beforeId === null ? siblings.length : op.beforeId ? siblings.indexOf(op.beforeId) : -1
  const index = anchor < 0 ? op.index : anchor
  roots.forEach((id, i) => {
    // `insertAt` clamps, so an index past the end appends; the run stays
    // together either way.
    next = insertAt(next, next.items, next.rootOrder, id, op.parentId, index + i)
  })
  return next
}

/** Applies one operation's structural effect. Pixel-only operations (stroke,
 *  clear) and the meta-operations (revoke/undo/redo — they only flip *another*
 *  entry's state, see OperationLog) pass through unchanged. Local view fields
 *  (activeId, selectedIds, collapsed) are not touched — see
 *  overlayLocalFields. */
export function applyContentOp(state: LayerState, op: Operation): LayerState {
  switch (op.type) {
    case 'layer_add': {
      if (state.items[op.layerId]) return state
      const layer: RasterLayer = { kind: 'layer', id: op.layerId, name: op.name, opacity: 1, visible: true, locked: false,
        ...(op.textOnly === true && { textOnly: true }),
        ...(typeof op.maskFor === 'string' && op.maskFor !== BACKGROUND_LAYER_ID && { maskFor: op.maskFor }) }
      // Through insertAt rather than a plain prepend so a placement lands in
      // the same container-and-clamp rules layer_move already answers to —
      // including the one that matters most here, the background's reserved
      // bottom slot: "above the active layer" with the background active has
      // to mean above it, not below.
      return insertAt(state, { ...state.items, [op.layerId]: layer }, state.rootOrder,
        op.layerId, op.parentId ?? null, op.index ?? 0)
    }
    case 'folder_add': {
      if (state.items[op.layerId]) return state
      const folder: LayerFolder = { kind: 'folder', id: op.layerId, name: op.name, opacity: 1, visible: true, locked: false, collapsed: false, children: [] }
      // (#410) Placed by the same (container, index) pair as a layer now that
      // folders nest. A folder_add already in the log carries no parentId and
      // lands at root, exactly where it landed when it was recorded.
      return insertAt(state, { ...state.items, [op.layerId]: folder }, state.rootOrder,
        op.layerId, op.parentId ?? null, op.index ?? 0)
    }
    case 'layer_delete': {
      const ids = new Set(op.layerIds)
      ids.delete(BACKGROUND_LAYER_ID)
      const { items, rootOrder } = removeItems(state, ids)
      return { ...state, items, rootOrder }
    }
    case 'layer_move':
      return applyMove(state, op)
    // (#412) Both now carry a list. `operationLayerIds` reads the singular
    // `layerId` form too, which is what every pre-#412 room's log holds and
    // replays on every join.
    case 'layer_opacity':
      return patchItems(state, operationLayerIds(op), item => ({ ...item, opacity: op.opacity }))
    case 'layer_background_color':
      return { ...state, backgroundColor: op.color }
    case 'layer_visibility':
      return patchItems(state, operationLayerIds(op), item => ({ ...item, visible: op.visible }))
    case 'layer_owner_lock': {
      const item = state.items[op.layerId]
      if (!item) return state
      return { ...state, items: { ...state.items, [op.layerId]: { ...item, ownerLocked: op.locked } } }
    }
    // (#488) The shared lock. Folded here rather than patched locally, which is
    // the whole fix: what a reload rebuilds from the log is all a reload has.
    case 'layer_lock': {
      const item = state.items[op.layerId]
      if (!item) return state
      return { ...state, items: { ...state.items, [op.layerId]: { ...item, locked: op.locked } } }
    }
    case 'layer_style': {
      const item = state.items[op.layerId]
      if (!item || isFolder(item) || item.id === BACKGROUND_LAYER_ID) return state
      // The author raster already lives in the layer. History restores the editable metadata.
      if ('rasterize' in op) {
        if (op.rasterize !== true || (!item.placed && (!item.textOnly || !item.text))) return state
        const raster = { ...item, name: typeof op.name === 'string' && op.name.trim().slice(0, 100) || item.name }
        delete raster.placed
        delete raster.textOnly
        delete raster.text
        return { ...state, items: { ...state.items, [item.id]: raster } }
      }
      const patch = 'blendMode' in op
        ? LAYER_BLEND_MODES.includes(op.blendMode) && { blendMode: op.blendMode }
        : 'alphaLocked' in op
          ? typeof op.alphaLocked === 'boolean' && { alphaLocked: op.alphaLocked }
          : typeof op.clipped === 'boolean' && { clipped: op.clipped }
      return patch ? patchItems(state, [item.id], layer => ({ ...layer, ...patch })) : state
    }
    case 'layer_rename': {
      const item = state.items[op.layerId]
      if (!item) return state
      return { ...state, items: { ...state.items, [op.layerId]: { ...item, name: op.name } } }
    }
    case 'layer_merge': {
      const ids = new Set(op.sources.map(s => s.id))
      ids.delete(BACKGROUND_LAYER_ID)
      const { items, rootOrder } = removeItems(state, ids)
      const merged: RasterLayer = { kind: 'layer', id: op.layerId, name: op.name, opacity: 1, visible: true, locked: false }
      return insertAt(state, { ...items, [op.layerId]: merged }, rootOrder, op.layerId, op.parentId, op.index)
    }
    case 'layer_duplicate': {
      if (state.items[op.layerId]) return state
      // Opacity and visibility come from the operation, not from
      // `state.items[op.sourceId]`: the source may have changed either since,
      // or may not exist on this client at all (a duplicate is legal on a layer
      // whose own add this client is still catching up to). Reading them live
      // would make the same log produce different states on different clients,
      // which is the one thing replay may never do.
      //
      // `locked` is deliberately *not* copied. It is a claim on who may paint,
      // not an appearance — and a fresh copy nobody can draw on is a puzzle,
      // not a safeguard. Owner-lock likewise: `ownerLocked` is the room owner
      // reserving a specific layer, and the reservation does not extend to
      // whatever anyone copies out of it.
      const source = state.items[op.sourceId]
      const copy: RasterLayer = {
        ...(source?.kind === 'layer' && source.placed && { placed: source.placed }),
        kind: 'layer', id: op.layerId, name: op.name,
        ...(op.sourceBlendMode && { blendMode: op.sourceBlendMode }),
        ...(op.sourceAlphaLocked && { alphaLocked: true }),
        ...(op.sourceClipped && { clipped: true }),
        opacity: op.sourceOpacity, visible: op.sourceVisible, locked: false,
      }
      return insertAt(state, { ...state.items, [op.layerId]: copy }, state.rootOrder,
        op.layerId, op.parentId, op.index)
    }
    case 'layer_transform': {
      if (!op.sheet && !op.transforms.some(t => {
        const layer = state.items[t.layerId]
        return t.placed || (layer?.kind === 'layer' && layer.text)
      })) return state
      if (op.sheet && ![op.sheet.w, op.sheet.h].every(n => Number.isInteger(n) && n >= 100 && n <= 4096)) return state
      const items = { ...state.items }
      for (const { layerId, matrix, placed, resetPlacement } of op.transforms) {
        const item = items[layerId]
        if (item?.kind === 'layer' && placed && item.placed?.sourceId === placed.sourceId) items[layerId] = { ...item, placed }
        if (item?.kind === 'layer' && item.text) {
          const delta = toHomography(matrix)
          const next = item.text.matrix ? composeMatrix(delta, item.text.matrix) : delta
          items[layerId] = { ...item, text: { ...item.text, matrix: resetPlacement ? undefined : next } }
        }
      }
      return { ...state, items, sheet: op.sheet ?? state.sheet }
    }
    case 'image_import': {
      const item = state.items[op.layerId]
      if (op.placement && item?.kind === 'layer' && !item.textOnly && !item.maskFor) {
        const placed = { sourceId: op.id, width: op.width, height: op.height, matrix: op.placement }
        return { ...state, items: { ...state.items, [item.id]: { ...item, placed } } }
      }
      if (!op.text || item?.kind !== 'layer' || !item.textOnly) return state
      return { ...state, items: { ...state.items, [item.id]: { ...item, text: op.text } } }
    }
    case 'stroke':
    case 'layer_clear':
    // (#446) Pixel-only, like the four above — a selection never creates,
    // deletes, renames or reorders anything.
    case 'area_transform':
    case 'area_clear':
    case 'area_paste':
    case 'area_fill':
    // (#525) A shape paints pixels into an existing layer and touches no
    // structure, exactly like the four above.
    case 'shape':
    // (#574) So does a filter: it rewrites pixels of a layer that exists.
    case 'layer_filter':
    case 'operation_revoke':
    case 'operation_undo':
    case 'operation_redo':
    // (#508) Annotations change no layer, so they leave this projection
    // untouched — they have one of their own (lib/annotations/annotations.ts). Listed
    // rather than swept up by a `default`, because this switch being
    // exhaustive is what makes the compiler tell whoever adds the next
    // operation type that they have to decide this question too.
    case 'annotation_add':
    case 'annotation_update':
    case 'annotation_delete':
    // (#536) Drying the paper changes no layer and no pixel.
    case 'paper_dry':
      return state
  }
}

/** Rebuilds LayerState by replaying done operations over the room's base state. */
export function replayLayerState(base: LayerState, ops: Operation[]): LayerState {
  let state = base
  for (const op of ops) state = applyContentOp(state, op)
  return state
}

/** Drops references to items that no longer exist after replay/delete. */
export function sanitizeSelection(state: LayerState): LayerState {
  const selectedIds = state.selectedIds.filter(id => state.items[id])
  let activeId = state.activeId
  if (!state.items[activeId]) {
    activeId = state.rootOrder.find(id => id !== BACKGROUND_LAYER_ID) ?? BACKGROUND_LAYER_ID
  }
  if (activeId === state.activeId && selectedIds.length === state.selectedIds.length) return state
  return { ...state, activeId, selectedIds }
}

/** Carries per-user view state (selection, collapsed folders) from the current
 *  state onto a freshly replayed one — those fields live outside the shared
 *  operation log.
 *
 *  (#488) The lock used to be carried here, and that was the bug: a field
 *  outside the log cannot survive a reload, because a reload has no "current"
 *  to carry anything from. Both locks are operations now, so both arrive with
 *  the replay and neither may be overwritten from local state. */
export function overlayLocalFields(derived: LayerState, current: LayerState): LayerState {
  const items: LayerState['items'] = {}
  for (const [id, item] of Object.entries(derived.items)) {
    const cur = current.items[id]
    if (cur && isFolder(item) && isFolder(cur)) {
      items[id] = { ...item, collapsed: cur.collapsed }
    } else {
      items[id] = item
    }
  }
  return sanitizeSelection({ ...derived, items, activeId: current.activeId, selectedIds: current.selectedIds })
}

/** Removes the given ids everywhere: from the items map, from rootOrder and
 *  from every folder's children. */
export function removeItems(
  state: LayerState,
  removed: ReadonlySet<string>,
): Pick<LayerState, 'items' | 'rootOrder'> {
  const ids = new Set(removed)
  for (const [mask, target] of maskTargets(state)) if (removed.has(target)) ids.add(mask)
  const items: LayerState['items'] = {}
  for (const [id, item] of Object.entries(state.items)) {
    if (ids.has(id)) continue
    items[id] = isFolder(item) && item.children.some(c => ids.has(c))
      ? { ...item, children: item.children.filter(c => !ids.has(c)) }
      : item
  }
  return { items, rootOrder: state.rootOrder.filter(id => !ids.has(id)) }
}
