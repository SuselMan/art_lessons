import type { BoardPreview } from '../useBoardPreviews'
import clsx from 'clsx'
import type { RefObject } from 'react'
import type { RoomSocket } from '../net/roomSocket'

import { useRoomStore } from '../../../stores/roomStore'
import type { useBoardActions } from '../useBoardActions'
import type { useClassView } from '../useClassView'
import { TeacherChip } from './BoardStrip'
import { ClassBar, ClassGrid } from './ClassGrid'
import styles from '../Room.module.css'

export interface ClassChromeProps {
  /** Minimal UI's hidden chrome (#99). */
  uiHidden: boolean
  socketRef: RefObject<RoomSocket | null>
  previews: ReadonlyMap<string, BoardPreview>
  isOwner: boolean
  /** The phone shell (#512), which only watches. */
  compact: boolean
  classView: ReturnType<typeof useClassView>
  returnToTeacher: ReturnType<typeof useBoardActions>['returnToTeacher']
  toggleAnnotationMode: (next: boolean) => void
}

/** (#176, #595, #493) The lesson's chrome between the header and the canvas:
 *  the "teacher is on …" chip, the teacher's bar on a
 *  student's board, and the class grid over the canvas. Out of Room; what the
 *  store owns is read here, and the class view comes from its hook. */
export function ClassChrome({
  uiHidden, isOwner, compact, classView, socketRef, previews, returnToTeacher, toggleAnnotationMode,
}: ClassChromeProps) {
  const knownLessonId = useRoomStore(s => s.lessonId)
  const boardId = useRoomStore(s => s.assignmentCanvasId ?? s.boardId)
  const spotlightBoardId = useRoomStore(s => s.spotlightBoardId)
  const activeAssignmentId = useRoomStore(s => s.activeAssignmentId)
  const annotationMode = useRoomStore(s => s.annotationMode)
  const {
    teacherBoard, showTeacherChip, chipText, onPersonalBoard, currentBoardSummary,
    gridAssignmentId, setGridAssignmentId, barTiles, stepInGrid, setSpotlight, gridAssignment, canOpenGrid, gridTiles,
    openClassBoard, setClassLocation, setHandRaised,
  } = classView
  return (
    <>
      {knownLessonId && teacherBoard !== undefined && (
        <div className={clsx(uiHidden && styles.uiHidden)}>
          {showTeacherChip && chipText !== null && (
            <TeacherChip
              text={chipText}
              onReturn={returnToTeacher}
            />
          )}
          {/* (#595) The teacher's bar on a student's board. Takes the chip's
              place — the teacher never has one. */}
          {isOwner && onPersonalBoard && currentBoardSummary && !compact && gridAssignmentId === null && (
            <ClassBar
              name={currentBoardSummary.name}
              lit={spotlightBoardId === currentBoardSummary.id}
              canStep={barTiles.length > 1}
              annotating={annotationMode}
              onGrid={() => setGridAssignmentId(currentBoardSummary.assignmentId ?? null)}
              onReturnToOwn={() => openClassBoard(teacherBoard)}
              onStep={stepInGrid}
              onSpotlight={() => setSpotlight(spotlightBoardId === currentBoardSummary.id ? null : currentBoardSummary.id)}
              onAnnotatingChange={next => toggleAnnotationMode(next)}
            />
          )}
        </div>
      )}

      {/* (#595) The class grid, over the canvas — see ClassGrid's own note. */}
      {gridAssignment && canOpenGrid && (
        <ClassGrid
          assignment={gridAssignment}
          socketRef={socketRef} previews={previews}
          isCurrent={gridAssignment.id === activeAssignmentId}
          tiles={gridTiles}
          isTeacher={isOwner}
          currentId={boardId}
          spotlightBoardId={spotlightBoardId}
          onOpen={openClassBoard}
          onClose={() => setGridAssignmentId(null)}
          onGather={() => setClassLocation(null)}
          onSendHere={() => setClassLocation(gridAssignment.id)}
          onSpotlight={setSpotlight}
          onLowerHand={whose => setHandRaised(false, whose)}
        />
      )}
    </>
  )
}
