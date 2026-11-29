import { expect, it } from 'vitest'
import { KritaRandomSource } from './nativeRandom'
import { planGeneratorRandomOperation } from './generatorRandomOperation.wip'

it('uses one source root-first per operation, even with no primary requests', () => {
  const initial = new KritaRandomSource(13).snapshot()
  const reference = new KritaRandomSource(13)
  const expected = Array.from({ length: 6 }, () => reference.generate())
  const first = planGeneratorRandomOperation(initial, [0, 1], [0], (_v, r) => r.generate(), (_v, r) => r.generate())
  const second = planGeneratorRandomOperation(structuredClone(first.random), [], [0, 1, 2], (_v, r) => r.generate(), (_v, r) => r.generate())
  expect([...first.primary, ...first.child, ...second.child]).toEqual(expected)
  expect(second.random).toEqual(reference.snapshot())
  expect(initial.draws).toBe(0)
})

it('does not mutate the saved random snapshot when planning fails', () => {
  const snapshot = new KritaRandomSource(13).snapshot()
  const saved = structuredClone(snapshot)
  expect(() => planGeneratorRandomOperation(snapshot, [0], [0], (_v, r) => r.generate(), () => { throw Error('child failed') })).toThrow('child failed')
  expect(snapshot).toEqual(saved)
})
