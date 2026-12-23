import { expect, it, vi } from 'vitest'
import { createTestEngine, simulateStroke, simulateStrokeStart, simulateStrokeMove, simulateStrokeEnd, makeLayerAdd, makeStroke, dab } from './testing/engineTestUtils'

it('shows foreign pencil packets without draining a pending solver or claiming ink early', async () => {
  const { engine } = createTestEngine({}, { width: 64, height: 64 })
  await engine.paperReady(); engine.initLayer('L'); engine['_wcAsyncFinish'] = true
  const frames = new Map<number, () => void>(); let next = 0
  engine['_wcCanonical']['ctx'].schedule = callback => { frames.set(++next, callback); return next }
  engine['_wcCanonical']['ctx'].unschedule = handle => { frames.delete(handle) }
  engine['_wcCanonical'].enqueue({ execute: function* () { yield 0 }, cancel: () => {} })
  const complete = vi.spyOn(engine as unknown as { _completeSettle(): void }, '_completeSettle').mockImplementation(() => { throw new Error('input drained solver') })
  const packet = { strokeId: 'peer-pencil', layerId: 'L', packetSeq: 0, tool: 'pencil' as const, preset: 'HB', color: [0, 0, 0] as [number, number, number], dabs: [dab(16, 20), dab(32, 20)] }
  try {
    engine.appendPeerLiveDabs('peer', packet)
    expect(complete).not.toHaveBeenCalled(); expect(engine['_peerLiveStrokes'].size).toBe(0)
    expect([...engine['_wcAsyncPeerStreams'].values()][0].buf!.readPixels().some(v => v > 0)).toBe(true)
    engine.endPeerLiveStroke('peer', packet.strokeId)
    for (let tick = 0; tick < 100 && engine['_wcCanonical'].pending; tick++) {
      const frame = frames.entries().next().value
      if (frame) { frames.delete(frame[0]); frame[1]() }
    }
    expect(engine['_wcAsyncError']).toBeNull(); expect(engine['_wcAsyncPeerStreams'].size).toBe(0)
    expect([...engine['_peerLiveStrokes'].values()][0]).toMatchObject({ paintedTotal: 2, ended: true })
    expect(complete).not.toHaveBeenCalled()
  } finally { complete.mockRestore(); engine.destroy() }
})

it('fences GPU units and stops when a continuation starts a solver', async () => {
  const { engine } = createTestEngine({}, { width: 64, height: 64 })
  await engine.paperReady()
  const fence = vi.spyOn(engine['gl'], 'finish'); let steps = 0; let solving = false
  const settle = vi.spyOn(engine, '_settle' as never, 'get').mockImplementation(() => solving ? {} as never : null as never)
  function* work(): Generator<number, void, void> {
    steps++; yield 1
    steps++; solving = true; yield 1
    steps++; yield 1
  }
  try {
    engine['_sliceLimits'].budgetMs = 1000
    engine['_advanceAsyncCanonical'](work(), () => true)
    expect(steps).toBe(2); expect(fence).toHaveBeenCalledTimes(2)
  } finally { settle.mockRestore(); fence.mockRestore(); engine.destroy() }
})

it('forgets queued foreign pencil previews on loss without deleting stale GPU handles', async () => {
  const { engine } = createTestEngine({}, { width: 64, height: 64 })
  await engine.paperReady(); engine.initLayer('L'); engine['_wcAsyncFinish'] = true
  engine['_wcCanonical']['ctx'].schedule = () => 1
  engine['_wcCanonical']['ctx'].unschedule = () => {}
  engine['_wcCanonical'].enqueue({ execute: function* () { yield 0 }, cancel: () => {} })
  try {
    engine.appendPeerLiveDabs('peer', { strokeId: 'p', layerId: 'L', packetSeq: 0, tool: 'pencil', preset: 'HB', color: [0, 0, 0], dabs: [dab(16, 20)] })
    expect(engine['_wcAsyncPeerStreams'].size).toBe(1)
    const remove = vi.spyOn(engine['gl'], 'deleteTexture'), draw = vi.spyOn(engine['gl'], 'drawArrays')
    engine['_handleContextLost'](new Event('webglcontextlost', { cancelable: true }))
    expect(engine['_wcAsyncPeerStreams'].size).toBe(0)
    expect(engine['_peerLiveStrokes'].size).toBe(0)
    expect(remove).not.toHaveBeenCalled(); expect(draw).not.toHaveBeenCalled()
    remove.mockRestore(); draw.mockRestore()
  } finally { engine.destroy() }
})

