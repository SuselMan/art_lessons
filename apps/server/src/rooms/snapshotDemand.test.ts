import { expect, it } from 'vitest'
import { rooms, type RoomRecord } from './roomRegistry.js'
import { acceptsSnapshot, claimSnapshot, releaseSnapshot } from './snapshotLease.js'
import { snapshotDemand } from './snapshotDemand.js'

it('arbitrates tabs, validates owner, expires a lost browser and fences old completions', () => {
  rooms.set('lease-room', {} as RoomRecord)
  try {
    const first = claimSnapshot('lease-room', 'user', 'a', 0)!
    expect(claimSnapshot('lease-room', 'user', 'a', 10)).toBe(first)
    expect(claimSnapshot('lease-room', 'user', 'b', 10)).toBeNull()
    expect(acceptsSnapshot('lease-room', 'other', first, 10)).toBe(false)
    expect(acceptsSnapshot('lease-room', 'user', first, 26000)).toBe(true)
    expect(acceptsSnapshot('lease-room', 'user', first, 60000)).toBe(false)
    const second = claimSnapshot('lease-room', 'user', 'b', 16000)!
    expect(second).not.toBe(first)
    expect(acceptsSnapshot('lease-room', 'user', first, 26000)).toBe(false)
    releaseSnapshot('lease-room', first)
    expect(acceptsSnapshot('lease-room', 'user', second, 16001)).toBe(true)
    rooms.set('lease-room', {} as RoomRecord)
    expect(acceptsSnapshot('lease-room', 'user', second, 16001)).toBe(false)
  } finally { rooms.delete('lease-room') }
})

it('recovers missed checkpoints after reconnect and coalesces boundary repairs', () => {
  const demand = (head: number, stored: number, selected: number) =>
    snapshotDemand(head, new Map([['a', stored]]), { coverage: new Map([['a', selected]]) }).has('a')
  expect(demand(207, 100, 6)).toBe(true)
  expect(demand(201, 200, 200)).toBe(false)
  expect(demand(201, 200, 100)).toBe(true)
  expect(demand(203, 201, 100)).toBe(false)
  expect(demand(300, 201, 100)).toBe(true)
})

it('allows exactly one repair even when every checkpoint was delayed by a pen-down', () => {
  for (let boundary = 100; boundary <= 10000; boundary += 100) {
    const versions = [boundary + 2, boundary + 4].map(seq => ({ layerId: 'ink', seq }))
    const due = (count: number) => snapshotDemand(boundary + 5, new Map([['ink',versions[count-1].seq]]),
      { coverage: new Map() }, versions.slice(0,count))
    expect(due(1).has('ink')).toBe(true)
    expect(due(2).size).toBe(0)
  }
})

it('rescues a twice invalidated checkpoint once, without rebaking healthy layers', () => {
  const versions = [100, 101].map(seq => ({ layerId: 'ink', seq }))
  const due = (head: number, selected: number) => snapshotDemand(head,
    new Map([['ink', versions.at(-1)!.seq]]), { coverage: new Map([['ink', selected]]) }, versions)
  expect(due(149, 25).size).toBe(0)
  expect(due(150, 101).size).toBe(0)
  expect(due(150, 25).has('ink')).toBe(true)
  expect(due(156, 25).has('ink')).toBe(true)
  versions.push({ layerId: 'ink', seq: 156 })
  expect(due(199, 25).size).toBe(0)
  expect(due(200, 156).has('ink')).toBe(true)
})
