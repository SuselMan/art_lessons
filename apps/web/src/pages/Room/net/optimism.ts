import type { Operation } from '@grafetto/shared'

// Reviewed operations always wait for the server, including on pending layers.
export function isLocalIslandSafe(op: Operation, pendingIds: ReadonlySet<string>): boolean {
  switch (op.type) {
    // A clear must refer to the version reviewed before the dialog opened.
    case 'layer_clear': return false
    case 'layer_delete': return false
    case 'layer_move':
    case 'layer_merge':
    case 'layer_duplicate': return false
    case 'layer_transform': return op.transforms.every(t => pendingIds.has(t.layerId))
    default: return true
  }
}
