import { useState } from 'react'
import clsx from 'clsx'

import type { BoardSummary, Participant } from '@grafetto/shared'

import { useT } from '../../../i18n'
import { Icon } from '../../../components/Icon'
import { Menu } from '../../../components/Menu'
import { apiPath } from '../../../lib/api/api'

import type { BoardPreview } from '../useBoardPreviews'

import styles from './BoardStrip.module.css'

interface BoardStripProps {
  boards: BoardSummary[]
  previews: ReadonlyMap<string, BoardPreview>
  /** The lesson's own id — its first board, pinned first and never deleted. */
  lessonId: string
  /** The board this client is on; null while the first one is still loading. */
  currentId: string | null
  /** The teacher's board (never null: the lesson stands in for "none"). */
  teacherId: string
  /** Everyone in the lesson, each with the board they are on. */
  participants: Participant[]
  /** Whether the owner's controls — "+", rename, move, delete — are shown.
   *  The phone shell (#512) passes false even for the owner: there the strip
   *  is for turning pages, not for editing the lesson. */
  canEdit: boolean
  /** A request is in flight — the "+" is held until it lands, so one tap
   *  makes one board. */
  busy: boolean
  onSelect: (boardId: string) => void
  onCreate: () => void
  onRename: (boardId: string, name: string) => void
  onMove: (boardId: string, direction: -1 | 1) => void
  onDelete: (boardId: string) => void
}

/** (#176, ADR 014 §7 step 4) The strip of a lesson's boards, dropped down
 *  under the header: one tile per board — picture, name, who is on it — with
 *  the current one framed and the teacher's marked.
 *
 *  Prefer a newer live preview, with the stored thumbnail as fallback.
 *
 *  The tile is a `div[role=button]`, not a `<button>`: it holds the "⋮" menu
 *  trigger, and a button inside a button is invalid HTML that browsers repair
 *  by moving the inner one out. */
export function BoardStrip({
  boards, previews, lessonId, currentId, teacherId, participants, canEdit, busy,
  onSelect, onCreate, onRename, onMove, onDelete,
}: BoardStripProps) {
  const t = useT()
  // Non-null *is* the editing state, same as the header's own rename: the
  // two cannot disagree.
  const [renaming, setRenaming] = useState<{ id: string; draft: string } | null>(null)

  const submitRename = () => {
    const edit = renaming
    setRenaming(null)
    if (!edit) return
    const name = edit.draft.trim()
    const previous = boards.find(b => b.id === edit.id)?.name
    if (name && name !== previous) onRename(edit.id, name)
  }

  const countOn = (boardId: string) => participants.filter(p => p.boardId === boardId).length

  return (
    <section className={styles.list} aria-label={t('boards.title')}>
      <div className={styles.row}>
        {boards.map((board, index) => {
          const isCurrent = board.id === currentId
          const isTeacher = board.id === teacherId
          const people = countOn(board.id)
          const preview = previews.get(board.id)
          const thumbnail = preview && (!board.thumbnailUpdatedAt || preview.updatedAt > board.thumbnailUpdatedAt)
            ? preview.src
            : board.thumbnailUpdatedAt && apiPath('GET /api/rooms/:roomId/thumbnail', {
              params: { roomId: board.id }, query: { v: board.thumbnailUpdatedAt },
            })
          const isRenaming = renaming?.id === board.id
          return (
            <div
              key={board.id}
              role="button"
              tabIndex={0}
              aria-pressed={isCurrent}
              aria-label={board.name}
              className={clsx(styles.tile, isCurrent && styles.tileCurrent)}
              onClick={() => { if (!isRenaming) onSelect(board.id) }}
              onKeyDown={e => {
                if (isRenaming) return
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(board.id) }
              }}
            >
              <div className={styles.picture}>
                {thumbnail ? (
                  <img
                    src={thumbnail}
                    alt=""
                    loading="lazy"
                    draggable={false}
                  />
                ) : (
                  <Icon name="draw" />
                )}
                {isTeacher && (
                  <span className={styles.teacher} title={t('boards.teacherHere')} aria-label={t('boards.teacherHere')}>
                    <Icon name="school" />
                  </span>
                )}
                {people > 0 && (
                  <span className={styles.count} title={t('boards.people', { n: people })}>{people}</span>
                )}
              </div>
              <div className={styles.nameRow}>
                {isRenaming ? (
                  <input
                    className={styles.nameInput}
                    autoFocus
                    value={renaming.draft}
                    aria-label={t('boards.rename')}
                    onFocus={e => e.currentTarget.select()}
                    onChange={e => setRenaming({ id: board.id, draft: e.target.value })}
                    onClick={e => e.stopPropagation()}
                    onKeyDown={e => {
                      e.stopPropagation()
                      if (e.key === 'Enter') { e.preventDefault(); submitRename() }
                      if (e.key === 'Escape') { e.preventDefault(); setRenaming(null) }
                    }}
                    onBlur={submitRename}
                  />
                ) : (
                  <span className={styles.name} title={isCurrent ? t('boards.youAreHere') : board.name}>{board.name}</span>
                )}
                {canEdit && !isRenaming && (
                  // Stops the tile's own click: opening the menu is not a page
                  // turn. Menu's trigger already stops propagation of the
                  // click; this wrapper covers the keyboard path too.
                  <span onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
                    <Menu
                      triggerClassName={styles.menuTrigger}
                      triggerLabel={t('common.moreActions')}
                      trigger={<Icon name="more_vert" />}
                      actions={[
                        { label: t('boards.rename'), icon: 'edit', onClick: () => setRenaming({ id: board.id, draft: board.name }) },
                        {
                          label: t('boards.moveUp'), icon: 'keyboard_arrow_up',
                          onClick: () => onMove(board.id, -1),
                          // The lesson's own board is pinned first (ADR 014 §2);
                          // the one right after it has nowhere to go either.
                          disabled: board.id === lessonId || index <= 1,
                        },
                        {
                          label: t('boards.moveDown'), icon: 'keyboard_arrow_down',
                          onClick: () => onMove(board.id, 1),
                          disabled: board.id === lessonId || index >= boards.length - 1,
                        },
                        ...(board.id === lessonId ? [] : [{
                          label: t('boards.delete'), icon: 'delete' as const, danger: true,
                          onClick: () => onDelete(board.id),
                        }]),
                      ]}
                    />
                  </span>
                )}
              </div>
            </div>
          )
        })}
        {canEdit && (
          <button type="button" className={styles.add} onClick={onCreate} disabled={busy} title={t('boards.add')}>
            <Icon name="add" />
            <span>{t('boards.add')}</span>
          </button>
        )}
      </div>
    </section>
  )
}

interface TeacherChipProps {
  /** What the chip says — where following would take this student (#595:
   *  the teacher's board, their own work, or a work being shown to all). */
  text: string
  onReturn: () => void
}

/** (#176, ADR 014 §3) "Teacher is on …" — shown to a student who picked
 *  another board by hand. One tap goes to the teacher's board and switches
 *  following back on; the chip is the only way back into following, which is
 *  why it is a chip and not a line in a panel. */
export function TeacherChip({ text, onReturn }: TeacherChipProps) {
  const t = useT()
  return (
    <button
      type="button"
      className={styles.chip}
      onClick={onReturn}
      title={t('boards.returnToTeacher')}
    >
      <Icon name="school" />
      <span className={styles.chipText}>{text}</span>
    </button>
  )
}