it('keeps unknown and gapped peer streams CPU-only while canonical solver is pending', async () => {
  const { engine } = createTestEngine({}, { width: 64, height: 64 })
  await engine.paperReady(); engine.initLayer('L'); engine['_wcAsyncFinish'] = true
  engine['_wcCanonical']['ctx'].schedule = () => 1
  engine['_wcCanonical']['ctx'].unschedule = () => {}
  const settle = vi.spyOn(engine, '_settle' as never, 'get').mockReturnValue({} as never)
  const complete = vi.spyOn(engine as unknown as { _completeSettle(): void }, '_completeSettle').mockImplementation(() => { throw Error('unexpected drain') })
  const packet = { strokeId: 'gap', layerId: 'L', packetSeq: 5, tool: 'pencil' as const, preset: 'HB', color: [0, 0, 0] as [number, number, number], dabs: [dab(16, 20)] }
  try {
    engine.appendPeerLiveDabs('peer', packet)
    engine.appendPeerLiveDabs('peer', { ...packet, packetSeq: 6 })
    expect(complete).not.toHaveBeenCalled()
    expect([...engine['_peerLiveStrokes'].values()][0]).toMatchObject({ desynced: true, paintedTotal: 0 })
    engine.appendPeerLiveDabs('peer', { ...packet, strokeId: 'next', packetSeq: 0 })
    engine.appendPeerLiveDabs('peer', { ...packet, strokeId: 'next', packetSeq: 2 })
    const cancelled = [...engine['_wcAsyncPeerStreams'].values()][0]
    expect(cancelled.cancelled).toBe(true); expect(cancelled.buf).toBeNull()
    engine.appendPeerLiveDabs('peer', { ...packet, strokeId: 'next', packetSeq: 1 })
    expect(complete).not.toHaveBeenCalled()
    settle.mockRestore()
    engine.resetPeerLiveStrokes()
    engine.appendPeerLiveDabs('peer', { ...packet, strokeId: 'fresh', packetSeq: 0 })
    expect([...engine['_wcAsyncPeerStreams'].values()][0]).toMatchObject({ strokeId: 'fresh', cancelled: false, nextPacketSeq: 1 })
  } finally { settle.mockRestore(); complete.mockRestore(); engine.destroy() }
})

it('retains accepted other-tool journal on loss and drops only its transient handles', async () => {
  const local = vi.fn()
  const { engine } = createTestEngine({ userId: 'owner', onLocalOperation: local }, { width: 64, height: 64 })
  await engine.paperReady(); engine.initLayer('L'); engine.setActiveLayer('L')
  engine.setTool('pencil'); engine.setPencil('HB'); engine['_wcAsyncFinish'] = true
  engine['_wcCanonical']['ctx'].schedule = () => 1
  engine['_wcCanonical']['ctx'].unschedule = () => {}
  const draw = vi.spyOn(engine['gl'], 'drawArrays'), remove = vi.spyOn(engine['gl'], 'deleteTexture')
  try {
    simulateStroke(engine, [{ x: 12, y: 20 }, { x: 36, y: 20 }])
    expect(local).toHaveBeenCalledTimes(1)
    const id = local.mock.calls[0][0].id
    draw.mockClear(); remove.mockClear()
    engine['_handleContextLost'](new Event('webglcontextlost', { cancelable: true }))
    expect(engine['_log'].entries.some(e => e.op.id === id)).toBe(true)
    expect(engine['_wcAsyncLocalTools'].size).toBe(0)
    expect(draw).not.toHaveBeenCalled(); expect(remove).not.toHaveBeenCalled()
  } finally { draw.mockRestore(); remove.mockRestore(); engine.destroy() }
})

