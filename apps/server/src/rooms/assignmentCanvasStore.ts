import type { Operation } from '@grafetto/shared'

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
export function appendAssignmentCanvasOperation(folderId: string, op: Operation) {
  return prisma.$transaction(async tx => {
    const [folder] = await tx.$queryRaw<{ nextSeq: number }[]>`
      SELECT "nextSeq" FROM "AssignmentCanvasFolder" WHERE id = ${folderId} FOR UPDATE
    `
    if (!folder) return null
    const existing = await tx.assignmentCanvasOperation.findUnique({
      where: { id: op.id },
      select: { folderId: true, userId: true, data: true },
    })
    if (existing) {
      return existing.folderId === folderId && existing.userId === op.userId
        ? existing.data as Operation : null
    }

    const stamped = { ...op, seq: folder.nextSeq }
    await tx.assignmentCanvasOperation.create({
      data: { id: op.id, folderId, seq: stamped.seq, userId: stamped.userId, data: stamped },
    })
    await tx.assignmentCanvasFolder.update({
      where: { id: folderId },
      data: { nextSeq: { increment: 1 } },
    })
    return stamped
  })
}
