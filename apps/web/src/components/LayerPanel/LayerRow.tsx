import { useEffect, useRef, memo } from 'react'
import { TooltipButton } from '../Tooltip'
import clsx from 'clsx'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { LayerItem } from '@grafetto/shared'
import { BACKGROUND_LAYER_ID } from '@grafetto/shared'
import { useT } from '../../i18n'
import { Icon } from '../Icon'
import { Menu, type MenuAction } from '../Menu'
import { hexToRgb } from '../../lib/browser/color'
import { isFolder } from '../../lib/layers/layers'
import { useLongPress } from '../../lib/input/useLongPress'
import styles from './LayerPanel.module.css'

export interface LayerRowProps {
  layerPreview?: (id: string) => { source: object; version: string; bake: () => Promise<Blob | null> } | undefined
  backgroundColor: string
  item: LayerItem
  depth: number
  isActive: boolean
  isSelected: boolean
  isDragOverFolder?: boolean
  /** (#413) This row is part of the group currently being dragged. dnd-kit's
   *  own `isDragging` only ever describes the one row under the pointer. */
  isTravelling?: boolean
  // (#254/#260) Whether the *current viewer* is this room's owner — gates
  // whether the owner-lock badge below is an interactive toggle or a
  // read-only indicator. Not the same thing as `item.ownerLocked` (the
  // layer's own state, visible to everyone once true).
  offline?: boolean
  isOwner: boolean
  onActivate: (id: string, e: React.MouseEvent) => void
  onChooseBackgroundColor: () => void
  onToggleVisible: (id: string) => void
  onToggleLock: (id: string) => void
  onToggleOwnerLock?: (id: string) => void
  onRename: (id: string, name: string) => void
  // (#310) Inline name editing is controlled by LayerPanel rather than owned
  // here, so the row's context menu ("Rename") can open the very same editor a
  // double-click opens instead of a window.prompt.
  editing?: boolean
  onStartEditing?: (id: string) => void
  onStopEditing?: () => void
  onToggleCollapse?: (id: string) => void
  // (#328) The row's "⋮" is the shared `Menu` now, so the panel hands down the
  // actions themselves instead of an open-at-this-anchor callback.
  onMergeDown?: (id: string) => void
  // (#449) Enabled for a folder too, unlike Merge down and Clear: those two are
  // about pixels a folder does not have, while duplicating one copies its shape
  // and everything inside it.
  onDuplicate?: (id: string) => void
  canClip: boolean
  canvasTools: boolean
  onAppearance: (id: string, action: 'text' | 'liquify' | 'mask' | 'clip' | 'alpha' | 'rasterize') => void
  onClear?: (id: string) => void
  /** (#574) Opens the filter dialog on this layer. */
  onFilters?: (id: string) => void
  onDelete?: (id: string) => void
  // (#411) Long-press-to-enter-selection-mode. `onPointerMove` cancels it:
  // once the drag moved to the grip, `.rowMain` no longer sets
  // `touch-action: none`, so a finger on a row scrolls the list — and a slow
  // scroll would otherwise cross 500 ms and drop the user into selection mode
  // they never asked for.
  onPointerDown?: (id: string, e: React.PointerEvent) => void
  onPointerUp?: () => void
  onPointerMove?: (e: React.PointerEvent) => void
  /** Selection mode swaps the row's affordances: a checkbox appears, and the
   *  per-row menu and opacity readout give up their space to it — the row was
   *  already at its horizontal limit with eight controls (see the CSS note on
   *  `.rowMain`). */
  selectionMode?: boolean
  onToggleSelected?: (id: string) => void
  /** (#518) The row sits inside a folder that is locked. Its own flag is off,
   *  so its padlock has nothing to open \u2014 but the layer refuses paint all the
   *  same, and a row showing an open padlock while silently declining every
   *  stroke is the failure this issue is about. */
  lockedByFolder?: boolean
  /** (#557) This row is one of the layers the viewer has soloed. Its menu
   *  offers the way back out, and its eye is lit to say where the solo is. */
  soloTarget?: boolean
  /** (#557) A solo is on and this row is not in it. Its eye is dimmed, not
   *  changed: the shared visibility is exactly what it was, and the icon has
   *  to keep saying so — a struck-through eye would claim someone hid it. */
  soloHidden?: boolean
  /** (#557) Solo this row, or end the solo when the row is already its
   *  target. Reached three ways: the row menu, Alt+click on the eye (the
   *  Photoshop/Krita gesture, for a mouse) and a long press on the eye (for a
   *  finger, where there is no Alt). */
  onSolo?: (id: string) => void
  /** Colours of the peers drawing into this row right now (for a collapsed
   *  folder: anywhere inside it). Drawn as a soft pulsing outline, one ring
   *  per peer, so the teacher can see where a student is working without
   *  finding their cursor on the canvas first. */
  drawerColors?: readonly string[]
}

