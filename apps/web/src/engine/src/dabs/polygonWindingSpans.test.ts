import { expect, it } from 'vitest'
import type { PolygonPoint } from '../presets/brushExperiment'
import { polygonWindingSpans } from './polygonWindingSpans'

const rectangle = [{x: 2, y: 1}, {x: 6, y: 1}, {x: 6, y: 3}, {x: 2, y: 3}, {x: 2, y: 1}]

function rasterRuns(points: PolygonPoint[], width = 8, originX = 0, sampleX = .5) {
  const result: number[][] = []
  polygonWindingSpans(points, width, 4, originX, 0, sampleX, .5,
    (left, right, y) => result.push([left + originX, right + originX, y]))
  return result
}

it('keeps 256 coincident turns filled and cancels opposite turns', () => {
  const loops = Array.from({length: 256}, () => rectangle).flat()
  expect(rasterRuns(loops)).toEqual([[2, 6, 1], [2, 6, 2]])
  expect(rasterRuns([...loops, ...loops.toReversed()])).toEqual([])
})

it('computes the same endpoints from adjacent world tiles', () => {
  const left = rasterRuns(rectangle, 4)
  const right = rasterRuns(rectangle, 4, 4)
  expect(left).toEqual([[2, 4, 1], [2, 4, 2]])
  expect(right).toEqual([[4, 6, 1], [4, 6, 2]])
})

it('keeps the hard or subpixel sample within the filled interval', () => {
  const shifted = rectangle.map(({x, y}) => ({x: x + .6, y}))
  expect(rasterRuns(shifted, 8, 0, .5)[0]).toEqual([3, 7, 1])
  expect(rasterRuns(shifted, 8, 0, .75)[0]).toEqual([2, 6, 1])
})
