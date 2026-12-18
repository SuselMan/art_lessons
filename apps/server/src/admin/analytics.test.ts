import { expect, it } from 'vitest'
import { summarize } from './analytics.js'

it('separates student boards from shared art, counts distinct days and first landing attribution', () => {
  const day = '2026-01-02'
  const first = {
    id: 'a',
    name: 'A',
    board: 'board1',
    room: 'room',
    student: true,
    day,
    strokes: 8,
    tools: 'pen',
    last: new Date(day),
  }
  const visit = { visitor: 'u', label: 'vk', day, at: new Date(day), event: 'landing' }
  const result = summarize(
    [
      visit,
      { ...visit, label: 'x' },
      { ...visit, event: 'editor' },
      { ...visit, event: 'draw' },
      { ...visit, event: 'draw', day: '2026-01-09', at: new Date('2026-01-09') },
    ],
    [first, { ...first, id: 'b', board: 'board2' }, { ...first, day: '2026-01-03' }],
    [
      {
        id: 'room',
        ownerId: 'a',
        owner: 'A',
        name: 'Sketch',
        created: day,
        participants: 2,
        thumbnail: false,
        last: null,
      },
    ],
    Date.parse(day),
    7,
    Date.parse('2026-01-08'),
  )
  expect(result.current).toMatchObject({
    rooms: 1,
    owners: 1,
    artists: 2,
    classes: 1,
    shared: 0,
    repeat: 1,
    visitors: 1,
  })
  expect(result.sources).toEqual([{ label: 'vk', visits: 1, editor: 1, draw: 1, returned: 0 }])
  expect(result.cohorts).toEqual([{ day, size: 1, returned: 1 }])
  expect(result.daily[0].artists).toBe(2)
  expect(result.daily[1].rooms).toBe(0)
})