/** Past three rings the outline stops reading as rings and starts eating the
 *  row; three people on one layer is already the unusual case. */
const MAX_DRAWER_RINGS = 3
const DRAWER_RING_PX = 2

/** Nested inset rings, the first peer innermost — box-shadows paint in list
 *  order, so each wider ring shows only as the band outside the one before. */
function drawerRings(colors: readonly string[]): string {
  return colors.slice(0, MAX_DRAWER_RINGS)
    .map((c, i) => `inset 0 0 0 ${(i + 1) * DRAWER_RING_PX}px ${c}`)
    .join(', ')
}

// Keep GPU reads out of React renders. Only visible rows check revisions,
// and each row owns at most one URL, including during board changes.
function LayerPreview({ id, preview }: { id: string; preview: LayerRowProps['layerPreview'] }) {
  const ref = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const image = ref.current
    if (!image || !preview) return
    let visible = false
    let closed = false
    let timer: number | undefined
    let url: string | undefined
    let source: object | undefined
    let version: string | undefined
    let busy = false
    function clear() {
      image?.removeAttribute('src')
      if (url) URL.revokeObjectURL(url)
      url = undefined
    }
    const update = async () => {
      if (!visible || busy || closed) return
      busy = true
      try {
        if (document.hidden) return
        const next = preview(id)
        if (!next || (next.source === source && next.version === version)) return
        if (source !== next.source || next.version === 'empty') clear()
        if (next.version !== 'empty') {
          const blob = await next.bake()
          if (!blob || closed || !visible || preview(id)?.source !== next.source) return
          clear()
          url = URL.createObjectURL(blob)
          image.src = url
        }
        source = next.source
        version = next.version
      } catch {
        // A missing tile during restore can be retried on the next tick.
      } finally {
        busy = false
        if (visible && !closed) timer = window.setTimeout(update, 550)
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      window.clearTimeout(timer)
      if (visible) void update()
    })
    observer.observe(image)
    return () => {
      closed = true
      observer.disconnect()
      window.clearTimeout(timer)
      clear()
    }
  }, [id, preview])
  return <img ref={ref} alt="" draggable={false} />
}

