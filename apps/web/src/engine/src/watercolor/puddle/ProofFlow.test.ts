import { expect, it, vi } from 'vitest'
import { createTestEngine } from '../../../testing/engineTestUtils'
import type { RibbonScratchPool } from '../../buffers/RibbonScratchPool'
import { CanvasFlowCache, createProofFlow, M81_DEFAULTS, type ProofModel } from './ProofFlow'

it('reuses M81 across strokes, isolates other models and forgets dead GL handles', () => {
  const { engine, canvas } = createTestEngine({ paper: 'flat' }, { width: 64, height: 64 })
  const gl = canvas.getContext('webgl')!
  const pool = (engine as unknown as { _ribbonScratchPool: RibbonScratchPool })._ribbonScratchPool
  const src = pool.acquire(8, 8), dst = pool.acquire(8, 8)
  const cache = new CanvasFlowCache()
  const link = vi.spyOn(gl, 'linkProgram'), remove = vi.spyOn(gl, 'deleteProgram')
  const textures = vi.spyOn(gl, 'createTexture'), buffers = vi.spyOn(gl, 'createBuffer')
  const lookup = vi.spyOn(gl, 'getUniformLocation')
  function stroke(model: ProofModel) {
    const flow = createProofFlow(gl, { ...M81_DEFAULTS, model }, 1, [0, 0], src, src, src, undefined, cache)
    try { flow.draw(dst, src, 1) } finally { flow.destroy() }
  }
  try {
    stroke('M81')
    lookup.mockClear()
    stroke('M81')
    expect(lookup).not.toHaveBeenCalled()
    expect(link).toHaveBeenCalledTimes(1)
    expect(textures).toHaveBeenCalledTimes(1)
    expect(buffers).toHaveBeenCalledTimes(1)
    expect(remove).not.toHaveBeenCalled()
    stroke('M80')
    expect(remove).toHaveBeenCalledWith(link.mock.calls[1][0])
    stroke('M81')
    expect(link).toHaveBeenCalledTimes(2)
    cache.forget()
    stroke('M81')
    expect(link).toHaveBeenCalledTimes(3)
    cache.destroy()
    cache.destroy()
    expect(remove).toHaveBeenCalledTimes(2)
    expect(remove).toHaveBeenLastCalledWith(link.mock.calls[2][0])
  } finally {
    cache.destroy()
    vi.restoreAllMocks()
    pool.release(src)
    pool.release(dst)
    engine.destroy()
  }
})