it('limits other-tool preview allocation without losing logical input or forcing canonical work', async () => {
  const local = vi.fn()
  const { engine } = createTestEngine({ onLocalOperation: local }, { width: 64, height: 64 })
  await engine.paperReady(); engine.initLayer('L'); engine.setActiveLayer('L')
  engine.setTool('pencil'); engine.setPencil('HB'); engine['_wcAsyncFinish'] = true
  engine['_wcCanonical']['ctx'].schedule = () => 1
  engine['_wcCanonical']['ctx'].unschedule = () => {}
  const complete = vi.spyOn(engine as unknown as { _completeSettle(): void }, '_completeSettle')
  try {
    simulateStrokeStart(engine, 16, 20)
    const id = engine['_wcAsyncLocalStroke']!, layer = engine['_wcAsyncLocalTools'].get(id)!.layers.get('L')!
    const count = layer.copied.size
    expect(engine['_resolveAsyncLocalTargets'](id, 'L', layer.buffer, { minX: 0, minY: 0, maxX: 100000, maxY: 1000 })).toEqual([])
    expect(layer.copied.size).toBe(count)
    simulateStrokeMove(engine, 32, 20); simulateStrokeEnd(engine, 40, 20)
    expect(local).toHaveBeenCalledTimes(1)
    expect(engine['_log'].entries.some(e => e.op.id === local.mock.calls[0][0].id)).toBe(true)
    expect(complete).not.toHaveBeenCalled()
  } finally { complete.mockRestore(); engine.destroy() }
})

it('keeps both local pencil previews when two strokes wait behind older canonical work', async () => {
  const { engine } = createTestEngine({}, { width: 64, height: 64 })
  await engine.paperReady(); engine.initLayer('L'); engine.setActiveLayer('L')
  engine.setTool('pencil'); engine.setPencil('HB'); engine.setSize(8); engine['_wcAsyncFinish'] = true
  engine['_wcCanonical']['ctx'].schedule = () => 1
  engine['_wcCanonical']['ctx'].unschedule = () => {}
  try {
    simulateStroke(engine, [{ x: 12, y: 16 }, { x: 40, y: 16 }])
    const first = engine['_asyncLocalPreviewTiles']().get('L')![0].buffer.readPixels()
    simulateStroke(engine, [{ x: 12, y: 44 }, { x: 40, y: 44 }])
    const second = engine['_asyncLocalPreviewTiles']().get('L')![0].buffer.readPixels()
    expect(engine['_wcAsyncLocalTools'].size).toBe(2)
    let retained = 0, added = 0
    for (let i = 3; i < first.length; i += 4) {
      if (first[i]) { expect(second[i]).toBeGreaterThanOrEqual(first[i]); retained++ }
      if (!first[i] && second[i]) added++
    }
    expect(retained).toBeGreaterThan(0); expect(added).toBeGreaterThan(0)
  } finally { engine.destroy() }
})


it('retains an earlier preview tile when the next waiting local stroke paints a different tile', async () => {
  const { engine } = createTestEngine({ infinite: true }, { width: 64, height: 64 })
  await engine.paperReady(); engine.initLayer('L'); engine.setActiveLayer('L')
  engine.setTool('pencil'); engine.setPencil('HB'); engine.setSize(8); engine['_wcAsyncFinish'] = true
  engine['_wcCanonical']['ctx'].schedule = () => 1
  engine['_wcCanonical']['ctx'].unschedule = () => {}
  try {
    simulateStroke(engine, [{ x: 12, y: 16 }, { x: 40, y: 16 }])
    const first = engine['_asyncLocalPreviewTiles']().get('L')![0]
    const width = engine['_tileSize']().w
    simulateStroke(engine, [{ x: width + 12, y: 44 }, { x: width + 40, y: 44 }])
    const tiles = engine['_asyncLocalPreviewTiles']().get('L')!
    expect(tiles.some(t => t.buffer === first.buffer)).toBe(true)
    expect(new Set(tiles.map(t => t.originX)).size).toBeGreaterThan(1)
  } finally { engine.destroy() }
})

