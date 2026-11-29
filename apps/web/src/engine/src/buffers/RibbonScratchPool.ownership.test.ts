import { describe, expect, it, vi } from 'vitest'

vi.mock('./AccumulationBuffer', () => ({
  AccumulationBuffer: class {
    constructor(_gl: unknown, public width: number, public height: number) {}
    destroy(): void {}
  },
}))

import { RibbonScratchPool } from './RibbonScratchPool'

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
})
