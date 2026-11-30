import {describe, expect, it} from 'vitest'
import type {KritaSpatialFilter} from '@grafetto/shared'
import {filterKritaPatch, planKritaSpatialFilter} from './kritaSpatialFilter'

describe('native spatial Filter paintop', () => {
  const bounds = {minX: -1, minY: 0, maxX: 2, maxY: 1}

  it('anchors Pixelize blocks to world zero across a negative origin', () => {
    const filter: KritaSpatialFilter = {version: 3, kind: 'pixelize', pixelWidth: 2, pixelHeight: 1}
    const plan = planKritaSpatialFilter(filter, bounds)
    const source = new Uint8Array(plan.side ** 2 * 4)
    const offset = (x: number) => ((plan.side - 1 + plan.needed.minY) * plan.side + x - plan.needed.minX) * 4
    for (const [x, red] of [[-2, 20], [-1, 60], [0, 100], [1, 140]]) source.set([red, 0, 0, 255], offset(x))
    const result = filterKritaPatch(filter, source, plan)
    expect([-1, 0, 1].map(x => result[offset(x)])).toEqual([40, 120, 120])
    expect(source[offset(-1)]).toBe(60)
  })

  it('requires all three Random Pick streams even with zero opacity', () => {
    const filter: KritaSpatialFilter = {version: 3, kind: 'randomPick', level: 100, opacity: 0, windowsize: 2.5, seeds: [null, null, null]}
    const plan = planKritaSpatialFilter(filter, bounds)
    const source = new Uint8Array(plan.side ** 2 * 4).fill(127)
    expect(() => filterKritaPatch(filter, source, plan, [1, 2])).toThrow('seeds')
    expect(filterKritaPatch(filter, source, plan, [1, 2, 3])).toEqual(source)
  })
})
