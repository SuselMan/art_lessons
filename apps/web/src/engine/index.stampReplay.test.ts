import { expect, it, vi } from 'vitest'
import { library135 } from '../../../../packages/shared/src/bristleWash135.testFixture'
import { installBrushLibrary } from './brushLibrary'
import { createTestEngine, dab, lastPaperDabUniform, makeLayerAdd, makeStroke, paperReady } from './testing/engineTestUtils'

it('yields during a bristle replay, coalesces peer settles and discards a partially undone stroke', async () => {
  installBrushLibrary(library135())
  const { engine } = createTestEngine({ userId: 'local' }, { width: 64, height: 64 })
  try {
    await paperReady(engine)
    engine.appendOperation(makeLayerAdd('peer', 'L', 'Ink', { seq: 1 }), 'remote')
    engine.setCompositeOrder([{ id: 'L', opacity: 1 }])
    const dabs = Array.from({ length: 48 }, (_, i) => dab(i + 5, 32, { size: 10, t: i }))
    const stroke = makeStroke('peer', 'L', dabs, {
      seq: 2, tool: 'digitalBrush', preset: 'brush:imported-135135135135135135135135@135',
      strokeId: 'sumi', strokeEnd: true,
    })
    engine['_log'].append(stroke, { serverSeq: 2 })
    const settle = () => {
      engine['_unsettledLayers'].add('L')
      engine['_settleLayers']()
    }
    const jobs = engine['_rebuildJobs']
    const step = () => {
      const job = jobs.get('L')!
      clearTimeout(job.timer)
      engine['_stepRebuildJob'](job)
    }
    engine['_sliceLimits'].budgetMs = 0
    engine['_sliceLimits'].size = 1
    let time = performance.now()
    vi.spyOn(performance, 'now').mockImplementation(() => time += 20)
    settle()
    const first = jobs.get('L')!
    expect(first).toBeDefined()
    expect(await engine.bakePreview()).toBeNull()
    step()
    expect(first.part?.opId).toBe(stroke.id)
    settle()
    expect(jobs.get('L')).toBe(first)
    engine['_log'].applyUndo(stroke.id, 'peer')
    step()
    expect(jobs.get('L')).not.toBe(first)
    step()
    expect(jobs.size).toBe(0)
    expect(engine['_layers'].get('L')!.allResident()).toHaveLength(0)
  } finally {
    vi.restoreAllMocks()
    engine.destroy()
  }
})

it.each([true, false])('uses recorded pencil coordinates beyond tile zero (instancing %s)', async instanced => {
  const { engine } = createTestEngine({ userId: 'local', pageWidth: 1536, pageHeight: 1536 })
  try {
    await paperReady(engine)
    engine.setBaseLayers(['L'])
    const painter = engine['_stamps']
    if (!instanced) painter['instanced'] = null
    const point = dab(1118.37261, 1143.68736, { size: 18 })
    engine.appendOperation(makeStroke('peer', 'L', [point], { seq: 1, tool: 'pencil', preset: 'HB' }), 'remote')
    const center = instanced ? Array.from(painter['instScratch'].slice(0, 2)) : lastPaperDabUniform(engine, 'u_dabCenter')
    expect(center).toEqual([Math.fround(point.x) - 1024, Math.fround(point.y) - 1024])
  } finally { engine.destroy() }
})