it('notifies a derived Room state only after deferred remote add and undo enter the log', async () => {
  let engine: ReturnType<typeof createTestEngine>['engine']
  const applied: Array<{ id: string; state: string | undefined }> = []
  const local = vi.fn()
  ;({ engine } = createTestEngine({ userId: 'reader', onLocalOperation: local, onQueuedOperationApplied: op => applied.push({ id: op.id, state: engine['_log'].entries.find(e => e.op.id === 'queued-add')?.state }) }, { width: 64, height: 64 }))
  await engine.paperReady(); engine.initLayer('L'); engine['_wcAsyncFinish'] = true
  engine['_wcCanonical']['ctx'].schedule = () => 1
  engine['_wcCanonical']['ctx'].unschedule = () => {}
  engine['_wcCanonical'].enqueue({ execute: function* () {}, cancel: () => {} })
  try {
    const add = { ...makeLayerAdd('author', 'Q'), id: 'queued-add', seq: 1 }
    engine.appendOperation(add, 'remote')
    engine.appendOperation({ id: 'queued-undo', userId: 'author', type: 'operation_undo', targetOpId: add.id, timestamp: Date.now(), seq: 2 }, 'remote')
    expect(applied).toEqual([])
    expect(engine['_log'].entries.some(e => e.op.id === add.id)).toBe(false)
    engine['_wcCanonical'].cancel(false)
    engine['_flushOpQueue']()
    expect(applied).toEqual([{ id: 'queued-add', state: 'done' }, { id: 'queued-undo', state: 'undone' }])
    expect(local).not.toHaveBeenCalled()
    expect(engine['_layers'].has('Q')).toBe(false)
  } finally { engine.destroy() }
})


it('refuses snapshot publication between pending canonical requests even without a settle', async () => {
  const { engine } = createTestEngine({}, { width: 64, height: 64 })
  await engine.paperReady(); engine.initLayer('L'); engine['_wcAsyncFinish'] = true
  engine['_wcCanonical']['ctx'].schedule = () => 1
  engine['_wcCanonical']['ctx'].unschedule = () => {}
  try {
    expect(engine['_snapshotQuiet']('L')).toBe(true)
    engine['_wcCanonical'].enqueue({ execute: function* () {}, cancel: () => {} })
    expect(engine['_settle']).toBeNull()
    expect(engine['_snapshotQuiet']('L')).toBe(false)
    engine['_wcCanonical'].cancel(false)
    expect(engine['_snapshotQuiet']('L')).toBe(true)
    engine['_wcAsyncOwners'].set({} as never, 1)
    expect(engine['_snapshotQuiet']('L')).toBe(false)
    engine['_wcAsyncOwners'].clear()
    expect(engine['_snapshotQuiet']('L')).toBe(true)
  } finally { engine.destroy() }
})

it('keeps an ACKed local tool dirty and unbakeable until its queued canonical pixels commit', async () => {
  const local = vi.fn()
  const { engine } = createTestEngine({ userId: 'owner', onLocalOperation: local }, { width: 64, height: 64 })
  await engine.paperReady(); engine.initLayer('L'); engine.setActiveLayer('L')
  engine.setTool('pencil'); engine.setPencil('HB'); engine['_wcAsyncFinish'] = true
  const frames = new Map<number, () => void>(); let n = 0
  engine['_wcCanonical']['ctx'].schedule = cb => { frames.set(++n, cb); return n }
  engine['_wcCanonical']['ctx'].unschedule = id => { frames.delete(id) }
  try {
    simulateStroke(engine, [{ x: 12, y: 20 }, { x: 36, y: 20 }])
    const op = local.mock.calls[0][0]
    engine.confirmOperation(op.id, 1)
    engine['_snapshots'].markDirty('L')
    expect(engine.isLayerDirty('L')).toBe(true)
    expect(engine.bakeNetworkSnapshot('L')).toBeNull()
    expect(engine.isLayerDirty('L')).toBe(true)
    for (let i = 0; i < 100 && engine['_wcCanonical'].pending; i++) {
      const frame = frames.entries().next().value
      if (frame) { frames.delete(frame[0]); frame[1]() }
    }
    expect(engine['_wcAsyncLocalTools'].size).toBe(0)
    expect(engine.bakeNetworkSnapshot('L')).not.toBeNull()
  } finally { engine.destroy() }
})

