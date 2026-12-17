import { afterEach, expect, it, vi } from 'vitest'
import { createTestEngine, dab, makeLayerAdd, makeStroke, pointerSample } from './testing/engineTestUtils'
import { RibbonStrokeScratch } from './src/buffers/RibbonStrokeScratch'
import { AccumulationBuffer } from './src/buffers/AccumulationBuffer'
import { ribbonProfileFor } from './src/dabs/ribbonProfile'
import { presetForTool } from './src/presets/resolvePreset'
import { DIGITAL_BRUSHES, digitalBrushPreset } from './src/presets/digitalBrushPresets'
import { installBrushLibrary } from './src/presets/importedBrushes'

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

function suspendedHalfResolution() {
  vi.useFakeTimers()
  const { engine, canvas } = createTestEngine({ paper: 'flat', pageWidth: 2048, pageHeight: 2048 }, { width: 64, height: 64 })
  engine.appendOperation(makeLayerAdd('author', 'L'), 'remote')
  const pool = engine['_ribbonScratchPool'], target = engine['_layers'].get('L')!
  const tile = pool.acquire(2048, 2048), scratch = new RibbonStrokeScratch(pool, true, true)
  scratch.getOrCreate(tile)
  scratch.diffusePending = true
  const bounds = { minX: 100, minY: 100, maxX: 1500, maxY: 1500 }
  vi.spyOn(engine as unknown as { _resolveWithinSheet: typeof engine['_resolveWithinSheet'] }, '_resolveWithinSheet').mockReturnValue([{ buffer: tile, originX: 0, originY: 0, contentRect: null }])
  scratch.noteFinish({ target, preset: presetForTool('watercolor', 'normal:100:100:PB29:round'), profile: ribbonProfileFor('watercolor', 'normal:100:100:PB29:round'), color: [0.3, 0.2, 0.7], opacity: 1, bounds, fieldSeed: [0, 0], landedWet: 0, wetPeak: 0, radiusPx: 80, dwellMs: 0 })
  const acquire = vi.spyOn(pool, 'acquire'), released = vi.spyOn(pool, 'release')
  engine['_finishRibbonStroke'](scratch, false, false, true)
  const resident = new Set(Object.values(scratch.peek(tile)!))
  const returned = new Set(released.mock.calls.map(([buffer]) => buffer))
  const inputs = [...new Set(acquire.mock.results.map(result => result.value))].filter(buffer => !resident.has(buffer) && !returned.has(buffer))
  acquire.mockRestore(); released.mockRestore()
  expect(inputs.length).toBeGreaterThanOrEqual(3) // S2 a0/ca0 plus full-resolution captured ink.
  expect(engine['_settleQueue'].current).not.toBeNull()
  return { engine, canvas, pool, tile, scratch, inputs }
}

it('cancels an actual half-resolution solver without landing and returns each captured input once', () => {
  const { engine, pool, tile, scratch, inputs } = suspendedHalfResolution()
  const releases = vi.spyOn(pool, 'release'), draws = vi.spyOn(engine['_watercolorPasses'], 'fieldOp')
  const destroys = inputs.map(b => vi.spyOn(b, 'destroy'))
  const abort = engine['_settleQueue'].current!.lifecycle!.abort
  engine['_cancelSettle']()
  engine['_cancelSettle']()
  abort() // Repeated cleanup cannot enqueue the same buffer twice.
  expect(draws).not.toHaveBeenCalled() // Abort is cleanup, never finish/copy-back.
  for (const input of inputs) expect(releases.mock.calls.filter(([b]) => b === input)).toHaveLength(1)
  expect(engine['_settlePlan']['_ownedInputs'].size).toBe(0)
  scratch.destroy(); pool.release(tile); engine.destroy()
  for (const destroyed of destroys) expect(destroyed).toHaveBeenCalledOnce()
})

it('forgets captured inputs before context-loss cancellation so dead names never re-enter the pool', () => {
  const { engine, pool, scratch, inputs } = suspendedHalfResolution()
  const release = vi.spyOn(pool, 'release'), destroy = inputs.map(b => vi.spyOn(b, 'destroy'))
  const gl = engine['gl'], bind = vi.spyOn(gl, 'bindFramebuffer'), draw = vi.spyOn(gl, 'drawArrays'), del = vi.spyOn(gl, 'deleteTexture')
  engine['_handleContextLost'](new Event('webglcontextlost', { cancelable: true }))
  engine['_cancelSettle']()
  expect(engine['_settleQueue'].current).toBeNull()
  expect(engine['_settlePlan']['_ownedInputs'].size).toBe(0)
  for (const input of inputs) expect(release.mock.calls.filter(([b]) => b === input)).toHaveLength(0)
  for (const d of destroy) expect(d).not.toHaveBeenCalled()
  expect(bind).not.toHaveBeenCalled(); expect(draw).not.toHaveBeenCalled(); expect(del).not.toHaveBeenCalled()
  scratch.forget(); pool.forget()
  // Match restore's forget-before-replacement: no dead buffers retained.
  expect(pool.bytes).toEqual({ live: 0, free: 0 })
  engine.destroy()
})

