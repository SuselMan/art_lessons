import type { BoardPreview } from '../useBoardPreviews'
import { DEFAULT_PAPER_COLORS } from '@grafetto/shared'
import { TeacherMonitor } from './TeacherMonitor'
import { useMemo, useState, type ComponentProps, type RefObject } from 'react'
import clsx from 'clsx'

import type { OperationDraft } from '@grafetto/shared'

import { ColorFlyoutBody, type ColorFlyoutContent } from '../../../components/ColorFlyout'
import { LayerPanel } from '../../../components/LayerPanel'
import { SidePanel, type SidePanelTab } from '../../../components/SidePanel'
import { useT } from '../../../i18n'
import { useSettingsStore } from '../../../stores/settingsStore'
import { useRoomStore } from '../../../stores/roomStore'
import type { JoinQueue } from '../net/joinQueue'
import type { useBoardActions } from '../useBoardActions'
import type { useClassView } from '../useClassView'
import type { useLayerPanelBridge } from '../useLayerPanelBridge'
import { BoardStrip } from './BoardStrip'
import { ClassPlaces } from './ClassPlaces'
import { ParticipantsPanel, ParticipantsRoomActions } from './ParticipantsPanel'
import { VoiceControls } from './VoiceControls'
import type { useRoomVoice } from '../useRoomVoice'
import { ToolSettingsTab } from './ToolSettingsTab'
import styles from '../Room.module.css'

export type SidePanelId = 'layers' | 'color' | 'participants' | 'boards' | 'toolSettings'

type ClassView = ReturnType<typeof useClassView>

export interface RoomSidePanelProps {
  connected: boolean
  panelRef: RefObject<HTMLDivElement | null>
  voice: ReturnType<typeof useRoomVoice>
  /** Minimal UI's hidden chrome (#99). */
  uiHidden: boolean
  active: SidePanelId | null
  onSelect: (id: SidePanelId | null) => void
  isOwner: boolean
  dispatchOp: (draft: OperationDraft) => void
  layerPanelBridge: ReturnType<typeof useLayerPanelBridge>
  /** (#574) Opens the filter dialog on a layer. */
  onLayerAction?: (action: 'text' | 'newText' | 'liquify') => void
  onOpenFilters: (layerId: string) => void
  colorContent: ColorFlyoutContent
  joinQueue: JoinQueue
  classView: Pick<ClassView,
    | 'stripList' | 'teacherBoard' | 'ownBoards' | 'canOpenGrid' | 'assignmentBusy' | 'handsUp' | 'workOf'
    | 'startAssignment' | 'setGridAssignmentId' | 'setHandRaised' | 'openClassBoard' | 'gridAssignmentId' | 'currentBoardSummary'>
  previews: ReadonlyMap<string, BoardPreview>
  compact: boolean
  boardActions: ReturnType<typeof useBoardActions>
  pendingBoardId: string | null
  toggleRoomFrozen: () => void
  toggleParticipantFrozen: ComponentProps<typeof ParticipantsPanel>['onToggleFreeze']
  onExpandColor: ComponentProps<typeof ToolSettingsTab>['onExpandColor']
  onShapeFrameChange: ComponentProps<typeof ToolSettingsTab>['onShapeFrameChange']
}

/** (#493) The side panel: layers, colour, the class and the tool's full
 *  settings. Room renders it only outside the compact shell (#512).
 *
 *  #99: wrapped rather than passing a className into SidePanel — the wrapper
 *  is a positioned overlay (see .layerPanelWrap) that only fades in/out, so
 *  the panel stays mounted (no lost focus/state) and the canvas underneath
 *  never resizes, same as header/toolbar.
 *
 *  What the store owns — the layer state and solo, the roster, the lesson's
 *  boards and assignments — is read here; what Room derives comes in. */