it('abandons partial checkpoint readback if new canonical work starts between tiles', async () => {
  const { engine } = createTestEngine({ infinite: true }, { width: 64, height: 64 })
  await engine.paperReady(); engine.initLayer('L')
  const width = engine['_tileSize']().w
  engine.appendOperation(makeStroke('author', 'L', [dab(16, 20), dab(width + 16, 20)]), 'remote')
  expect(engine['_layers'].get('L')!.allResident().length).toBeGreaterThan(1)
  engine['_wcAsyncFinish'] = true
  engine['_wcCanonical']['ctx'].schedule = () => 1
  engine['_wcCanonical']['ctx'].unschedule = () => {}
  const add = vi.spyOn(engine['_checkpoints'], 'add')
  vi.useFakeTimers(); vi.stubGlobal('document', {})
  try {
    engine['_takeCheckpoint']('L')
    expect(add).not.toHaveBeenCalled()
    engine['_wcCanonical'].enqueue({ execute: function* () {}, cancel: () => {} })
    vi.advanceTimersByTime(32)
    expect(add).not.toHaveBeenCalled()
    engine['_wcCanonical'].cancel(false)
    engine['_takeCheckpoint']('L')
    vi.advanceTimersByTime(64)
    expect(add).toHaveBeenCalledOnce()
  } finally { add.mockRestore(); vi.unstubAllGlobals(); vi.useRealTimers(); engine.destroy() }
})

it('recovers accepted queued pencil pixels after unrelated local history cancellation', async () => {
  const { engine } = createTestEngine({ userId: 'author' }, { width: 64, height: 64 })
  await engine.paperReady(); engine.initLayer('L'); engine.setActiveLayer('L')
  engine.setTool('pencil'); engine.setPencil('HB'); engine['_wcAsyncFinish'] = true
  engine['_wcCanonical']['ctx'].schedule = () => 1
  engine['_wcCanonical']['ctx'].unschedule = () => {}
  try {
    simulateStroke(engine, [{ x: 12, y: 20 }, { x: 36, y: 20 }])
    engine.appendOperation(makeLayerAdd('author', 'Q'))
    engine.undo()
    expect(engine['_wcAsyncLocalTools'].size).toBe(0)
    expect(engine['_wcCanonical'].pending).toBe(false)
    expect(engine['_log'].entries.filter(e => e.op.type === 'stroke' && e.state === 'done')).toHaveLength(1)
    expect(engine['_layers'].get('L')!.allResident()[0].buffer.readPixels().some((v, i) => i % 4 === 3 && v > 0)).toBe(true)
  } finally { engine.destroy() }
})

it('closes only the cancelled local preview stream once without losing accepted operations', async () => {
  const ended = vi.fn()
  const { engine } = createTestEngine({ userId: 'author', onLiveStrokeEnd: ended }, { width: 64, height: 64 })
  await engine.paperReady(); engine.initLayer('L'); engine.setActiveLayer('L')
  engine.setTool('pencil'); engine.setPencil('HB'); engine['_wcAsyncFinish'] = true
  engine['_wcCanonical']['ctx'].schedule = () => 1
  engine['_wcCanonical']['ctx'].unschedule = () => {}
  try {
    simulateStroke(engine, [{ x: 12, y: 20 }, { x: 36, y: 20 }])
    const accepted = engine.getOperations().map(op => op.id)
    ended.mockClear()
    engine['_wcAsyncLocalStroke'] = 'unrecorded-tail'
    engine['_strokeId'] = 'unrecorded-tail'
    engine['_strokeLayerId'] = 'L'
    engine['_clearAsyncPresentations'](false)
    engine['_clearAsyncPresentations'](false)
    expect(ended.mock.calls).toEqual([['unrecorded-tail', true]])
    expect(engine.getOperations().map(op => op.id)).toEqual(accepted)
    expect(engine['_strokeId']).toBeNull()
  } finally { engine.destroy() }
})

