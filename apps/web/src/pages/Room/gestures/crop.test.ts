import { expect, it } from 'vitest'
import { dragCrop, handles, sizeCrop } from './crop'

const sheet = { x: 0, y: 0, w: 600, h: 400 }

it('moves only the selected edges, allowing expansion beyond the sheet', () => {
  for (const edge of handles) {
    const { x, y, w, h } = dragCrop(sheet, edge, -50, 40, 0)
    expect(x).toBe(edge.includes('w') ? -50 : 0)
    expect(y).toBe(edge.includes('n') ? 40 : 0)
    expect(x + w).toBe(edge.includes('e') ? 550 : 600)
    expect(y + h).toBe(edge.includes('s') ? 440 : 400)
  }
})
it('draws backwards and moves without resizing', () => {
  const box = dragCrop(sheet, 'draw', -200, -300, 0)
  expect(box).toEqual({ x: -200, y: -300, w: 200, h: 300 })
  expect(dragCrop(box, 'move', 200, 300, 0)).toEqual({ x: 0, y: 0, w: 200, h: 300 })
})
it('holds the opposite corner when constrained and respects both limits', () => {
  expect(dragCrop(sheet, 'nw', 300, 20, 1.5)).toEqual({ x: 300, y: 200, w: 300, h: 200 })
  expect(sizeCrop(sheet, 'e', 9000, 400, 0.5)).toMatchObject({ w: 2048, h: 4096 })
  expect(sizeCrop(sheet, 's', 600, 1, 0.5)).toMatchObject({ w: 100, h: 200 })
})
