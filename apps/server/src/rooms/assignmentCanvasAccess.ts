import { hasBoardInvitationAccess } from './classroom.js'
import { prisma } from '../db/prisma.js'
import { mayReadBoardContent } from './boardContentAccess.js'
import { canDrawOnBoard, canSeeBoard } from './lessons.js'

/** Resolve a folder against the lesson the viewer joined. The lesson check
 * also covers blocked members and password grants for snapshot requests. */
export async function assignmentCanvasAccess(lessonId: string, folderId: string, userId: string) {
  if (!await mayReadBoardContent(lessonId, userId)) return null
  const folder = await prisma.assignmentCanvasFolder.findFirst({
    where: { id: folderId, assignment: { lessonId } },
    select: {
      id: true, ownerId: true, name: true, assignmentId: true,
      assignment: {
        select: {
          lesson: {
            select: { ownerId: true, classVisibility: true, spotlightBoardId: true, closedAt: true },
          },
        },
      },
    },
  })
  if (!folder) return null
  const { assignment: { lesson }, ...canvas } = folder
  const board = { id: canvas.id, boardOwnerId: canvas.ownerId }
  if (!canSeeBoard(userId, { board, lesson }) && !hasBoardInvitationAccess(lessonId, folderId, userId)) return null
  return { canvas, canDraw: lesson.closedAt === null && canDrawOnBoard(userId, board, lesson.ownerId) }
}
