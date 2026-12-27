import { expect, it } from 'vitest'
import { validLayerText } from '@grafetto/shared'
import { formatRange, replaceValue, runsOf, emptyRange } from './textRuns'

const text = { value: 'One Два End', color: '#222222', size: 20, x: 10, y: 30 }
const range = { start: 4, end: 7 }
const mixed = formatRange(text, range, () => ({ face: '700' }))
it('splits a word, changes a shared property and merges matching neighbours', () => {
  expect(runsOf(mixed).map(r => [r.end, r.face])).toEqual([[4, undefined], [7, '700'], [11, undefined]])
  const larger = formatRange(mixed, emptyRange, () => ({ size: 32 }))
  expect(larger.runs?.[1]).toMatchObject({ face: '700', size: 32 })
  expect(formatRange(mixed, range, () => ({ face: undefined })).runs).toBeUndefined()
})
it('inherits selected style during replacement and keeps the following word intact', () => {
  const next = replaceValue(mixed, 'One مرحبا End', 9, range)
  expect(next.runs?.map(r => r.end)).toEqual([4, 9, 13])
  expect(next.runs?.[1].face).toBe('700')
  expect(replaceValue(mixed, 'One  End', 4, range).runs).toBeUndefined()
  expect(validLayerText(next)).toBe(true)
})
it('rejects incomplete runs, emoji splits and invalid transforms', () => {
  expect(validLayerText({ ...mixed, runs: mixed.runs!.slice(0, 2) })).toBe(false)
  expect(validLayerText({ ...mixed, value: 'One😀ва End' })).toBe(false)
  expect(validLayerText({ ...mixed, matrix: [1,0,0,0,1,0,Infinity,0,1] })).toBe(false)
})
