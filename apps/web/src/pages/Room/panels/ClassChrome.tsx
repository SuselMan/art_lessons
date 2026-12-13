import clsx from 'clsx'

import { useRoomStore } from '../../../stores/roomStore'
import type { BoardPreview } from '../useBoardPreviews'
import type { useBoardActions } from '../useBoardActions'
import type { useClassView } from '../useClassView'
import { TeacherChip } from './BoardStrip'
import { ClassGrid } from './ClassGrid'
import styles from '../Room.module.css'

interface ClassChromeProps {
  uiHidden: boolean
  previews: ReadonlyMap<string, BoardPreview>
  isOwner: boolean
  classView: ReturnType<typeof useClassView>
  returnToTeacher: ReturnType<typeof useBoardActions>['returnToTeacher']
}

export function ClassChrome({ uiHidden, isOwner, classView, previews, returnToTeacher }: ClassChromeProps) {
  const boardId = useRoomStore(s => s.assignmentCanvasId ?? s.boardId)
  const participants = useRoomStore(s => s.participants)
  const boards = useRoomStore(s => s.boards)
  const assignments = useRoomStore(s => s.assignments)
  const myUserId = useRoomStore(s => s.userId)
  const { showTeacherChip, chipText, setGridAssignmentId, gridAssignment, canOpenGrid, gridTiles,
    openClassBoard, setHandRaised } = classView

  if (gridAssignment && canOpenGrid) {
    return (
      <ClassGrid
        assignment={gridAssignment}
        previews={previews}
        tiles={gridTiles}
        isTeacher={isOwner}
        myUserId={myUserId}
        participants={participants}
        boards={boards}
        assignments={assignments}
        currentId={boardId}
        onOpen={openClassBoard}
        onClose={() => setGridAssignmentId(null)}
        onLowerHand={whose => setHandRaised(false, whose)}
      />
    )
  }

  return showTeacherChip && chipText !== null && (
    <div className={clsx(uiHidden && styles.uiHidden)}>
      <TeacherChip text={chipText} onReturn={returnToTeacher} />
    </div>
  )
}