it('repairs only cancelled uncommitted live tail and retains the accepted chunk', async () => {
  const { engine } = createTestEngine({ userId: 'reader' }, { width: 64, height: 64 })
  const { engine: fresh } = createTestEngine({ userId: 'fresh' }, { width: 64, height: 64 })
  await Promise.all([engine.paperReady(), fresh.paperReady()])
  for (const e of [engine, fresh]) { e.initLayer('L'); e.setActiveLayer('L') }
  const prefix = [dab(12, 20, { size: 8 })], tail = [dab(40, 20, { size: 8 })]
  const op = makeStroke('peer', 'L', prefix, { strokeId: 'accepted-prefix' })
  const packet = (dabs: typeof prefix, packetSeq: number) => ({ strokeId: 'accepted-prefix', layerId: 'L', tool: 'pencil' as const, preset: 'HB', color: op.color, dabs, packetSeq })
  try {
    engine.appendPeerLiveDabs('peer', packet(prefix, 0))
    engine.appendOperation(op, 'remote'); fresh.appendOperation(op, 'remote')
    engine.appendPeerLiveDabs('peer', packet(tail, 1))
    expect(engine.endPeerLiveStroke('other-peer', 'accepted-prefix', true)).toBe(0)
    expect(engine['_peerLiveStrokes'].size).toBe(1)
    expect(engine.endPeerLiveStroke('peer', 'accepted-prefix', true)).toBe(1)
    expect(engine['_peerLiveStrokes'].size).toBe(0)
    expect(engine['_log'].entries.find(e => e.op.id === op.id)?.state).toBe('done')
    expect(engine['_layers'].get('L')!.allResident()[0].buffer.readPixels()).toEqual(fresh['_layers'].get('L')!.allResident()[0].buffer.readPixels())
    expect(engine.endPeerLiveStroke('peer', 'accepted-prefix', true)).toBe(0)
    // Delayed/duplicate ephemeral packets cannot resurrect the cancelled tail.
    engine.appendPeerLiveDabs('peer', packet(tail, 2))
    expect(engine['_peerLiveStrokes'].size).toBe(0)
    expect(engine['_layers'].get('L')!.allResident()[0].buffer.readPixels()).toEqual(fresh['_layers'].get('L')!.allResident()[0].buffer.readPixels())
    // An already accepted operation may arrive after cancellation; the log
    // wins and it must paint once, without a vanished live claim skipping it.
    const late = makeStroke('peer', 'L', tail, { strokeId: 'accepted-prefix' })
    engine.appendOperation(late, 'remote'); fresh.appendOperation(late, 'remote')
    expect(engine['_log'].entries.find(e => e.op.id === late.id)?.state).toBe('done')
    expect(engine['_layers'].get('L')!.allResident()[0].buffer.readPixels()).toEqual(fresh['_layers'].get('L')!.allResident()[0].buffer.readPixels())
  } finally { engine.destroy(); fresh.destroy() }
})

