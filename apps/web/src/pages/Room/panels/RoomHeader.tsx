import { useCallback, useEffect, useState, type Dispatch, type RefObject, type SetStateAction } from 'react'
import type { OperationDraft } from '@grafetto/shared'
import { createPortal } from 'react-dom'
import { OptionGroup } from '../../../components/OptionGroup'
import { PrecisionSlider } from '../../../components/PrecisionSlider'
import slider from '../../../components/SettingsPanel/SoundTab.module.css'
import { usePopupAnchor } from '../../../lib/input/usePopupAnchor'
import type { ColorFlyoutContent } from '../../../components/ColorFlyout'
import { GridDialog } from './GridDialog'
import { SheetDialog } from './SheetDialog'
import clsx from 'clsx'

import { openFeedback } from '../../../components/Feedback/openFeedback'
import { Modal } from '../../../components/Modal'
import { Button } from '../../../components/Button'
import dialog from './SheetDialog.module.css'
import { Icon } from '../../../components/Icon'
import { Logo } from '../../../components/Logo'
import { Menu, type MenuAction } from '../../../components/Menu'
import { useConfirmDialog } from '../../../components/ConfirmDialog/useConfirmDialog'
import type { PencilEngineAPI } from '../../../engine'
import { useLocale, useT } from '../../../i18n'
import { renameRoom } from '../../../lib/api/api'
import {
  isFullscreenSupported, subscribeFullscreenChange, toggleFullscreen as toggleFullscreenOn,
} from '../../../lib/browser/fullscreen'
import { formatHotkeyLabel } from '../../../lib/input/hotkeys'
import type { useDragToAdjust } from '../../../lib/input/useDragToAdjust'
import { useShareRoom } from '../../../components/RoomAccessControl/useShareRoom'
import { useRoomStore } from '../../../stores/roomStore'
import { useSettingsStore } from '../../../stores/settingsStore'
import { useReviewSharing } from './useReviewSharing'
import { SyncIndicator } from '../status/SyncIndicator'
import type { Viewport } from '../viewport/useViewport'
import styles from '../Room.module.css'

type DragDown = ReturnType<typeof useDragToAdjust>['onPointerDown']

export interface RoomHeaderProps {
  gridAvailable: boolean
  colorContent: ColorFlyoutContent
  openLayerDialog: (action: 'text') => void
  dispatchOp?: (draft: OperationDraft) => unknown
  engineRef: RefObject<PencilEngineAPI | null>
  /** The lesson the name belongs to — the store's, or the URL's until it arrives. */
  lessonId: string | undefined
  isOwner: boolean
  /** Minimal UI's hidden chrome (#99). */
  uiHidden: boolean
  /** The header is too narrow for its toggles, which fold into the menu (#575). */
  narrowHeader: boolean
  /** The phone-sized "annotations only" shell (#512). */
  compact: boolean
  leaveRoom: () => Promise<void>
  roomContentReady: boolean
  connected: boolean
  /** Operations not yet confirmed — the sync indicator's number. */
  pending: number
  angleDeg: number
  onAngleDragDown: DragDown
  setVp: Dispatch<SetStateAction<Viewport>>
  zoomPercent: number
  onZoomDragDown: DragDown
  mirrorView: (axis: 1 | 2) => void
  resetZoom: () => void
  fitCanvas: () => void
  historyBlocked: boolean
  undoAtLimit?: boolean
  handleUndo: () => void
  handleRedo: () => void
  toggleAnnotationMode: (on: boolean) => void
  handleAnnotationPeekDown: (e: React.PointerEvent<HTMLButtonElement>) => void
  handleAnnotationPeekUp: (e: React.PointerEvent<HTMLButtonElement>) => void
  handleAnnotationsToggle: () => void
  /** Whether the board strip can be shown at all (#176). */
  knownLessonId: string | null
  myHandRaised: boolean
  setHandRaised: (raised: boolean) => void
  openSettings: () => void
}