it('healthy engine teardown cancels a still-running solver and destroys its checked-out inputs', () => {
  const { engine, pool, tile, scratch, inputs } = suspendedHalfResolution()
  const destroyed = inputs.map(b => vi.spyOn(b, 'destroy'))
  engine.destroy()
  for (const spy of destroyed) expect(spy).toHaveBeenCalledOnce()
  expect(engine['_settlePlan']['_ownedInputs'].size).toBe(0)
  // The synthetic tile/scratch is not in an engine wash cache.
  scratch.destroy(); tile.destroy(); pool.destroy()
})

it('keeps clear stamped water without settling until pigment enters the wash', () => {
  vi.useFakeTimers()
  const { engine } = createTestEngine({ paper: 'flat', pageWidth: 1024, pageHeight: 1024 }, { width: 64, height: 64 })
  const bounds = { minX: 400, minY: 400, maxX: 480, maxY: 480 }
  engine.appendOperation(makeLayerAdd('author', 'L'), 'remote')
  const target = engine['_layers'].get('L')!
  const [{ buffer }] = target.resolveForPaint(bounds)
  const source = new RibbonStrokeScratch(engine['_ribbonScratchPool'], false, false)
  source.getOrCreate(buffer)
  const prepare = vi.spyOn(engine['_settlePlan'], 'prepare')
  try {
    source.stampWatercolor = {
      material: { version: 1, water: 0.6, pigment: 0 }, target, bounds, color: [0.2, 0.4, 0.6], radius: 40, opacity: 1,
    }
    engine['_finishStampWatercolor'](source, true, false, 'wash')
    const scratch = engine['_replayRibbonChunks'].get('wash')!.scratch
    expect(scratch.peek(buffer)?.solventLoad).toBeDefined()
    expect(prepare).not.toHaveBeenCalled()
    expect(engine['_washReveals'].size).toBe(0)

    source.stampWatercolor = {
      material: { version: 1, water: 0.6, pigment: 1 }, target, bounds, color: [0.2, 0.4, 0.6], radius: 40, opacity: 1,
    }
    engine['_finishStampWatercolor'](source, true, false, 'wash')
    expect(prepare).toHaveBeenCalledOnce()
    expect(engine['_settleQueue'].current?.scratch).toBe(scratch)
  } finally {
    engine['_cancelSettle']()
    source.destroy()
    engine.destroy()
    vi.useRealTimers()
  }
})

it('uses the pre-stroke pixels and only the solvent load for a stamped settle', () => {
  vi.useFakeTimers()
  const { engine } = createTestEngine({ paper: 'flat', pageWidth: 1024, pageHeight: 1024 }, { width: 64, height: 64 })
  engine.appendOperation(makeLayerAdd('author', 'L'), 'remote')
  const target = engine['_layers'].get('L')!
  const pool = engine['_ribbonScratchPool']
  const bounds = { minX: 400, minY: 400, maxX: 480, maxY: 480 }
  const [{ buffer }] = target.resolveForPaint(bounds)
  const source = new RibbonStrokeScratch(pool, false, false)
  const stamp = source.getOrCreate(buffer)
  source.stampWatercolor = {
    material: { version: 1, water: 0.6, pigment: 1 }, target, bounds, color: [0.2, 0.4, 0.6], radius: 40, opacity: 1,
  }
  const liveCopy = vi.spyOn(buffer, 'copyTo')
  const originalCopy = vi.spyOn(stamp.original, 'copyTo')
  const deposit = vi.spyOn(engine['_watercolorPasses'], 'depositStampWater')
  const coverageBlend = vi.spyOn(AccumulationBuffer.prototype, 'beginDraw')
  const materialBlend = vi.spyOn(AccumulationBuffer.prototype, 'beginAdditiveDraw')
  try {
    engine['_strokeLayerId'] = 'L'
    engine.watercolorDryAll()
    engine['_finishStampWatercolor'](source, true)
    expect(engine['_washReveals'].get(buffer)?.dryRequested).toBe(true)
    const settled = engine['_settleQueue'].current!.scratch.peek(buffer)!
    expect(originalCopy).toHaveBeenCalledWith(settled.original)
    expect(liveCopy).not.toHaveBeenCalledWith(settled.original)
    expect(deposit.mock.calls[0][1][1]).toBe(settled.solventLoad)
    expect(coverageBlend.mock.contexts).toContain(settled.coverage)
    for (const field of [settled.solventLoad, settled.inkLoad, settled.inkColor]) {
      expect(materialBlend.mock.contexts).toContain(field)
    }
    expect(settled.solventBase).toBeUndefined()
    expect(settled.strokeSolvent).toBeUndefined()
  } finally {
    coverageBlend.mockRestore()
    materialBlend.mockRestore()
    engine['_cancelSettle']()
    source.destroy()
    engine.destroy()
  }
})