function LayerRowImpl({
  layerPreview, backgroundColor, item, depth, isActive, isSelected, isDragOverFolder, isTravelling = false, isOwner,
  lockedByFolder = false, soloTarget = false, soloHidden = false, onSolo,
  onChooseBackgroundColor, onActivate, onToggleVisible, onToggleLock, onToggleOwnerLock, onRename,
  editing = false, onStartEditing, onStopEditing,
  offline = false, onToggleCollapse, onMergeDown, onDuplicate, onClear, onFilters, onDelete, onAppearance, canClip, canvasTools,
  onPointerDown, onPointerUp, onPointerMove,
  selectionMode = false, onToggleSelected, drawerColors,
}: LayerRowProps) {
  const t = useT()
  const nameRef = useRef<HTMLInputElement>(null)
  const soloPress = useLongPress({ onLongPress: () => onSolo?.(item.id) })

  const isFolderItem = isFolder(item)
  const generatedMask = item.kind === 'layer' && item.maskFor && item.name.startsWith(t('layers.mask') + ' · ')
  const label = generatedMask ? t('layers.mask') : item.kind === 'layer' && item.textOnly && item.name === t('room.textLayer')
    ? item.text?.value.trim().split('\n')[0] || item.name
    : item.name
  const isBackground = item.id === BACKGROUND_LAYER_ID
  // (#488) The shared lock's own flag — this row's padlock toggles that one,
  // and the amber badge below answers for the owner lock separately. Reading
  // isLayerLocked here would light this padlock up for a lock it cannot open.
  const isLocked = isBackground || !!item.locked
  // (#518) Closed for an inherited lock too, and then inert: the lock it would
  // open is not on this row. Disabled rather than wired through to the folder
  // \u2014 unlocking something you did not click is worse than a padlock that says
  // where the lock actually is, which the tooltip does.
  const showsLocked = isLocked || lockedByFolder
  const lockInherited = lockedByFolder && !isLocked
  const lockLabel = isBackground ? t('layers.backgroundLocked')
    : lockInherited ? t('layers.lockedByFolder')
    : t(isLocked ? 'layers.unlock' : 'layers.lock')
  const isOwnerLocked = !!item.ownerLocked
  const appearance: MenuAction[] = []
  const blocked = showsLocked || (isOwnerLocked && !isOwner)
  if (item.kind === 'layer' && !item.maskFor && !isBackground) {
    if (canvasTools && item.textOnly) {
      appearance.push({ label: t('room.editText'), icon: 'text_fields', disabled: blocked, onClick: () => onAppearance(item.id, 'text') })
      appearance.push({ label: t('room.rasterize'), icon: 'grid_on', disabled: blocked || !item.text, onClick: () => onAppearance(item.id, 'rasterize') })
    } else if (canvasTools) {
      appearance.push({ label: t('room.liquify'), icon: 'distort', disabled: blocked, onClick: () => onAppearance(item.id, 'liquify') })
    }
    appearance.push({ label: t('layers.addMask'), icon: 'circle', disabled: blocked || offline, separatorBefore: true,
      title: t('layers.maskHint'), onClick: () => onAppearance(item.id, 'mask') })
    appearance.push({ label: t('layers.clip'), icon: 'keyboard_arrow_down', checked: !!item.clipped,
      disabled: blocked || (!canClip && !item.clipped), title: t(canClip || item.clipped ? 'layers.clipHint' : 'layers.clipNeedsBase'),
      onClick: () => onAppearance(item.id, 'clip') })
    if (!item.textOnly) appearance.push({ label: t('layers.alphaLock'), icon: 'gradient', checked: !!item.alphaLocked,
      title: t('layers.alphaHint'), disabled: blocked, onClick: () => onAppearance(item.id, 'alpha') })
  }
  const collapsed = isFolderItem && !!item.collapsed
  const [r, g, b] = hexToRgb(backgroundColor)
  const ink = 0.299 * r + 0.587 * g + 0.114 * b > 0.55 ? '#202024' : '#fff'

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: item.id, disabled: isBackground || offline })

  const commit = () => {
    const v = nameRef.current?.value.trim()
    if (v) onRename(item.id, v)
    onStopEditing?.()
  }

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        // Only `isTravelling` — the panel's own answer, which already includes
        // the grabbed row and, crucially, stays false until the drag actually
        // moves. dnd-kit's `isDragging` goes true the moment the touch delay
        // elapses, which on a long press is before anyone has decided whether
        // this is a drag at all.
        opacity: isTravelling ? 0.4 : 1,
        // (#410) Cap the indent to leave space for nested names.
        marginLeft: 3 + Math.min(depth, 3) * 10,
      }}
      className={clsx(
        styles.rowMain,
        isActive && styles.rowActive,
        isSelected && styles.rowSelected,
        isBackground && styles.rowBackground,
        isDragOverFolder && styles.rowDragTarget,
      )}
      {...(!isBackground && !offline && attributes)}
      {...listeners}
      onClick={e => onActivate(item.id, e)}
      onPointerDown={e => { listeners?.onPointerDown?.(e); onPointerDown?.(item.id, e) }}
      onPointerUp={onPointerUp}
      // The browser fires this when it takes the gesture for a pan; without it
      // a pending long press would outlive a scroll that has already begun.
      onPointerCancel={onPointerUp}
      onPointerMove={onPointerMove}
    >
      {drawerColors && drawerColors.length > 0 && (
        <span
          className={styles.drawerOutline}
          style={{ boxShadow: drawerRings(drawerColors) }}
          aria-hidden="true"
        />
      )}
      {/* (#411) A checkbox in selection mode. Deliberately *additive* rather
          than replacing the grip: dragging a whole selection is the point of
          #413, so the handle has to survive the mode that builds the
          selection. */}
      {selectionMode && (isBackground
        ? <span className={styles.rowIconSpacer} />
        : (
          <TooltipButton tooltipPlacement="left" holdTooltip={false}
            className={clsx(styles.rowIconBtn, isSelected && styles.rowCheckboxOn)}
            onClick={e => { e.stopPropagation(); onToggleSelected?.(item.id) }}
            title={t(isSelected ? 'layers.deselectRow' : 'layers.selectRow')}
            aria-label={t(isSelected ? 'layers.deselectRow' : 'layers.selectRow')}
            aria-pressed={isSelected}
          >
            <Icon name={isSelected ? 'check_box' : 'check_box_outline_blank'} />
          </TooltipButton>
        )
      )}

      {isFolderItem && (
        <TooltipButton tooltipPlacement="left" holdTooltip={false}
          className={styles.folderToggleBtn}
          onPointerDown={e => e.stopPropagation()}
          onClick={e => { e.stopPropagation(); onToggleCollapse?.(item.id) }}
          title={t(collapsed ? 'layers.expand' : 'layers.collapse')}
          aria-label={t(collapsed ? 'layers.expand' : 'layers.collapse')}
          aria-expanded={!collapsed}
        >
          <Icon name={collapsed ? 'chevron_right' : 'expand_more'} />
        </TooltipButton>
      )}
      <span className={clsx(styles.previewSlot, isFolderItem && styles.folderSlot)}
        data-layer-drag-grip={!isBackground && !offline ? '' : undefined}>
        {!isFolderItem && item.clipped && <span className={styles.clip} role="img" aria-label={t('layers.clip')} title={t('layers.clip')}>↴</span>}
        {isBackground ? (
          <TooltipButton tooltipPlacement="left" holdTooltip={false}
            className={clsx(styles.preview, styles.paperSwatch)}
            style={{ backgroundColor }}
            title={t('layers.backgroundColor')}
            aria-label={t('layers.backgroundColor')}
            aria-haspopup="dialog"
            onPointerDown={e => e.stopPropagation()}
            onClick={e => { e.stopPropagation(); onChooseBackgroundColor() }}
          />
        ) : (
          <span className={clsx(styles.preview, !isFolderItem && item.alphaLocked && styles.checker,
            !isFolderItem && item.maskFor && styles.mask, !isFolderItem && item.textOnly && styles.text)}
            style={{ backgroundColor, color: ink }}
            title={isFolderItem ? t('layers.dragHandle') : item.textOnly ? t('room.textLayer') : item.maskFor ? t('layers.mask') : item.alphaLocked ? t('layers.alphaLock') : t('layers.dragHandle')}>
            {isFolderItem ? <Icon name={collapsed ? 'folder' : 'folder_open'} />
              : item.textOnly ? 'A' : <LayerPreview id={item.id} preview={layerPreview} />}
          </span>
        )}
      </span>

      {editing ? (
        <input
          ref={nameRef}
          className={styles.nameInput}
          defaultValue={item.name}
          autoFocus
          onFocus={e => e.currentTarget.select()}
          onBlur={commit}
          onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') onStopEditing?.() }}
          onClick={e => e.stopPropagation()}
        />
      ) : (
        <span className={styles.identity}>
          <span className={styles.name} title={generatedMask ? item.name : label}
            onDoubleClick={e => { e.stopPropagation(); onStartEditing?.(item.id) }}>
            {label}
          </span>
          {!selectionMode && <span className={styles.details}>
            {generatedMask && <span className={styles.blendLabel}>{item.name.slice(t('layers.mask').length + 3)}</span>}
            {item.opacity !== 1 && <span title={t('layers.opacity')}>{Math.round(item.opacity * 100)}%</span>}
            {item.kind === 'layer' && item.blendMode && item.blendMode !== 'normal' &&
              <span className={styles.blendLabel} title={t(`layers.blend.${item.blendMode}`)}>{t(`layers.blend.${item.blendMode}`)}</span>}
          </span>}
        </span>
      )}

      {/* The background shows the same lock, permanently on and not clickable:
          it is the paper, and painting on it was never meant to be possible. */}
      {showsLocked && <TooltipButton tooltipPlacement="left" holdTooltip={false}
        className={clsx(styles.rowIconBtn, styles.rowIconBtnLocked)}
        onClick={e => { e.stopPropagation(); onToggleLock(item.id) }}
        disabled={isBackground || lockInherited}
        title={lockLabel}
        aria-label={lockLabel}
      >
        <Icon name="lock" />
      </TooltipButton>}

      {!isBackground && isOwnerLocked && (
        <TooltipButton tooltipPlacement="left" holdTooltip={false}
          className={clsx(
            styles.rowIconBtn,
            isOwner
              ? styles.rowIconBtnOwnerLocked
              : styles.rowIconBtnOwnerLockedReadOnly,
          )}
          onClick={isOwner ? e => { e.stopPropagation(); onToggleOwnerLock?.(item.id) } : undefined}
          disabled={!isOwner}
          title={isOwner
            ? t(isOwnerLocked ? 'layers.ownerUnlock' : 'layers.ownerLock')
            : t('layers.lockedByOwner')}
          aria-label={isOwner
            ? t(isOwnerLocked ? 'layers.ownerUnlockShort' : 'layers.ownerLockShort')
            : t('layers.lockedByOwner')}
        >
          <Icon name="lock_person" />
        </TooltipButton>
      )}

      {/* (#557) The eye carries the solo gestures too, because the eye is
          where anyone used to another drawing app will try them. A long press
          here used to fall through to the row and open selection mode; it
          means solo now, so the pointerdown stops at the button — which also
          keeps a hold on the eye from arming the row drag. A plain tap still
          toggles visibility exactly as before. */}
      <TooltipButton tooltipPlacement="left" holdTooltip={isBackground}
        className={clsx(
          styles.rowIconBtn,
          soloTarget && styles.rowIconBtnSolo,
          soloHidden && styles.rowIconBtnSoloHidden,
        )}
        onPointerDown={e => {
          e.stopPropagation()
          if (!isBackground) soloPress.onPointerDown(e)
        }}
        onClick={e => {
          e.stopPropagation()
          if (!isBackground && e.altKey && onSolo) onSolo(item.id)
          else onToggleVisible(item.id)
        }}
        title={soloHidden ? t('layers.hiddenBySolo') : t(item.visible ? 'layers.hide' : 'layers.show')}
        aria-label={t(item.visible ? 'layers.hide' : 'layers.show')}
      >
        <Icon name={item.visible ? 'visibility' : 'visibility_off'} />
      </TooltipButton>

      {isBackground && !selectionMode && (
        <Menu
          triggerClassName={styles.rowIconBtn}
          triggerLabel={t('layers.backgroundActions')}
          trigger={<Icon name="more_vert" />}
          actions={[
            { label: t('layers.backgroundColor'), icon: 'palette', onClick: onChooseBackgroundColor },
            {
              label: t(item.visible ? 'layers.hide' : 'layers.show'),
              icon: item.visible ? 'visibility_off' : 'visibility',
              onClick: () => onToggleVisible(item.id),
            },
          ]}
        />
      )}
      {!isBackground && !selectionMode && (
        <Menu
          triggerClassName={styles.rowIconBtn}
          triggerLabel={t('layers.more')}
          trigger={<Icon name="more_vert" />}
          actions={[
            ...appearance,
            {
              label: t(item.visible ? 'layers.hide' : 'layers.show'),
              separatorBefore: appearance.length > 0,
              icon: item.visible ? 'visibility_off' : 'visibility',
              onClick: () => onToggleVisible(item.id),
            },
            // (#557) Right under Hide/Show because it is the other answer to
            // the same question — what do I want to see — with the difference
            // that this one is private and leaves the room's eyes alone.
            {
              label: t(soloTarget ? 'layers.unsolo' : 'layers.solo'),
              icon: soloTarget ? 'center_focus_weak' : 'center_focus_strong',
              onClick: () => onSolo?.(item.id),
            },
            {
              label: lockInherited ? t('layers.lockedByFolder') : t(isLocked ? 'layers.unlock' : 'layers.lock'),
              icon: showsLocked ? 'lock_open' : 'lock',
              disabled: lockInherited,
              onClick: () => onToggleLock(item.id),
            },
            // Owner-only, and absent rather than disabled for everyone else:
            // a non-owner has nothing to flip here, and the row's amber badge
            // already tells them the layer is locked when it is.
            ...(isOwner ? [{
              label: t(isOwnerLocked ? 'layers.ownerUnlockShort' : 'layers.ownerLockShort'),
              icon: 'lock_person' as const,
              onClick: () => onToggleOwnerLock?.(item.id),
            }] : []),
            { label: t('common.rename'),     icon: 'edit',            onClick: () => onStartEditing?.(item.id) },
            // (#449) Above Merge down, not below: duplicating is the safe,
            // reversible half of this menu and the one reached most often of
            // the two, while everything from Merge down onward destroys or
            // consumes something.
            { label: t('layers.duplicate'),  icon: 'content_copy',    onClick: () => onDuplicate?.(item.id), disabled: offline },
            { label: t('layers.mergeDown'),  icon: 'vertical_align_bottom', onClick: () => onMergeDown?.(item.id), disabled: offline || isFolderItem },
            // (#329) A folder holds no pixels of its own — clearing one would
            // have to mean clearing its children, which is a different action
            // nobody asked for.
            // (#574) Filters rewrite pixels, so they are off where painting
            // is: a folder has none, and a locked layer refuses them — shown
            // as disabled here rather than silently dropped at dispatch.
            ...(onFilters && !(item.kind === 'layer' && item.textOnly) ? [{
              label: t('layers.filters'),
              icon: 'tune' as const,
              onClick: () => onFilters(item.id),
              disabled: isFolderItem || showsLocked || (isOwnerLocked && !isOwner),
            }] : []),
            { label: t('layers.clearLayer'), icon: 'delete_forever',  onClick: () => onClear?.(item.id), disabled: offline || isFolderItem || !!item.textOnly },
            { label: t('common.delete'),     icon: 'delete',          onClick: () => onDelete?.(item.id), disabled: offline, danger: true },
          ]}
        />
      )}
    </div>
  )
}

export const LayerRow = memo(LayerRowImpl)