/** (#493) The editor's header: the way out, the lesson's name (renamed in
 *  place by its owner, #216), whether work is reaching the server (#376),
 *  and the controls needed *while drawing* (#320) — rotation and its lock,
 *  zoom, undo/redo, annotations, the board strip, a raised hand
 *  — with fullscreen in the ≡ menu for everything reached for between strokes.
 *
 *  Out of Room's render with what only it uses: the rename draft, fullscreen,
 *  export and session save, the share action, and the toggles that fold into
 *  the menu when the header is narrow. */
export function RoomHeader({
  gridAvailable, colorContent,
  openLayerDialog, dispatchOp, engineRef, lessonId, isOwner, uiHidden, narrowHeader, compact, leaveRoom, connected, pending, roomContentReady,
  angleDeg, onAngleDragDown, setVp, zoomPercent, onZoomDragDown, resetZoom, fitCanvas, mirrorView,
  historyBlocked, undoAtLimit, handleUndo, handleRedo,
  toggleAnnotationMode, handleAnnotationPeekDown, handleAnnotationPeekUp, handleAnnotationsToggle,
  knownLessonId, myHandRaised, setHandRaised,
  openSettings,
}: RoomHeaderProps): React.JSX.Element | null {
  const t = useT()
  const locale = useLocale()
  useEffect(() => {
    if (roomContentReady) window.dispatchEvent(new Event('grafetto:editor'))
  }, [roomContentReady])
  const { alert: showAlert, confirm } = useConfirmDialog()
  const boards = useRoomStore(s => s.boards)
  const [savingProject, setSavingProject] = useState(false)
  const config = useRoomStore(s => s.room)
  const hotkeys = useSettingsStore(s => s.hotkeys)
  const annotationMode = useRoomStore(s => s.annotationMode)
  const annotations = useRoomStore(s => s.annotations)
  const annotationsHidden = useRoomStore(s => s.annotationsHidden)
  const setAnnotationsHidden = useRoomStore(s => s.setAnnotationsHidden)

  // (#460) The header menu's "Share" — same helper the lesson list's ⋮ uses.
  const shareRoom = useShareRoom()
  const reviewShare = useReviewSharing(engineRef)

  // No socket ⇒ every server action below is refused or lost: share/review
  // links and renames need the room to exist online, a raised hand needs the
  // live room. They stay on screen greyed out with the reason, and come back
  // on their own when the socket revives (a local draft room included — see
  // useLocalConnection).
  const offline = !connected

  // #93: fullscreen toggle for the whole page — removes tablet browser chrome
  // (address bar/nav), which eats real estate especially in landscape. iOS
  // Safari doesn't support the Fullscreen API for arbitrary elements, hence the
  // fullscreenEnabled gate below (hide rather than show a button that would
  // throw). What goes fullscreen is `document.documentElement`, not `editorRef`
  // — see toggleFullscreen for why that distinction is load-bearing (#357).
  const [isFullscreen, setIsFullscreen] = useState(false)
  // (#466) Asked through lib/browser/fullscreen rather than read off
  // `document.fullscreenEnabled` directly: on Safari below 16.4 that property
  // does not exist, so this was false and the button was never rendered — on
  // a browser that can do fullscreen perfectly well under the prefixed name.
  const fullscreenSupported = isFullscreenSupported()

  // (#458) The lock beside that readout. What it actually *enforces* lives in
  // useViewport (see holdAngleIfLocked) — a viewport that refuses to change its
  // angle, whoever asks. Here it only decides what the header offers: a locked
  // readout stops being a control and goes back to being a number, so the drag
  // and the quarter-turn click aren't handed a gesture that would do nothing.
  const mirror = useRoomStore(s => s.viewport.mirror ?? 0)
  const rotationLocked = useRoomStore(s => s.rotationLocked)
  const setRotationLocked = useRoomStore(s => s.setRotationLocked)

  // (#211 epic, #216) The same owner-only rename the lesson list offers, in
  // the one place the name is already on screen: click the header label and
  // it becomes the field. Non-null draft *is* the editing state — there is no
  // separate boolean, so the two can't disagree. REST rather than a socket
  // event, same reasoning as reopenRoom above: the name is persisted room
  // metadata, not canvas content, and PATCH /api/rooms/:id is where it lives
  // (roomRoutes.ts, which re-checks ownership — the owner gate here is UI,
  // not a boundary). Deliberately not broadcast: everyone else keeps the name
  // they joined with until their next join, and nothing but this label and
  // the export filename reads it.
  const [renameDraft, setRenameDraft] = useState<string | null>(null)
  const submitRename = useCallback(async () => {
    const draft = renameDraft
    setRenameDraft(null)
    const name = draft?.trim()
    const previous = useRoomStore.getState().room?.name
    if (offline || !lessonId || !name || name === previous) return
    // Optimistic: the field is already gone by now, so the label has to be
    // carrying the new name or the edit reads as having been dropped.
    useRoomStore.getState().setRoomName(name)
    try {
      await renameRoom(lessonId, name)
    } catch {
      if (previous !== undefined) useRoomStore.getState().setRoomName(previous)
      void showAlert({ message: t('room.error.rename') })
    }
  }, [offline, lessonId, renameDraft, showAlert, t])

  // (#357) The document root goes fullscreen, not the editor element.
  //
  // A fullscreen element is rendered in the browser's *top layer*, above every
  // z-index in the page, and nothing outside it is painted at all. Everything
  // this app portals into `<body>` — the layer row's "⋮" menu, every Modal and
  // ConfirmDialog, the notice stack, the tool pickers — is a sibling of the
  // editor rather than a descendant, so with the editor fullscreened all of it
  // silently stopped existing on screen: the menu opened, held state, passed
  // `checkVisibility()`, and was neither visible nor clickable. On a tablet,
  // where fullscreen is the normal way to work, that was half the interface.
  // Fullscreening `documentElement` keeps every portal inside the fullscreen
  // element, including ones added later, and changes nothing about layout —
  // the editor already fills the page.
  //
  // (#466) Both calls go through lib/browser/fullscreen, which fills in the
  // `webkit`-prefixed spelling Safari below 16.4 is limited to.
  const toggleFullscreen = useCallback(() => { void toggleFullscreenOn() }, [])

  // Fullscreen can also be exited by the browser/OS itself (Esc, system
  // gesture) without going through toggleFullscreen — listen rather than
  // trust the button's own click to keep the icon in sync.
  useEffect(() => subscribeFullscreenChange(setIsFullscreen), [])

  const handleExport = useCallback(async () => {
    const engine = engineRef.current
    const blob = await engine?.exportPNG(); if (!blob) return
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href = url; a.download = `${config?.name ?? 'drawing'}.png`; a.click()
    URL.revokeObjectURL(url)
  }, [config, engineRef])

  const [exportOpen, setExportOpen] = useState(false)
  const [gridOpen, setGridOpen] = useState(false)
  const gridShown = useRoomStore(s => !!s.toolSettings.grid.show)
  const setToolSetting = useRoomStore(s => s.setToolSetting)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [recording, setRecording] = useState(false)
  async function recordDrawing(fps: number) {
    const engine = engineRef.current
    if (!engine || !config || recording) return
    const ops = engine.getOperations()
    if (!ops.length) return showAlert({ message: t('room.noHistory') })
    const times = [ops[0], ops[ops.length - 1]].map(op => new Date(op.timestamp).toLocaleString())
    if (!await confirm({ title: t('room.timelapse') + ' · ' + fps + ' fps',
      message: t('room.timelineWarning') + ' ' + times.join(' – '), confirmLabel: t('room.export') })) return
    if (engineRef.current !== engine) return
    setRecording(true)
    try {
      const final = await engine.exportPNG()
      if (!final || engineRef.current !== engine) throw Error('Drawing unavailable')
      const { computeCompositeOrder } = await import('../../../lib/layers/layers')
      const visible = new Set(computeCompositeOrder(useRoomStore.getState().layerState).map(l => l.id))
      const { timelapse } = await import('../../../lib/layers/timelapse')
      const blob = await timelapse(ops, config, visible, final, fps)
      if (!blob.size) throw Error('No frames')
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'drawing.webm'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
    } catch {
      await showAlert({ message: t('room.videoError') })
    } finally { setRecording(false) }
  }

  async function exportLayers(format: 'psd' | 'ora' | 'grafetto', project = false) {
    if (format !== 'grafetto' && !await confirm({ title: t('room.layersFile') + ' · ' + format.toUpperCase(),
      message: t(format === 'ora' ? 'room.oraLimits' : 'room.psdLimits'), confirmLabel: t('room.export') })) return
    try {
      if (project) setSavingProject(true)
      const { layerFile } = await import('../../../lib/layers/layerFile')
      const engine = engineRef.current
      if (!engine || !config) return
      const { boardFile } = await import('../../../lib/layers/boardFile')
      const state = useRoomStore.getState().layerState
      const blob = project
        ? await (await import('../../../lib/layers/projectFile')).projectFile(engine, state,
          { ...config, id: useRoomStore.getState().boardId ?? config.id }, boards)
        : format === 'grafetto' ? boardFile(engine, state, config) : await layerFile(engine, state, format)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = (config?.name ?? 'drawing') + '.' + format
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 30_000)
    } catch {
      await showAlert({ message: t('room.layerExportError') })
    } finally { if (project) setSavingProject(false) }
  }


  if (!config) return null

  // (#575) The header's mode toggles, when it is too narrow to hold them —
  // the same conditions as their buttons, the same order, and a tick for the
  // pressed state the buttons showed. The notes button's peek-on-hold stays
  // with the button: a menu item is gone the moment it is pressed, so there is
  // nothing to hold, and a plain toggle is what's left.
  const foldedHeaderToggles: MenuAction[] = !narrowHeader ? [] : [
    ...(!compact ? [{
      label: t('room.annotationMode'),
      icon: 'edit_note' as const,
      checked: annotationMode,
      onClick: () => toggleAnnotationMode(!annotationMode),
    }] : []),
    ...(annotations.order.length > 0 ? [{
      label: t('room.annotationsHide'),
      icon: 'visibility_off' as const,
      checked: annotationsHidden,
      onClick: () => setAnnotationsHidden(!annotationsHidden),
    }] : []),
    ...(!isOwner && knownLessonId ? [{
      label: t(myHandRaised ? 'class.lowerHand' : 'class.raiseHand'),
      icon: 'front_hand' as const,
      checked: myHandRaised,
      onClick: () => setHandRaised(!myHandRaised),
      // Raising a hand is a live-room request — greyed rather than gone so
      // the toggle keeps saying which state it would switch from (#575).
      disabled: offline,
      title: offline ? t('room.offlineAction') : undefined,
    }] : []),
  ]

  return (
    <header className={clsx(styles.header, compact && styles.headerCompact, uiHidden && styles.uiHidden, styles.strokeBlockable)}>
      {/* The wordmark is the way out of the editor, same as on every other
          page — it replaced an arrow_back that went to /create rather than
          anywhere back, and left without asking. */}
      <button
        className={clsx(styles.headerLogoBtn, narrowHeader && styles.headerLogoBtnMark)}
        onClick={() => void leaveRoom()}
        title={t('room.home')}
        aria-label={t('room.home')}
      >
        <Logo />
      </button>
      {/* Same divider the control clusters use on the right (#329) — the
          wordmark is a button that leaves the room, and without a break
          between them it and the name beside it read as one label. */}
      <div className={styles.headerDivider} />
      {renameDraft !== null ? (
        <input
          className={clsx(styles.roomName, styles.roomNameInput)}
          autoFocus
          value={renameDraft}
          aria-label={t('room.rename')}
          onFocus={e => e.currentTarget.select()}
          onChange={e => setRenameDraft(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter')  { e.preventDefault(); void submitRename() }
            if (e.key === 'Escape') { e.preventDefault(); setRenameDraft(null) }
          }}
          onBlur={() => void submitRename()}
        />
      ) : isOwner ? (
        <button
          className={clsx(styles.roomName, styles.roomNameBtn)}
          onClick={() => { if (!offline) setRenameDraft(config.name) }}
          disabled={offline}
          title={offline ? t('room.offlineAction') : t('room.rename')}
        >
          {config.name}
        </button>
      ) : (
        <span className={styles.roomName}>{config.name}</span>
      )}
      {/* (#376) Beside the name, because what it reports is the state of
          the thing the name refers to. Took over from the connection
          banner's "Saving N strokes…", which flashed on and off with every
          stroke. */}
      <SyncIndicator connected={connected} pending={pending} dotOnly={narrowHeader} />

      {/* (#329) Four sections, divider-separated, in the order they're
          reached for: rotation | zoom + fit | undo/redo | ≡.
          Everything that isn't a per-second viewport or history action moved
          out — export/save/settings into the ≡ menu, Clear into the layer's
          own "⋮" (it always cleared *a layer*, never the canvas), the
          participants list and room freeze into the side panel (#328), and
          the transparent-PNG export and the two rotate-by-15° buttons are
          gone: the first was a second export button for a rarely-wanted
          variant, the second is what dragging the rotation readout does now.
          The rule this panel is held to from here on (#320): a control earns
          a place here by being needed *while drawing*. */}
      <div className={styles.headerRight}>
        {/* Rotation: drag up/down to turn the canvas by fine degrees, click
            to snap to the next quarter turn. (#106) If the angle is already
            exactly one of 0/90/180/270, a click advances to the next one,
            wrapping 270 back to 0; from any other angle (a free rotation
            gesture, or a drag) it resets straight to 0 rather than rounding
            up to the next multiple. */}
        {!compact && (
          <>
            <button
              className={clsx(
                styles.angleLabel,
                angleDeg !== 0 && styles.angleLabelActive,
                rotationLocked && styles.angleLabelLocked,
              )}
              onPointerDown={rotationLocked ? undefined : onAngleDragDown}
              // `aria-disabled`, not `disabled`: a disabled button shows no
              // tooltip in any browser, and the tooltip is the only place the
              // readout gets to say *why* it stopped responding.
              aria-disabled={rotationLocked}
              onClick={() => {
                if (rotationLocked) return
                setVp(v => {
                  const deg = Math.round(v.angle * 180 / Math.PI)
                  const normalizedDeg = ((deg % 360) + 360) % 360
                  const isAtCanonicalAngle = normalizedDeg % 90 === 0
                  const nextDeg = isAtCanonicalAngle ? (normalizedDeg + 90) % 360 : 0
                  return { ...v, angle: nextDeg * Math.PI / 180 }
                })
              }}
              title={rotationLocked
                ? t('room.rotationLockedHint', { angle: String(angleDeg) })
                : t('room.rotation', { hotkey: formatHotkeyLabel(hotkeys.resetRotation) })}
            >
              <Icon name="screen_rotation_alt" />
              {angleDeg}°
            </button>
            {/* (#458) Beside the number it pins, not in the ⋮ menu: on a tablet
                the canvas gets turned by accident — a two-finger pan almost
                always carries a little twist with it — so the way to stop that
                has to be reachable in the moment it happens, which is the same
                "needed while drawing" test the rest of this panel is held to
                (#320). It is also where the person is already looking, because
                the angle they didn't ask for is displayed right there. */}
            <button
              className={clsx(styles.rotationLockBtn, rotationLocked && styles.rotationLockBtnOn)}
              onClick={() => setRotationLocked(!rotationLocked)}
              aria-pressed={rotationLocked}
              title={t(rotationLocked ? 'room.rotationUnlock' : 'room.rotationLock')}
              aria-label={t(rotationLocked ? 'room.rotationUnlock' : 'room.rotationLock')}
            >
              <Icon name={rotationLocked ? 'lock' : 'lock_open'} />
            </button>

            <Menu
              trigger={<Icon name="flip" />}
              triggerLabel={t('room.mirror')}
              triggerClassName={clsx(styles.rotationLockBtn, mirror !== 0 && styles.rotationLockBtnOn)}
              actions={([1, 2] as const).map(axis => ({
                label: t(axis === 1 ? 'room.mirrorHorizontal' : 'room.mirrorVertical'),
                shortcut: formatHotkeyLabel(hotkeys[axis === 1 ? 'mirrorHorizontal' : 'mirrorVertical']),
                icon: axis === 1 ? 'swap_horiz' : 'swap_vert',
                checked: Boolean(mirror & axis),
                onClick: () => mirrorView(axis),
              }))}
            />
            {!config.infinite && <SymmetryButton />}
            <div className={styles.headerDivider} />
          </>
        )}

        {compact && !config.infinite && <SymmetryButton />}
        <button
          className={styles.zoomLabel}
          onPointerDown={onZoomDragDown}
          onClick={resetZoom}
          title={t('room.zoom')}
        >
          {zoomPercent}%
        </button>
        <button className={styles.headerIconBtn} title={t('room.fitCanvas')} aria-label={t('room.fitCanvas')} onClick={fitCanvas}>
          <Icon name="fit_screen" />
        </button>

        <div className={styles.headerDivider} />

        <button
          className={styles.headerIconBtn}
          disabled={historyBlocked || undoAtLimit}
          onClick={handleUndo}
          title={t('room.undoTitle', { hotkey: formatHotkeyLabel(hotkeys.undo) })}
          aria-label={t('room.undo')}
        >
          <Icon name="undo" />
        </button>
        <button
          className={styles.headerIconBtn}
          disabled={historyBlocked}
          onClick={handleRedo}
          title={t('room.redoTitle', { hotkey: formatHotkeyLabel(hotkeys.redo) })}
          aria-label={t('room.redo')}
        >
          <Icon name="redo" />
        </button>

        {/* (#509 v4) Annotations, as a pair: the mode toggle and the local
            hide. Up here rather than in the rail because neither is a tool —
            one decides *which* tools the rail offers, the other decides
            whether anyone's remarks are on screen at all — and because this
            panel is where the editor's modes already live.

            The toggle is absent in the compact shell: there the whole
            interface is annotation mode and there is nothing to switch to.

            (#575) In a narrow header both live in the ≡ menu instead — as do
            the boards toggle below. */}
        {!narrowHeader && (!compact || annotations.order.length > 0) && <div className={styles.headerDivider} />}
        {!narrowHeader && !compact && (
          <button
            className={clsx(styles.headerIconBtn, annotationMode && styles.headerIconBtnActive)}
            onClick={() => toggleAnnotationMode(!annotationMode)}
            title={t('room.annotationModeTitle')}
            aria-label={t('room.annotationMode')}
            aria-pressed={annotationMode}
          >
            <Icon name="edit_note" />
          </button>
        )}
        {/* Shown only once there is something to hide — a control that
            provably does nothing is worse than no control. */}
        {!narrowHeader && annotations.order.length > 0 && (
          <button
            className={clsx(styles.headerIconBtn, annotationsHidden && styles.headerIconBtnActive)}
            title={annotationsHidden ? t('room.annotationsShow') : t('room.annotationsHide')}
            aria-label={annotationsHidden ? t('room.annotationsShow') : t('room.annotationsHide')}
            aria-pressed={annotationsHidden}
            onPointerDown={handleAnnotationPeekDown}
            onPointerUp={handleAnnotationPeekUp}
            onPointerCancel={handleAnnotationPeekUp}
            onClick={handleAnnotationsToggle}
          ><Icon name={annotationsHidden ? 'visibility_off' : 'visibility'} /></button>
        )}

        {/* (#321) A second way into minimal UI, next to the tap that is
            otherwise its only entrance — a tap on the canvas is easy to
            discover by accident and hard to discover on purpose. Only shown
            while the setting is on: it hides the chrome, so it cannot be
            the thing that brings it back (that is still the tap), and
            offering it to someone who hasn't asked for the mode would be a
            button that makes the interface vanish with no visible way to
            return. */}

        <div className={styles.headerDivider} />

        {/* Everything you reach for between strokes rather than during
            one. Same shared Menu as every other dropdown in the app
            (#328), with icons (#329). */}
        <Menu
          triggerClassName={styles.headerIconBtn}
          triggerLabel={t('room.menu')}
          trigger={<Icon name="menu" />}
          actions={[
            ...foldedHeaderToggles,
            ...(fullscreenSupported ? [{
              label: t('room.fullscreen'),
              icon: 'fullscreen' as const,
              checked: isFullscreen,
              onClick: toggleFullscreen,
            }] : []),
            ...(gridAvailable ? [
              { label: t('tool.field.showGrid'), icon: 'grid_on' as const, checked: gridShown,
                shortcut: formatHotkeyLabel(hotkeys.toggleGrid), onClick: () => setToolSetting('grid', 'show', !gridShown) },
              { label: t('room.editGrid'), icon: 'tune' as const, onClick: () => setGridOpen(true) },
            ] : []),
            // (#460) First of the menu's own items: inviting someone into
            // the project you already have open is the one thing here that
            // is about other people. Disabled until the room itself has
            // arrived — there is no link to hand out before we know which
            // room this is — and while offline: for a local draft the link
            // leads to a room that doesn't exist yet, so handing it out
            // would be a promise the server can't keep.
            {
              label: t('share.action'),
              icon: 'person_add',
              onClick: () => { if (config) shareRoom(config) },
              disabled: offline || config === null,
              title: offline ? t('room.offlineAction') : undefined,
              separatorBefore: gridAvailable || foldedHeaderToggles.length > 0 || fullscreenSupported,
            },
            {
              // Disabled offline for the upload half of the job
              // (uploadReviewImage), not the link half — both fail without
              // the server.
              label: t('share.review'),
              icon: 'share',
              onClick: () => { void reviewShare.shareForReview() },
              disabled: offline || !roomContentReady || reviewShare.busy,
              title: offline ? t('room.offlineAction') : undefined,
            },
            ...(!config.infinite && dispatchOp ? [{ label: t('room.textLayer'), icon: 'text_fields' as const, separatorBefore: true, disabled: !roomContentReady,
              onClick: () => openLayerDialog('text') }] : []),
            ...(!config.infinite && isOwner && dispatchOp ? [{ label: t('room.sheet'), icon: 'transform' as const, disabled: !roomContentReady,
              onClick: () => setSheetOpen(true) }] : []),
            { label: t('room.export'), icon: 'download', separatorBefore: true, onClick: () => setExportOpen(true) },
            ...(!config.infinite && boards.length > 1 && isOwner ? [{
              label: t('room.saveProject'), icon: 'save' as const, disabled: !roomContentReady || savingProject || offline || !!pending,
              onClick: () => { void exportLayers('grafetto', true) },
            }] : []),
            { label: t('room.saveBoard'), icon: 'save', disabled: !roomContentReady, onClick: () => { void exportLayers('grafetto') } },
            // Keep the live canvas and voice session open while reading.
            { label: t('nav.help'), separatorBefore: true, disabled: offline, icon: 'auto_stories', onClick: () => window.open(locale === 'ru' ? '/ru/help/' : '/help/', '_blank', 'noopener') },
            { label: t('feedback.title'), disabled: offline, icon: 'info', onClick: () => openFeedback(connected) },
            { label: t('room.settings'), icon: 'settings', onClick: openSettings },
            // The same exit as the wordmark, confirmation dialog included —
            // the logo only reads as "leave" once you already know it does.
            { label: t('room.leave'), icon: 'logout', onClick: () => void leaveRoom() },
          ]}
        />
      </div>
      {gridOpen && gridAvailable && <GridDialog colorContent={colorContent} close={() => setGridOpen(false)} />}
      {exportOpen && <Modal title={t('room.export')} size="sm" onClose={() => setExportOpen(false)}>
        <div className={dialog.body}>
          <Button disabled={!roomContentReady} onClick={() => { setExportOpen(false); void handleExport() }}>
            <Icon name="download" />{t('room.exportTitle')}
          </Button>
          <div className={dialog.group}>
            <strong>{t('room.layersFile')}</strong>
            <div className={dialog.fields}>
              {(['psd', 'ora'] as const).map(format =>
                <Button key={format} variant="secondary" disabled={!roomContentReady}
                  onClick={() => { setExportOpen(false); void exportLayers(format) }}>{format.toUpperCase()}</Button>)}
            </div>
          </div>
          {!config.infinite && <div className={dialog.group}>
            <strong>{t('room.timelapse')} · WebM</strong>
            <div className={dialog.fields}>
              {[4, 12].map(fps =>
                <Button key={fps} variant="secondary" disabled={!roomContentReady || recording}
                  onClick={() => { setExportOpen(false); void recordDrawing(fps) }}>{fps} fps</Button>)}
            </div>
          </div>}
        </div>
      </Modal>}
      {sheetOpen && engineRef.current && dispatchOp && <SheetDialog engine={engineRef.current}
        dispatch={dispatchOp} close={() => setSheetOpen(false)} />}
    </header>
  )
}

