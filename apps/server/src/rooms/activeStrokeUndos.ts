import type { Operation } from '@grafetto/shared'
import { prisma } from '../db/prisma.js'

type Stroke = Extract<Operation, { type: 'stroke' }>

// Undo names the last chunk, redo can name the first. Resolve both to
// the same author + gesture. A new edit branches only its author's log.
export function activeStrokeUndos(roomId: string, head: number, target?: Stroke, expected: 'operation_undo' | 'operation_redo' = 'operation_undo') {
  return prisma.$queryRaw<{ seq: number; firstUndo: number | null; data: Operation }[]>`
    WITH latest AS (
      SELECT DISTINCT ON (s."userId", s.data->>'strokeId',
          CASE WHEN s.data->>'strokeId' IS NULL THEN s.id END)
        c.seq, c.type, c.data, s."userId",
        MIN(c.seq) FILTER (WHERE c.type = 'operation_undo') OVER (
          PARTITION BY s."userId", s.data->>'strokeId',
            CASE WHEN s.data->>'strokeId' IS NULL THEN s.id END
        ) AS "firstUndo"
      FROM "Operation" c
      JOIN "Operation" s ON s.id = c.data->>'targetOpId' AND s."roomId" = c."roomId"
      WHERE c."roomId" = ${roomId} AND c.seq <= ${head} AND c.seq > ${target?.seq ?? 0}
        AND c.type IN ('operation_undo','operation_redo','operation_revoke')
        AND s.type = 'stroke' AND s.seq < c.seq
        AND (c.type = 'operation_revoke' OR c."userId" = s."userId")
        AND (${target?.userId ?? null}::text IS NULL OR
          (s."userId" = ${target?.userId ?? null} AND
            (s.id = ${target?.id ?? null} OR s.data->>'strokeId' = ${target?.strokeId ?? null})))
      ORDER BY s."userId", s.data->>'strokeId',
        CASE WHEN s.data->>'strokeId' IS NULL THEN s.id END, c.seq DESC
    )
    SELECT seq, data, "firstUndo" FROM latest u
    WHERE u.type = ${expected} AND NOT EXISTS (
      SELECT 1 FROM "Operation" edit
      WHERE edit."roomId" = ${roomId} AND edit."userId" = u."userId"
        AND edit.seq > u.seq AND edit.seq <= ${head}
        AND edit.type NOT IN ('operation_undo','operation_redo','operation_revoke','paper_dry')
    )
  `
}
