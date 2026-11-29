import { describe, expect, it, vi } from 'vitest'

vi.mock('./AccumulationBuffer', () => ({
  AccumulationBuffer: class {
    constructor(_gl: unknown, public width: number, public height: number) {}
    destroy(): void {}
  },
}))

import { RibbonScratchLeaseSet, RibbonScratchPool } from './RibbonScratchPool'

describe('RibbonScratchPool ownership', () => {
  it('does not pool or count a buffer twice and restores ownership on acquire', () => {
    const pool = new RibbonScratchPool({} as WebGLRenderingContext)
    const buffer = pool.acquire(2, 3)
    pool.release(buffer)
    pool.release(buffer)
    expect(pool.bytes).toEqual({ live: 0, free: 24 })
    expect(pool.acquire(2, 3)).toBe(buffer)
    expect(pool.bytes).toEqual({ live: 24, free: 0 })
    pool.release(buffer)
    expect(pool.bytes).toEqual({ live: 0, free: 24 })
  })
  it('rejects an old lease after its buffer has been reissued', () => {
    const pool = new RibbonScratchPool({} as WebGLRenderingContext)
    const old = pool.acquireLease(2, 3)
    pool.release(old.buffer)
    const current = pool.acquireLease(2, 3)
    expect(current.buffer).toBe(old.buffer)
    expect(() => old.release()).toThrow('Stale scratch buffer lease')
    expect(pool.bytes).toEqual({ live: 24, free: 0 })
    current.release()
    current.release()
    expect(pool.bytes).toEqual({ live: 0, free: 24 })
  })
  it('transfers a unique buffer lease between owners', () => {
    const pool = new RibbonScratchPool({} as WebGLRenderingContext)
    const scratch = new RibbonScratchLeaseSet(), parked = new RibbonScratchLeaseSet()
    const lease = pool.acquireLease(2, 3)
    scratch.add(lease)
    expect(() => scratch.add(lease)).toThrow('already owned')
    parked.add(scratch.take(lease.buffer))
    expect(() => scratch.release(lease.buffer)).toThrow('lease missing')
    parked.release(lease.buffer)
    expect(pool.bytes).toEqual({ live: 0, free: 24 })
  })
  it('does not retry an uncertain destruction', () => {
    const pool = new RibbonScratchPool({} as WebGLRenderingContext)
    const lease = pool.acquireLease(4097, 4097)
    const destroy = vi.spyOn(lease.buffer, 'destroy').mockImplementation(() => { throw new Error('driver failure') })
    expect(() => lease.release()).toThrow('driver failure')
    expect(() => lease.release()).toThrow('outcome is uncertain')
    expect(destroy).toHaveBeenCalledOnce()
    expect(pool.bytes.live).toBe(4097 * 4097 * 4)
  })
})
