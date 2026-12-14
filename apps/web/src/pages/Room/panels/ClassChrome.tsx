import { useEffect } from 'react'

import { listenForChimeActivation } from '../../../lib/sound/raisedHandChime'
import { useRoomStore } from '../../../stores/roomStore'
import { useT } from '../../../i18n'
import type { BoardPreview } from '../useBoardPreviews'
import type { useBoardActions } from '../useBoardActions'
import type { useClassView } from '../useClassView'
import { ClassGrid } from './ClassGrid'
import { FloatingPill } from './VoiceControls'
import type { useRoomVoice } from '../useRoomVoice'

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
  const t = useT()
  const boardId = useRoomStore(s => s.assignmentCanvasId ?? s.boardId)
  const lessonId = useRoomStore(s => s.lessonId)
  const participants = useRoomStore(s => s.participants)
  const boards = useRoomStore(s => s.boards)
  const assignments = useRoomStore(s => s.assignments)
  const myUserId = useRoomStore(s => s.userId)
  const { showTeacherChip, chipText, setGridAssignmentId, gridAssignment, canOpenGrid, gridTiles,
    openClassBoard, teacherBoard, setHandRaised, inviteClass, currentBoardSummary, onPersonalBoard, barTiles, stepInGrid, myHandRaised } = classView
  useEffect(() => {
    if (isOwner && lessonId) return listenForChimeActivation()
  }, [isOwner, lessonId])
  const handAction = lessonId && connected && !isOwner
    ? { raised: myHandRaised, toggle: () => setHandRaised(!myHandRaised) }
    : undefined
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
        {(voiceJoined || handAction) && <FloatingPill voice={voice} openSoundSettings={openSoundSettings} handAction={handAction} />}
      </>
    )
  }

  const returnAction = uiHidden ? undefined
    : isOwner && boardId && teacherBoard && boardId !== teacherBoard
      ? { label: t('class.returnToTeacherBoard'), onReturn: () => openClassBoard(teacherBoard) }
      : showTeacherChip && chipText !== null
        ? { label: chipText, onReturn: returnToTeacher }
        : undefined
  if (!voiceJoined && !canInvite && !navigation && !returnAction && !handAction) return null

  return (
    <FloatingPill voice={voice} openSoundSettings={openSoundSettings}
      handAction={handAction} onInvite={canInvite ? inviteClass : undefined} navigation={navigation} returnAction={returnAction} />
  )
}
