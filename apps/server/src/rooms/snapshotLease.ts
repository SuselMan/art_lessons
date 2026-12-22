import { randomUUID } from 'node:crypto'
import { rooms } from './roomRegistry.js'

// Ownership is per browser, including two tabs with the same account. The
// journal and stored coverage determine demand again after eviction or crash.
// A slow upload may finish after exclusivity ends. A new claim replaces
// the token immediately, even during this bounded completion grace period.
const COMPLETION_GRACE_MS = 45_000
const leases = new WeakMap<object, { user: string; client: string; token: string; until: number; floor: number }>()
export function claimSnapshot(room: string, user: string, client: string, now = Date.now()) {
  const record = rooms.get(room)
  if (!record || !client || client.length > 100) return null
  const old = leases.get(record)
  if (old && old.until > now) return old.user === user && old.client === client ? old.token : null
  const token = randomUUID()
  leases.set(record, { user, client, token, until: now + 15_000, floor: record.nextSeq - 1 })
  return token
}

export function acceptsSnapshot(room: string, user: string, token: string, now = Date.now()) {
  const record = rooms.get(room)
  const lease = record && leases.get(record)
  return !!lease && lease.user === user && lease.token === token && lease.until + COMPLETION_GRACE_MS > now
}

export function releaseSnapshot(room: string, token: string) {
  const record = rooms.get(room)
  if (record && leases.get(record)?.token === token) leases.delete(record)
}

export function snapshotLeaseFloor(room: string, token: string) {
  const record = rooms.get(room)
  const lease = record && leases.get(record)
  return lease && lease.token === token && lease.until + COMPLETION_GRACE_MS > Date.now() ? lease.floor : undefined
}

export function snapshotBusy(room: string) {
  const record = rooms.get(room)
  return !!record && (leases.get(record)?.until ?? 0) > Date.now()
}
