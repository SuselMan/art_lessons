import type { Operation, RejectReason } from '@grafetto/shared'

import { prisma } from '../db/prisma.js'

/** After authorization against the lesson and folder, read a consistent
 * prefix. A caller can use the returned watermark to start its live stream. */
const HISTORY_PAGE_SIZE = 128

export async function readAssignmentCanvasHistory(folderId: string, afterSeq: number) {
  const folder = await prisma.assignmentCanvasFolder.findUnique({
    where: { id: folderId },
    select: { nextSeq: true },
  })
  if (!folder) return null
  const watermark = folder.nextSeq - 1
  const rows = await prisma.assignmentCanvasOperation.findMany({
    where: { folderId, seq: { gt: afterSeq, lte: watermark } },
    orderBy: { seq: 'asc' },
    take: HISTORY_PAGE_SIZE,
    select: { data: true },
  })
  return { watermark, operations: rows.map(row => row.data as Operation) }
}

/** Persist an already authorized operation. The row lock serializes writers
 * in this folder, and the cursor advances only when the operation commits. */
type AppendResult =
  | { operation: Operation; duplicate: boolean }
  | { reason: RejectReason }

export function appendAssignmentCanvasOperation(
  folderId: string,
  op: Operation,
  validate: (history: Operation[], nextSeq: number) => RejectReason | null,
): Promise<AppendResult> {
  return prisma.$transaction(async tx => {
    const [folder] = await tx.$queryRaw<{ nextSeq: number }[]>`
      SELECT "nextSeq" FROM "AssignmentCanvasFolder" WHERE id = ${folderId} FOR UPDATE
    `
    if (!folder) return { reason: 'target_gone' }
    const existing = await tx.assignmentCanvasOperation.findUnique({
      where: { id: op.id },
      select: { folderId: true, userId: true, data: true },
    })
    if (existing) {
      return existing.folderId === folderId && existing.userId === op.userId
        ? { operation: existing.data as Operation, duplicate: true }
        : { reason: 'invalid_operation' }
    }

    // Gate admission needs structural edits, locks and the authors/order
    // of other operations to fold undo. Pixel payloads are only for replay.
    const history = await tx.$queryRaw<{ data: Operation }[]>`
      SELECT CASE
        WHEN "data"->>'type' IN (
          'annotation_add', 'annotation_update', 'annotation_delete', 'paper_dry', 'folder_add', 'layer_add', 'layer_delete', 'layer_merge', 'layer_duplicate',
          'layer_move', 'layer_visibility', 'layer_style', 'layer_opacity', 'layer_transform', 'layer_lock', 'layer_owner_lock', 'operation_undo', 'operation_redo', 'operation_revoke'
        ) THEN "data"
        ELSE jsonb_build_object('type', "data"->>'type', 'id', "id", 'userId', "userId",
          'seq', "seq", 'tool', "data"->>'tool', 'brushSource', jsonb_build_object('projection', "data"#>'{brushSource,projection}'), 'layerId', "data"->>'layerId')
      END AS data
      FROM "AssignmentCanvasOperation"
      WHERE "folderId" = ${folderId}
      ORDER BY "seq"
    `
    const reason = validate(history.map(row => row.data), folder.nextSeq)
    if (reason) return { reason }

    const stamped = { ...op, seq: folder.nextSeq }
    await tx.assignmentCanvasOperation.create({
      data: { id: op.id, folderId, seq: stamped.seq, userId: stamped.userId, data: stamped },
    })
    await tx.assignmentCanvasFolder.update({
      where: { id: folderId },
      data: { nextSeq: { increment: 1 } },
    })
    return { operation: stamped, duplicate: false }
  })
}