function SymmetryButton() {
  const t = useT()
  const symmetry = useSettingsStore(s => s.symmetry)
  const setSymmetry = useSettingsStore(s => s.setSymmetry)
  const [open, setOpen] = useState(false)
  const { triggerRef, popupRef, style } = usePopupAnchor<HTMLButtonElement, HTMLDivElement>(
    open, () => setOpen(false), { align: 'center', remeasureKey: symmetry.axis },
  )
  const label = t('pen.mirror') + ' · ' + t(`pen.${symmetry.axis}` as const)
  return <>
    <button type="button" ref={triggerRef} aria-haspopup="dialog" aria-expanded={open}
      aria-label={label} title={label} onClick={() => setOpen(v => !v)}
      className={clsx(styles.rotationLockBtn, styles.symmetryButton, symmetry.axis !== 'off' && styles.rotationLockBtnOn)}
      onKeyDown={e => {
        if (open && e.key === 'Tab' && !e.shiftKey) {
          e.preventDefault()
          popupRef.current?.querySelector<HTMLButtonElement>('button[tabindex="0"], button:not([tabindex])')?.focus()
        }
      }}>
      <Icon name="symmetry" />
    </button>
    {open && createPortal(
      <div ref={popupRef} style={style} className={styles.symmetryPopup} role="dialog" aria-label={t('pen.mirror')}
        onKeyDown={e => { if (e.key === 'Escape') triggerRef.current?.focus() }}>
        <div className={slider.volume}>
          <strong>{t('pen.mirror')}</strong>
          <OptionGroup variant="segmented" ariaLabel={t('pen.mirror')} active={symmetry.axis}
            options={(['off', 'vertical', 'horizontal'] as const).map(id => ({ id, label: t(`pen.${id}` as const) }))}
            onSelect={axis => setSymmetry({ ...symmetry, axis })} />
          {symmetry.axis !== 'off' && <>
            <span className={slider.label}>{t('pen.axis')}</span>
            <div className={slider.volumeControl}>
              <PrecisionSlider orientation="horizontal" value={symmetry.percent} min={0} max={100} step={1}
                onChange={percent => setSymmetry({ ...symmetry, percent })} formatValue={v => v + '%'} title={t('pen.axis')} />
              <span className={slider.value}>{symmetry.percent}%</span>
            </div>
          </>}
        </div>
      </div>, document.body,
    )}
  </>
}
