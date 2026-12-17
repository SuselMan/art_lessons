import { expect, it } from 'vitest'

import { paperMeanBytes } from './paperTone'

it('centres each block on its own height mean without changing the brush map', () => {
  const bytes = new Uint8Array(32 * 32 * 2)
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const i = (y * 32 + x) * 2
      bytes[i] = x + 2 * y
      bytes[i + 1] = 255
    }
  }
  const original = bytes.slice()
  expect([...paperMeanBytes(bytes)]).toEqual([23, 255, 39, 255, 55, 255, 71, 255])
  expect(bytes).toEqual(original)
})

it('leaves flat paper and the placeholder neutral', () => {
  for (const n of [1, 2]) expect(paperMeanBytes(new Uint8Array(n * n * 2).fill(255))[0]).toBe(128)
})

it('reduces excessive contrast independently of the catch channel', () => {
  const bytes = new Uint8Array(16 * 16 * 2)
  for (let i = 0; i < bytes.length; i += 4) bytes[i] = 255
  expect([...paperMeanBytes(bytes)]).toEqual([128, 90])
})