it('slices a peer stamped settle and waits for it when rebuilding on redo', async () => {
  const descriptor = {
    ...DIGITAL_BRUSHES[0], id: 'imported-ac8051', version: 1,
    watercolor: { version: 1 as const, water: 0.6, pigment: 1 },
  }
  installBrushLibrary({
    schemaVersion: 1, assets: [], skipped: [],
    brushes: [{ descriptor, name: 'Stamped rebuild fixture', source: 'fixture.kpp', warnings: [] }],
  })
  const { engine } = createTestEngine({ paper: 'flat', pageWidth: 1024, pageHeight: 1024 }, { width: 64, height: 64 })
  await engine.paperReady()
  vi.useFakeTimers()
  const owner = 'author', layer = 'L'
  const stroke = makeStroke(owner, layer, [dab(400, 400, { size: 60 }), dab(420, 400, { size: 60 })], {
    tool: 'digitalBrush', preset: digitalBrushPreset(descriptor.id, 1),
  })
  const draw = { ...stroke, timestamp: Date.now(), washId: 'peer-wash' }
  const deposit = vi.spyOn(engine['_paperWet'], 'depositStampMask')
  const queue = engine['_settleQueue']
  const advance = vi.spyOn(queue, 'advance')
  try {
    engine.appendOperation(makeLayerAdd(owner, layer), 'remote')
    engine.appendOperation(draw, 'remote')
    expect(deposit).toHaveBeenCalled()
    expect(queue.current).not.toBeNull()
    expect(advance).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(advance).toHaveBeenCalled()
    expect(queue.current).toBeNull()
    advance.mockClear()
    deposit.mockClear()
    engine.appendOperation({ id: 'undo-stamped', userId: owner, timestamp: 3, type: 'operation_undo', targetOpId: draw.id }, 'remote')
    engine.appendOperation({ id: 'redo-stamped', userId: owner, timestamp: 4, type: 'operation_redo', targetOpId: draw.id }, 'remote')
    const visible = engine['_layers'].get(layer)
    expect(engine['_rebuildJobs'].has(layer)).toBe(true)
    vi.runAllTimers()
    expect(advance).toHaveBeenCalled()
    expect(queue.current).toBeNull()
    expect(engine['_rebuildJobs'].has(layer)).toBe(false)
    expect(engine['_layers'].get(layer)).not.toBe(visible)
    expect(deposit).toHaveBeenCalled()

    engine.setUserId(owner)
    engine.setActiveLayer(layer)
    engine.setTool('digitalBrush')
    engine.setPencil(draw.preset)
    engine.setSize(60)
    const start = pointerSample(480, 550, { pressure: 1, timeStamp: 10 })
    const end = pointerSample(720, 550, { pressure: 1, timeStamp: 20 })
    engine['_onStart'](start)
    engine['_onMove'](end)
    engine['_onEnd'](end)
    expect(queue.current).not.toBeNull()
    const complete = vi.spyOn(queue, 'complete')
    const cancel = vi.spyOn(queue, 'cancel')
    const firstWash = queue.current!.scratch
    // Leave the first wash wet while the long presentation timer is still active.
    for (let frame = 0; frame < 300 && queue.current; frame++) vi.advanceTimersToNextTimer()
    expect(queue.current).toBeNull()
    // An intervening mark on another layer leaves this wash's source pixels valid.
    const otherLayer = 'other'
    engine.appendOperation(makeLayerAdd(owner, otherLayer))
    engine.setActiveLayer(otherLayer)
    engine.setPencil(draw.preset)
    engine['_onStart'](start)
    engine['_onMove'](end)
    engine['_onEnd'](end)
    expect(queue.current?.scratch).toBeDefined()
    expect(queue.current?.scratch).not.toBe(firstWash)
    for (let frame = 0; frame < 300 && queue.current; frame++) vi.advanceTimersToNextTimer()
    expect(queue.current).toBeNull()
    expect(engine.getOperations().at(-1)).toMatchObject({ type: 'stroke', layerId: otherLayer })
    engine.setActiveLayer(layer)
    engine.setPencil(draw.preset)
    engine.setColor([0.2, 0.4, 0.9])
    const crossingStart = pointerSample(505, 530, { pressure: 1, timeStamp: 30 })
    const crossingEnd = pointerSample(505, 580, { pressure: 1, timeStamp: 40 })
    engine['_onStart'](crossingStart)
    engine['_onMove'](crossingEnd)
    engine['_onEnd'](crossingEnd)
    expect(queue.current?.scratch).toBe(firstWash)
    expect(firstWash.paints.size).toBe(2)
    for (let frame = 0; frame < 300 && queue.current; frame++) vi.advanceTimersToNextTimer()
    expect(queue.current).toBeNull()
    engine.setColor([0.6, 0.1, 0.3])
    const farStart = pointerSample(685, 530, { pressure: 1, timeStamp: 50 })
    const farEnd = pointerSample(685, 580, { pressure: 1, timeStamp: 60 })
    engine['_onStart'](farStart)
    engine['_onMove'](farEnd)
    engine['_onEnd'](farEnd)
    expect(queue.current?.scratch).toBe(firstWash)
    expect(firstWash.paints.size).toBe(3)
    complete.mockClear()
    const undone = engine.undo()
    expect(undone?.id).not.toBe(draw.id)
    expect(undone?.type).toBe('stroke')
    expect(cancel).toHaveBeenCalledOnce()
    expect(complete).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(engine['_rebuildJobs'].has(layer)).toBe(false)
    expect(engine.redo()?.id).toBe(undone?.id)
    vi.runAllTimers()
    expect(engine['_rebuildJobs'].has(layer)).toBe(false)
    if (undone?.type !== 'stroke' || !undone.washId) throw Error('Expected the crossing to record its wash')
    const replayWash = engine['_replayRibbonChunks'].get(undone.washId)?.scratch
    expect(replayWash).toBeDefined()
    expect(replayWash?.paints.size).toBe(3)
    engine.appendOperation({ id: 'dry-stamped', userId: owner, timestamp: Date.now(), type: 'paper_dry' })
    engine['_onStart'](crossingStart)
    engine['_onMove'](crossingEnd)
    engine['_onEnd'](crossingEnd)
    expect(queue.current?.scratch).toBeDefined()
    expect(queue.current?.scratch).not.toBe(replayWash)
    for (let frame = 0; frame < 300 && queue.current; frame++) vi.advanceTimersToNextTimer()
    const previous = engine.getOperations().at(-1)
    if (previous?.type !== 'stroke' || !previous.washId) throw Error('Expected the new wash')
    engine.appendOperation({ id: 'dry-before-clear', userId: owner, timestamp: Date.now(), type: 'paper_dry' })
    engine.setPencil(`${draw.preset}:water-60:pigment-0`)
    engine['_onStart'](crossingStart)
    engine['_onMove'](crossingEnd)
    engine['_onEnd'](crossingEnd)
    expect(queue.current).toBeNull()
    expect(engine['_replayRibbonChunks'].has(previous.washId)).toBe(false)
  } finally { engine.destroy() }
}, 45_000)

