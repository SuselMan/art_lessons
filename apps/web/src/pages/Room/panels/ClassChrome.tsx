import clsx from 'clsx'

import { useRoomStore } from '../../../stores/roomStore'
import type { BoardPreview } from '../useBoardPreviews'
import type { useBoardActions } from '../useBoardActions'
import type { useClassView } from '../useClassView'
import { TeacherChip } from './BoardStrip'
import { ClassGrid } from './ClassGrid'
import { FloatingPill } from './VoiceControls'
import type { useRoomVoice } from '../useRoomVoice'
import styles from '../Room.module.css'

interface ClassChromeProps {
  uiHidden: boolean
  previews: ReadonlyMap<string, BoardPreview>
  isOwner: boolean
  connected: boolean
  voice: ReturnType<typeof useRoomVoice>
  openSoundSettings: () => void
  classView: ReturnType<typeof useClassView>
  returnToTeacher: ReturnType<typeof useBoardActions>['returnToTeacher']
}

export function ClassChrome({ uiHidden, isOwner, connected, classView, previews, returnToTeacher, voice, openSoundSettings }: ClassChromeProps) {
  const boardId = useRoomStore(s => s.assignmentCanvasId ?? s.boardId)
  const lessonId = useRoomStore(s => s.lessonId)
  const participants = useRoomStore(s => s.participants)
  const boards = useRoomStore(s => s.boards)
  const assignments = useRoomStore(s => s.assignments)
  const myUserId = useRoomStore(s => s.userId)
  const { showTeacherChip, chipText, setGridAssignmentId, gridAssignment, canOpenGrid, gridTiles,
    openClassBoard, setHandRaised, inviteClass, currentBoardSummary, onPersonalBoard, barTiles, stepInGrid } = classView
  const voiceJoined = voice.enabled && voice.status === 'joined'
  const canInvite = Boolean(lessonId && isOwner && connected)
  const assignmentId = currentBoardSummary?.assignmentId
  const navigation = canOpenGrid && onPersonalBoard && currentBoardSummary && assignmentId
    ? {
        name: currentBoardSummary.name,
        canStep: barTiles.length > 1,
        onGrid: () => setGridAssignmentId(assignmentId),
        onStep: stepInGrid,
      }
    : undefined

  if (gridAssignment && canOpenGrid) {
    return (
      <>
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
        {voiceJoined && <FloatingPill voice={voice} openSoundSettings={openSoundSettings} />}
      </>
    )
  }

  return (
    <>
      {showTeacherChip && chipText !== null && (
        <div className={clsx(uiHidden && styles.uiHidden)}>
          <TeacherChip text={chipText} onReturn={returnToTeacher} />
        </div>
      )}
      {(voiceJoined || canInvite || navigation) && (
        <FloatingPill voice={voice} openSoundSettings={openSoundSettings}
          onInvite={canInvite ? inviteClass : undefined} navigation={navigation} />
      )}
    </>
  )
}
