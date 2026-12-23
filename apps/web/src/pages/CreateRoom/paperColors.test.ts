import { afterEach, expect, it, vi } from 'vitest'
import { readPaperColors, rememberPaperColor } from './paperColors'

afterEach(() => vi.unstubAllGlobals())

it('keeps five distinct custom colors per author and remembers a reset separately', () => {
  const values = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key),
    setItem: (key: string, value: string) => values.set(key, value),
  })
  for (const color of ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#333333']) {
    rememberPaperColor('one', color)
  }
  const colors = ['#333333', '#666666', '#555555', '#444444', '#222222']
  expect(readPaperColors('one')).toEqual({ colors, followPaper: false })
  expect(readPaperColors('two').colors).toEqual([])
  rememberPaperColor('one', null)
  expect(readPaperColors('one')).toEqual({ colors, followPaper: true })
})

it('ignores malformed data and tolerates blocked storage', () => {
  vi.stubGlobal('localStorage', { getItem: () => '{' })
  expect(readPaperColors('one')).toEqual({ colors: [], followPaper: true })
  vi.stubGlobal('localStorage', undefined)
  rememberPaperColor('one', '#334455')
  expect(readPaperColors('one')).toEqual({ colors: [], followPaper: true })
})