it('keeps ordinary ended live claims until the following confirmed operation arrives', async () => {
  const { engine } = createTestEngine({}, { width: 64, height: 64 })
  const { engine: fresh } = createTestEngine({}, { width: 64, height: 64 })
  await Promise.all([engine.paperReady(), fresh.paperReady()])
  for (const e of [engine, fresh]) e.initLayer('L')
  const points = [dab(12, 20, { size: 8 }), dab(28, 20, { size: 8 })]
  const op = makeStroke('peer', 'L', points, { strokeId: 'normal-end' })
  try {
    engine.appendPeerLiveDabs('peer', { strokeId: 'normal-end', layerId: 'L', tool: 'pencil', preset: 'HB', color: op.color, dabs: points, packetSeq: 0 })
    expect(engine.endPeerLiveStroke('peer', 'normal-end')).toBe(2)
    expect(engine['_peerLiveStrokes'].size).toBe(1)
    expect(engine['_cancelledPeerLayers'].size).toBe(0)
    engine.appendOperation(op, 'remote'); fresh.appendOperation(op, 'remote')
    expect(engine['_layers'].get('L')!.allResident()[0].buffer.readPixels()).toEqual(fresh['_layers'].get('L')!.allResident()[0].buffer.readPixels())
  } finally { engine.destroy(); fresh.destroy() }
})

it('defers cancelled-tail recovery behind canonical ownership and an unrelated local pen', async () => {
  const { engine } = createTestEngine({}, { width: 64, height: 64 })
  await engine.paperReady(); engine.initLayer('L'); engine.initLayer('Q')
  const rebuild = vi.spyOn(engine as unknown as { _rebuildLayerOrDefer(id: string): void }, '_rebuildLayerOrDefer')
  engine['_wcAsyncFinish'] = true
  engine['_wcCanonical']['ctx'].schedule = () => 1
  engine['_wcCanonical']['ctx'].unschedule = () => {}
  try {
    engine.appendPeerLiveDabs('peer', { strokeId: 'tail', layerId: 'L', tool: 'pencil', preset: 'HB', color: [.1,.1,.1], dabs: [dab(20, 20, { size: 8 })], packetSeq: 0 })
    engine['_wcCanonical'].enqueue({ execute: function* () {}, cancel: () => {} })
    engine['_strokeLayerId'] = 'Q'
    engine.endPeerLiveStroke('peer', 'tail', true)
    expect(rebuild).not.toHaveBeenCalled()
    expect(engine['_wcCanonical'].pending).toBe(true)
    expect(engine['_strokeLayerId']).toBe('Q')
    expect(engine['_unsettledLayers'].has('L')).toBe(true)
    engine['_wcCanonical'].cancel(false); engine['_settleLayers']()
    expect(rebuild).not.toHaveBeenCalled()
    engine['_strokeLayerId'] = null; engine['_settleLayers']()
    expect(rebuild).toHaveBeenCalledWith('L')
  } finally { rebuild.mockRestore(); engine.destroy() }
})

it('bounds cancelled-stream tombstones and resets them at a peer scene reset', async () => {
  const { engine } = createTestEngine({}, { width: 64, height: 64 })
  await engine.paperReady(); engine.initLayer('L')
  try {
    for (let i = 0; i < 80; i++) engine.endPeerLiveStroke('peer', `cancel-${i}`, true)
    expect(engine['_cancelledPeerStreams'].size).toBe(64)
    engine.resetPeerLiveStrokes()
    expect(engine['_cancelledPeerStreams'].size).toBe(0)
  } finally { engine.destroy() }
})

it('retires cancelled-layer repair provenance on clear, completed replay and layer replacement', async () => {
  const { engine } = createTestEngine({}, { width: 64, height: 64 })
  await engine.paperReady(); engine.initLayer('L')
  try {
    engine['_cancelledPeerLayers'].add('L')
    engine.appendOperation({ id: 'clear-cancelled', type: 'layer_clear', userId: 'peer', layerId: 'L', timestamp: Date.now() }, 'remote')
    expect(engine['_cancelledPeerLayers'].has('L')).toBe(false)
    engine['_cancelledPeerLayers'].add('L')
    engine['_noteReplayedOrder']('L', [])
    expect(engine['_cancelledPeerLayers'].has('L')).toBe(false)
    engine['_cancelledPeerLayers'].add('L')
    engine['_destroyBuffer']('L'); engine.initLayer('L')
    expect(engine['_cancelledPeerLayers'].has('L')).toBe(false)
  } finally { engine.destroy() }
})
