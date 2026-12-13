import { useState } from 'react'
import clsx from 'clsx'

import type { AssignmentSummary } from '@grafetto/shared'

import { useT } from '../../../i18n'
import { Icon } from '../../../components/Icon'
import { IconButton } from '../../../components/Button'
import { Tooltip } from '../../../components/Tooltip'

import styles from './ClassPlaces.module.css'

interface ClassPlacesProps {
  isTeacher: boolean
  assignments: AssignmentSummary[]
  activeAssignmentId: string | null
  presence: ReadonlyMap<string | null, string[]>
  busy: boolean
  defaultName: string
  onStart: (name: string) => void
  onAssignment: (assignmentId: string) => void
  onTeacherBoard: () => void
  onMonitor?: () => void
}

export function ClassPlaces({
  isTeacher, assignments, activeAssignmentId, presence, busy, defaultName,
  onStart, onAssignment, onTeacherBoard, onMonitor,
}: ClassPlacesProps) {
  const t = useT()
  const [draft, setDraft] = useState<string | null>(null)

  const count = (id: string | null, onSelect: () => void) => {
    const names = presence.get(id) ?? []
    const label = names.join(', ') || t('class.noPresence')
    return (
      <Tooltip content={label}>
        <button type="button" className={styles.presence} aria-label={label} onClick={onSelect}>
          <Icon name="group" />
          <span>{names.length}</span>
        </button>
      </Tooltip>
    )
  }

  return (
    <section className={styles.places} aria-label={t('class.title')}>
      <div className={clsx(styles.row, activeAssignmentId === null && styles.rowActive)}>
        <button type="button" className={styles.label} onClick={onTeacherBoard}
          aria-current={activeAssignmentId === null ? 'true' : undefined}>
          <Icon name="school" />
          <span className={styles.name}>{t('class.teacherBoard')}</span>
        </button>
        {onMonitor && (
          <Tooltip content={t('class.monitor.open')}>
            <IconButton className={styles.monitor} icon="picture_in_picture_alt" variant="ghost" size="sm"
              aria-label={t('class.monitor.open')} onClick={onMonitor} />
          </Tooltip>
        )}
        {count(null, onTeacherBoard)}
      </div>
      <h3 className={styles.heading}>{t('class.assignments')}</h3>
      <ul className={styles.list}>
        {assignments.map(assignment => (
          <li key={assignment.id} className={clsx(styles.row, assignment.id === activeAssignmentId && styles.rowActive)}>
            <button type="button" className={styles.label}
              aria-current={assignment.id === activeAssignmentId ? 'true' : undefined}
              onClick={() => onAssignment(assignment.id)}>
              <Icon name="draw" />
              <span className={styles.name} title={assignment.name}>{assignment.name}</span>
            </button>
            {count(assignment.id, () => onAssignment(assignment.id))}
          </li>
        ))}
      </ul>

      {isTeacher && (draft === null ? (
        <div className={styles.addRow}>
          <button type="button" className={styles.add} onClick={() => setDraft(defaultName)}>
            <Icon name="add" />
            {t('class.newAssignment')}
          </button>
          <Tooltip content={t('class.startHint')}>
            <IconButton icon="info" variant="ghost" size="sm" aria-label={`${t('class.newAssignment')} — ${t('common.moreInfo')}`} />
          </Tooltip>
        </div>
      ) : (
        <form
          className={styles.form}
          onSubmit={e => {
            e.preventDefault()
            onStart(draft.trim() || defaultName)
            setDraft(null)
          }}
        >
          <input
            className={styles.input}
            autoFocus
            value={draft}
            maxLength={120}
            onChange={e => setDraft(e.target.value)}
            onFocus={e => e.currentTarget.select()}
            onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); setDraft(null) } }}
            aria-label={t('class.assignmentName')}
          />
          <div className={styles.formActions}>
            <button type="submit" className={styles.submit} disabled={busy}>
              {t(busy ? 'common.working' : 'class.start')}
            </button>
            <button type="button" className={styles.cancel} onClick={() => setDraft(null)}>{t('common.cancel')}</button>
          </div>
        </form>
      ))}
    </section>
  )
}
