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
    const second = claimSnapshot('lease-room', 'user', 'b', 16000)!
    expect(second).not.toBe(first)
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
