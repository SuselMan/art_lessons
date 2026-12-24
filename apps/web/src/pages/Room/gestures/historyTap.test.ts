import { expect, it } from 'vitest'
import { HistoryTap } from './historyTap'

it('fires once on release and ignores extra contacts, palms, drags and cancelled taps', () => {
  const taps = new HistoryTap()
  function run(n: number, delay = 100, move = 0, size = 10, cancel = false) {
    for (let i = 0; i < n; i++) taps.down(i, i * 40, 0, i * 15, size)
    taps.move(0, move, 0)
    if (cancel) taps.cancel()
    return Array.from({ length: n }, (_, i) => taps.up(i, i * 40, 0, delay)).filter(Boolean)
  }
  expect(run(2)).toEqual(['undo'])
  expect(run(3)).toEqual(['redo'])
  for (const result of [run(1), run(4), run(2, 400), run(2, 100, 8), run(2, 100, 0, 60), run(3, 100, 0, 5, true)]) {
    expect(result).toEqual([])
  }
})