it('keeps the previous wash available until a stamped gesture records its final chunk', async () => {
  const descriptor = {
    ...DIGITAL_BRUSHES[0], id: 'imported-ac8052', version: 1,
    watercolor: { version: 1 as const, water: 0.6, pigment: 1 },
  }
  installBrushLibrary({
    schemaVersion: 1, assets: [], skipped: [],
    brushes: [{ descriptor, name: 'Stamped chunk fixture', source: 'fixture.kpp', warnings: [] }],
  })
  const { engine } = createTestEngine({ paper: 'flat', pageWidth: 1024, pageHeight: 1024 }, { width: 64, height: 64 })
  await engine.paperReady()
  vi.useFakeTimers()
  const owner = 'author', layer = 'L', washId = 'carried-wash'
  const stroke = (id: string, x: number) => ({
    ...makeStroke(owner, layer, [dab(x, 400, { size: 60 }), dab(x + 10, 400, { size: 60 })], {
      tool: 'digitalBrush', preset: digitalBrushPreset(descriptor.id, 1),
    }),
    id,
    timestamp: Date.now(),
  })
  try {
    engine.appendOperation(makeLayerAdd(owner, layer), 'remote')
    engine.appendOperation({ ...stroke('first', 400), strokeId: 'first-gesture', strokeEnd: true, washId }, 'remote')
    vi.runAllTimers()
    const firstWash = engine['_replayRibbonChunks'].get(washId)?.scratch
    expect(firstWash).toBeDefined()

    engine.appendOperation({ ...stroke('continuation', 410), strokeId: 'next-gesture', color: [0.2, 0.4, 0.9] }, 'remote')
    expect(engine['_replayRibbonChunks'].get(washId)?.scratch).toBe(firstWash)
    engine.appendOperation({
      ...stroke('last', 420), strokeId: 'next-gesture', strokeEnd: true, washId, color: [0.2, 0.4, 0.9],
    }, 'remote')
    vi.runAllTimers()
    expect(engine['_replayRibbonChunks'].get(washId)?.scratch).toBe(firstWash)
    expect(firstWash?.paints.size).toBe(2)
  } finally { engine.destroy() }
}, 30_000)
