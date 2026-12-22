import { afterEach, expect, it, vi } from 'vitest'
import type { Room } from '@grafetto/shared'
import { mergeOfflineCards, readLessonCards, saveLessonCards } from './offlineLessons'

afterEach(() => vi.unstubAllGlobals())

it('keeps only card data per author and merges folders without duplicate rooms', () => {
  const values = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key),
    setItem: (key: string, value: string) => values.set(key, value),
  })
  const card = { id: 'a', name: 'Cloud', createdAt: '2026-01-01' }
  saveLessonCards('alice', [{ ...card, password: 'excluded', invites: ['excluded'] } as unknown as Room])
  saveLessonCards('alice', [card as Room, { ...card, id: 'b' } as Room])
  expect(readLessonCards('bob')).toEqual([])
  expect(readLessonCards('alice')).toEqual([card, { ...card, id: 'b' }])
  expect([...values.values()].join('')).not.toContain('excluded')
})

it('only enables complete local boards and preserves unsynced drafts outside the server list', () => {
  const cards = mergeOfflineCards([{ id: 'a', name: 'Cloud', createdAt: '2026-01-01' }], [
    { id: 'b', name: 'Draft', available: true, pending: true, updated: 2 },
    { id: 'c', name: 'Evicted', available: false, pending: false, updated: 1 },
  ])
  expect(cards.map(c => [c.id, c.available, c.pending])).toEqual([
    ['a', false, false], ['b', true, true], ['c', false, false],
  ])
})
