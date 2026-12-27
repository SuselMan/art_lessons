import { useEffect, useRef, useState } from 'react'
import { prefetchSnapshotLayers } from '../net/snapshotRestore'
import clsx from 'clsx'

import type { AssignmentSummary, Participant, BoardSummary } from '@grafetto/shared'

import { useT, type TFunction } from '../../../i18n'
import { Avatar } from '../../../components/Avatar'
import { Icon } from '../../../components/Icon'
import { OptionSelect } from '../../../components/OptionPicker'
import type { GridTile } from '../../../lib/boards/classMode'
import { apiPath } from '../../../lib/api/api'

import type { BoardPreview } from '../useBoardPreviews'

import styles from './ClassGrid.module.css'

interface ClassGridProps {
  /** The assignment whose works these are — the one opened from the Class
   *  tab, not necessarily the one the class is on. */
  assignment: AssignmentSummary
  previews: ReadonlyMap<string, BoardPreview>
  participants: Participant[]
  boards: BoardSummary[]
  assignments: AssignmentSummary[]
  myUserId: string
  tiles: GridTile[]
  isTeacher: boolean
  /** The board this client is on, framed like the strip frames its page. */
  currentId: string | null
  onOpen: (boardId: string) => void
  onClose: () => void
  onLowerHand: (userId: string) => void
}

/** How long ago a preview was baked, in words. Previews arrive every few
 *  seconds while someone draws, so minutes are the unit that says anything:
 *  "just now" is a student at work, "12 min" is one who has stopped. */
function updatedAgo(at: string | undefined, now: number, t: TFunction): string {
  if (!at) return t('class.notStarted')
  const minutes = Math.floor((now - Date.parse(at)) / 60_000)
  if (minutes < 1) return t('class.updatedJustNow')
  return t('class.updatedMinutes', { n: minutes })
}

const sizeKey = 'al_class_grid_size'
const gridSizes = ['large', 'medium', 'small'] as const
type GridSize = typeof gridSizes[number]

function initialSize(): GridSize {
  try {
    const saved = localStorage.getItem(sizeKey)
    if (saved === 'large' || saved === 'small') return saved
  } catch { /* Storage is optional. */ }
  return 'medium'
}

export function ClassGrid({
  assignment, tiles, isTeacher, currentId, previews, participants, boards, assignments, myUserId,
  onOpen, onClose, onLowerHand,
}: ClassGridProps) {
  const t = useT()
  const [size, setSize] = useState(initialSize)
  const locations = new Map(boards.map(board => [board.id, board.assignmentId]))
  const roster = new Map(participants.map(participant => [participant.userId, participant]))
  const onAssignment = participants.filter(participant => participant.role !== 'owner'
    && (participant.assignmentId ?? locations.get(participant.boardId ?? '')) === assignment.id).length
  const prefetchRef = useRef<{ abort: AbortController; timer: number } | null>(null)
  function stopPrefetch() {
    if (!prefetchRef.current) return
    window.clearTimeout(prefetchRef.current.timer)
    prefetchRef.current.abort.abort()
    prefetchRef.current = null
  }
  function queuePrefetch(boardId: string) {
    if (boardId === currentId || tiles.some(tile => tile.board.id === boardId && tile.board.canvasFolder)) return
    stopPrefetch()
    const abort = new AbortController()
    const timer = window.setTimeout(() => {
      void prefetchSnapshotLayers(boardId, abort.signal).catch(() => {})
    }, 140)
    prefetchRef.current = { abort, timer }
  }
  useEffect(() => stopPrefetch, [])
  // "N min ago" has to move on its own while the grid is open.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <section className={styles.panel} aria-label={assignment.name}>
        <header className={styles.head}>
          <div className={styles.heading}>
            <h2 className={styles.title}>{assignment.name}</h2>
            <p className={styles.presence}>{t('class.assignmentPresence', { here: onAssignment, total: tiles.length })}</p>
          </div>
          <div className={styles.headerActions}>
            <OptionSelect compact label={t('class.gridSize')} value={size}
              options={gridSizes.map(value => ({
                value,
                label: t(`class.gridSize.${value}` as const),
                icon: value === 'small' ? 'grid_on' : 'grid_view',
              }))}
              onChange={value => {
                const next = gridSizes.find(option => option === value)
                if (!next) return
                setSize(next)
                try { localStorage.setItem(sizeKey, next) } catch { /* Storage is optional. */ }
              }} />
            <button type="button" className={styles.close} onClick={onClose} title={t('common.close')} aria-label={t('common.close')}>
              <Icon name="close" />
            </button>
          </div>
        </header>

        {tiles.length === 0 && <p className={styles.empty}>{t('class.noStudents')}</p>}

        {tiles.length > 0 && (
          <div className={clsx(styles.grid, size === 'large' && styles.threeColumns)}>
            {tiles.map(({ board, present, handRaised }) => {
              const participant = roster.get(board.ownerId!)
              const locationId = participant?.assignmentId ?? locations.get(participant?.boardId ?? '')
              const location = locationId === assignment.id ? t('class.onAssignment')
                : locationId ? assignments.find(item => item.id === locationId)?.name
                  : present ? t('class.teacherBoard') : t('class.absent')
              const own = board.ownerId === myUserId
              const preview = previews.get(board.id)
              const live = preview && (!board.thumbnailUpdatedAt || preview.updatedAt > board.thumbnailUpdatedAt)
              const thumbnail = live ? preview.src : board.thumbnailUpdatedAt
                ? apiPath('GET /api/rooms/:roomId/thumbnail', { params: { roomId: board.id }, query: { v: board.thumbnailUpdatedAt } })
                : undefined
              return (
                <div
                  key={board.id}
                  role="button"
                  tabIndex={0}
                  className={clsx(styles.tile, board.id === currentId && styles.tileCurrent)}
                  onPointerEnter={e => { if (e.pointerType === 'mouse') queuePrefetch(board.id) }}
                  onPointerLeave={stopPrefetch}
                  onFocus={() => queuePrefetch(board.id)}
                  onBlur={stopPrefetch}
                  onClick={() => onOpen(board.id)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(board.id) } }}
                  aria-label={participant?.name ?? board.name}
                >
                  <div className={styles.picture}>
                    {thumbnail ? (
                      <img
                        src={thumbnail}
                        alt=""
                        draggable={false}
                      />
                    ) : (
                      <Icon name="draw" />
                    )}
                    {handRaised && (
                      <span className={styles.hand} title={t('class.handRaised')}>
                        <Icon name="front_hand" />
                      </span>
                    )}
                    {own && <span className={styles.own}>{t('class.yourBoard')}</span>}
                  </div>
                  <div className={styles.footer}>
                    <Avatar name={participant?.name ?? board.name} userId={board.ownerId} />
                    <div className={styles.identity}>
                      <div className={styles.meta}>
                        <span className={styles.name} title={participant?.name ?? board.name}>{participant?.name ?? board.name}</span>
                        <span className={clsx(styles.location, locationId === assignment.id && present && styles.locationHere)} title={location}>
                          {location}
                        </span>
                      </div>
                      <span className={styles.updated}>{updatedAgo(live ? preview.updatedAt : board.thumbnailUpdatedAt, now, t)}</span>
                    </div>
                    {isTeacher && handRaised && (
                      <button type="button" className={styles.tileAction}
                        onClick={event => { event.stopPropagation(); onLowerHand(board.ownerId!) }}
                        onKeyDown={event => event.stopPropagation()}
                        aria-label={t('class.lowerHand')} title={t('class.lowerHand')}>
                        <Icon name="front_hand" />
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
    </section>
  )
}
