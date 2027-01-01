import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { editPalette, localPalette, receivePalette } from './localPalette'

beforeEach(() => {
  const values = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  })
})
afterEach(() => { vi.unstubAllGlobals() })

const add = { add: true, color: '#aabbcc' }
const remove = { add: false, color: '#123456' }
const restore = () => localPalette('me', 'lesson', [], false)

it('keeps unsent colours isolated and replays only the remaining differences after a disconnect', () => {
  const send = vi.fn()
  editPalette('me', 'lesson', [remove.color], add, false)
  editPalette('me', 'lesson', restore(), remove, false)
  expect(restore()).toEqual([add.color])
  expect(localPalette('peer', 'lesson', [], false)).toEqual([])
  expect(localPalette('me', 'other', [], false)).toEqual([])
  const peer = '#fedcba'
  expect(receivePalette('me', 'lesson', [peer, remove.color], send)).toEqual([peer, add.color])
  expect(send.mock.calls).toEqual([[add], [remove]])
  send.mockClear()
  receivePalette('me', 'lesson', [peer, remove.color, '#AABBCC'], send)
  expect(send.mock.calls).toEqual([[remove]])
  receivePalette('me', 'lesson', [peer, '#AABBCC'])
  send.mockClear()
  receivePalette('me', 'lesson', [peer], send)
  expect(send).not.toHaveBeenCalled()
  expect(restore()).toEqual([peer])
})

it('cancels a local add followed by remove without deleting a peer’s matching swatch', () => {
  editPalette('me', 'lesson', [], add, false)
  editPalette('me', 'lesson', restore(), { ...add, add: false }, false)
  const send = vi.fn()
  expect(receivePalette('me', 'lesson', [add.color], send)).toEqual([add.color])
  expect(send).not.toHaveBeenCalled()
})

it('seeds drafts once and respects an intentionally empty palette', () => {
  expect(localPalette('me', 'lesson', [], true)).toContain('#390099')
  receivePalette('me', 'lesson', [])
  expect(localPalette('me', 'lesson', [], true)).toEqual([])
})

it('remembers a reversal after losing the connection before acknowledgement', () => {
  editPalette('me', 'lesson', [], add, false)
  receivePalette('me', 'lesson', [], vi.fn())
  editPalette('me', 'lesson', restore(), { ...add, add: false }, false)
  const send = vi.fn()
  expect(receivePalette('me', 'lesson', [add.color], send)).toEqual([])
  expect(send).toHaveBeenCalledWith({ ...add, add: false })
})