export function RoomSidePanel({
  connected, panelRef, voice, uiHidden, active, onSelect, isOwner, dispatchOp, layerPanelBridge, onLayerAction, onOpenFilters, colorContent, joinQueue,
  classView, previews, compact, boardActions, pendingBoardId, toggleRoomFrozen, toggleParticipantFrozen, onExpandColor, onShapeFrameChange,
}: RoomSidePanelProps) {
  const t = useT()
  const [monitorOpen, setMonitorOpen] = useState(false)
  const handedness = useSettingsStore(s => s.handedness)
  const room = useRoomStore(s => s.room)
  const layerState = useRoomStore(s => s.layerState)
  const setLayerStateLocal = useRoomStore(s => s.setLayerStateLocal)
  // (#557) The layer solo: private view state like `annotationsHidden`,
  // applied to the engine as a display filter (see useLayerStateSync).
  const soloIds = useRoomStore(s => s.soloIds)
  const setSoloIds = useRoomStore(s => s.setSoloIds)
  const participants = useRoomStore(s => s.participants)
  const layerDrawers = useRoomStore(s => s.layerDrawers)
  const myUserId = useRoomStore(s => s.userId)
  const roomFrozen = useRoomStore(s => s.roomFrozen)
  const knownLessonId = useRoomStore(s => s.lessonId)
  const boardId = useRoomStore(s => s.boardId)
  const boards = useRoomStore(s => s.boards)
  const assignments = useRoomStore(s => s.assignments)
  const activeAssignmentId = useRoomStore(s => s.activeAssignmentId)
  const handsRaised = useRoomStore(s => s.handsRaised)
  const {
    stripList, teacherBoard, ownBoards, canOpenGrid, assignmentBusy, handsUp, workOf, startAssignment,
    setGridAssignmentId, setHandRaised, openClassBoard, gridAssignmentId, currentBoardSummary,
  } = classView
  const selectedAssignmentId = gridAssignmentId ?? currentBoardSummary?.assignmentId ?? null
  const presence = new Map<string | null, string[]>()
  for (const participant of participants) {
    const location = boards.find(board => board.id === participant.boardId)
    const key = participant.assignmentId ?? location?.assignmentId ?? null
    const names = presence.get(key) ?? []
    names.push(participant.name)
    presence.set(key, names)
  }

  // Layer id → the colours of the peers drawing into it, for the layer
  // panel's outline. A peer without a roster entry (left a moment ago, the
  // entry already gone) simply has no colour to show and drops out.
  const layerDrawerColors = useMemo(() => {
    const colorOf = new Map(participants.map(p => [p.userId, p.color]))
    const out: Record<string, string[]> = {}
    for (const [layerId, userIds] of Object.entries(layerDrawers)) {
      const colors = userIds.flatMap(u => colorOf.get(u) ?? [])
      if (colors.length) out[layerId] = colors
    }
    return out
  }, [layerDrawers, participants])

  const { selectBoard, boardBusy, addBoard, renameBoardAction, moveBoard, removeBoard } = boardActions
  const boardsTab: SidePanelTab<SidePanelId> = {
    id: 'boards', icon: 'auto_stories', title: t('boards.title'),
    content: knownLessonId && teacherBoard !== undefined && (
      <BoardStrip
        boards={stripList} previews={previews}
        lessonId={knownLessonId}
        currentId={pendingBoardId ?? boardId}
        teacherId={teacherBoard}
        participants={participants}
        canEdit={isOwner && !compact}
        offline={!connected}
        busy={boardBusy}
        onSelect={selectBoard}
        onCreate={addBoard}
        onRename={renameBoardAction}
        onMove={moveBoard}
        onDelete={removeBoard}
      />
    ),
  }

  const classTab: SidePanelTab<SidePanelId> = {
    // (#328) Who's in the room, their live status, and the owner's
    // moderation actions on each of them — plus the room-wide
    // freeze in this tab's own header, which is where it moved to
    // from the top bar.
    // (#595, ADR 015 §11) The Class tab: where the class is, the
    // lesson's assignments, and the people in it.
    id: 'participants', icon: 'group', title: t('room.panel.class'),
    badge: isOwner ? joinQueue.requests.length : 0,
    notification: isOwner && handsUp > 0,
    badgeLabel: [
      joinQueue.requests.length > 0 ? t('room.joinQueue.badge', { n: joinQueue.requests.length }) : null,
      handsUp > 0 && isOwner ? t('class.handsBadge', { n: handsUp }) : null,
    ].filter(Boolean).join(' · '),
    headerActions: (
      <div className={styles.liveControls} inert={!connected} aria-disabled={!connected}>
        <ParticipantsRoomActions
          isOwner={isOwner && !boards.find(b => b.id === boardId)?.ownerId}
          roomFrozen={roomFrozen}
          onToggleRoomFrozen={toggleRoomFrozen}
        />
      </div>
    ),
    content: (
      <div className={styles.liveControls} inert={!connected} aria-disabled={!connected}>
        <VoiceControls voice={voice} />
        {knownLessonId && teacherBoard !== undefined && (
          <ClassPlaces
            isTeacher={isOwner}
            assignments={assignments}
            activeAssignmentId={selectedAssignmentId}
            presence={presence}
            busy={assignmentBusy}
            defaultName={t('class.defaultName', { n: assignments.length + 1 })}
            onStart={startAssignment}
            onAssignment={assignmentId => {
              if (canOpenGrid) setGridAssignmentId(assignmentId)
              else {
                const own = ownBoards.get(assignmentId)
                if (own) openClassBoard(own)
              }
            }}
            onTeacherBoard={() => openClassBoard(teacherBoard)}
            onMonitor={!isOwner ? () => setMonitorOpen(true) : undefined}
          />
        )}
        <ParticipantsPanel
          participants={participants}
          voiceMembers={voice.members}
          voiceSpeakers={voice.speakers}
          boards={boards}
          assignments={assignments}
          teacherBoardId={teacherBoard}
          myUserId={myUserId}
          isOwner={isOwner}
          onToggleFreeze={toggleParticipantFrozen}
          joinRequests={joinQueue.requests}
          resolvingRequestId={joinQueue.resolvingId}
          onResolveJoinRequest={joinQueue.resolve}
          handsRaised={handsRaised}
          onLowerHand={whose => setHandRaised(false, whose)}
          previews={previews}
          selectedAssignmentId={selectedAssignmentId}
          activeAssignmentId={activeAssignmentId}
          workOf={userId => selectedAssignmentId ? boards.find(board => board.assignmentId === selectedAssignmentId && board.ownerId === userId)?.id : workOf(userId)}
          onOpenWork={openClassBoard}
        />
      </div>
    ),
  }

  return (
    <div ref={uiHidden ? undefined : panelRef} className={clsx(styles.layerPanelWrap, gridAssignmentId && canOpenGrid && styles.gallerySidePanel, uiHidden && styles.uiHidden, styles.strokeBlockable)}>
      {!isOwner && knownLessonId && teacherBoard && (
        <TeacherMonitor lessonId={knownLessonId} boardId={teacherBoard} open={monitorOpen}
          onClose={() => setMonitorOpen(false)}
          onOpenBoard={() => {
            openClassBoard(teacherBoard)
            setMonitorOpen(false)
          }}
        />
      )}
      <SidePanel
        side={(gridAssignmentId && canOpenGrid) || handedness === 'left' ? 'left' : 'right'}
        active={active}
        onSelect={onSelect}
        tabs={compact ? [...(stripList.length >= 2 ? [boardsTab] : []), classTab] : [
          {
            id: 'layers', icon: 'layers', title: t('room.panel.layers'),
            content: (
              <LayerPanel
                key={boardId} offline={!connected}
                initialBackgroundColor={room?.paperColor ?? DEFAULT_PAPER_COLORS[room?.paper ?? 'flat']}
                layerState={layerState} onChange={setLayerStateLocal} onOp={dispatchOp}
                isOwner={isOwner} {...layerPanelBridge}
                soloIds={soloIds} onSoloChange={setSoloIds}
                drawerColors={layerDrawerColors}
                onLayerAction={onLayerAction}
                onOpenFilters={onOpenFilters}
              />
            ),
          },
          {
            // (#542) The colour surface, always here. Not the old Color tab
            // back: that one had contents of its own, and this renders the
            // very same `ColorFlyoutBody` the popover does — one surface in
            // two presentations, which is what the issue asked for.
            //
            // It earns the strip's space on the tools that mix: stroke,
            // nudge the colour, stroke again is a loop, and a popover has
            // to be reopened for every nudge while hiding both the canvas
            // and the quick settings under it — on the watercolour, that is
            // the Water and Pigment sliders, the other half of mixing.
            id: 'color', icon: 'palette', title: t('room.panel.color'),
            content: <ColorFlyoutBody {...colorContent} />,
          },
          classTab,
          boardsTab,
          {
            // #197: full settings for the *currently active* tool, same
            // TOOL_SCHEMAS/SettingField data + component the toolbar's
            // quick-access row uses (#196) — this tab just renders every
            // field, not only the quickAccess-flagged ones.
            id: 'toolSettings', icon: 'tune', title: t('room.panel.toolSettings'),
            content: <ToolSettingsTab onExpandColor={onExpandColor} onShapeFrameChange={onShapeFrameChange} />,
          },
        ]}
      />
    </div>
  )
}
