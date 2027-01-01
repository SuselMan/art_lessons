// The reader never observed a stable head. This is transient contention,
// unlike a missing dependency or a storage error.
export class SnapshotHistoryBusy extends Error {
  constructor() { super('Snapshot history changed during join preparation') }
}
