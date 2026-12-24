import type { BoardPreview } from '../useBoardPreviews'
import { apiPath } from '../../../lib/api/api'
import { memo, useState } from 'react'
import clsx from 'clsx'
import type { AssignmentSummary, BoardSummary, Participant, RoomJoinRequest } from '@grafetto/shared'
import { useT } from '../../../i18n'
import { Modal } from '../../../components/Modal'
import { useParticipantProfile } from '../../../lib/api/useParticipantProfile'
import { Avatar } from '../../../components/Avatar'
import { Icon } from '../../../components/Icon'
import { Menu } from '../../../components/Menu'
import styles from './ParticipantsPanel.module.css'

interface ParticipantsPanelProps {
  voiceMembers?: ReadonlySet<string>
  voiceSpeakers?: ReadonlySet<string>
  participants: Participant[]
  previews?: ReadonlyMap<string, BoardPreview>
  selectedAssignmentId?: string | null
  activeAssignmentId?: string | null
  boards: readonly BoardSummary[]
  assignments: readonly AssignmentSummary[]
  teacherBoardId?: string
  /** The viewer's own userId — their row is labelled and never gets actions. */
  myUserId: string | null
  // (#254/#257/#259) Only the owner gets the per-participant actions — everyone
  // else still sees the same list and the same statuses, just without controls.
  isOwner: boolean
  onToggleFreeze?: (userId: string, frozen: boolean) => void
  /** (#380) People asking to be let in, above the list of people already in.
   *  Only ever non-empty for the owner — see useJoinQueue. */
  joinRequests?: RoomJoinRequest[]
  /** Which request's answer is in flight; that row's buttons go quiet. */
  resolvingRequestId?: string | null
  onResolveJoinRequest?: (requestId: string, approved: boolean) => void
  /** (#595, ADR 015 §11) Who has a hand up. Shown to everyone — a raised hand
   *  in a room is not private; the teacher lowers one by tapping it. */
  handsRaised?: readonly string[]
  onLowerHand?: (userId: string) => void
  /** (#595) The teacher's way to a student's work: their board in the
   *  assignment the class is on (or was last on), if they have one. */
  workOf?: (userId: string) => string | undefined
  onOpenWork?: (boardId: string) => void
}

interface JoinQueueSectionProps {
  requests: RoomJoinRequest[]
  resolvingId: string | null
  onResolve?: (requestId: string, approved: boolean) => void
}

/** (#380) "Waiting to join", above the participants list.
 *
 *  Exists because the queue was only visible from the access panel, which is
 *  two clicks into settings and therefore somewhere a teacher mid-lesson never
 *  looks — a student five minutes late was knocking on a door nobody could
 *  hear. This is the same queue and the same two endpoints as
 *  `RoomAccessControl`; nothing else about access control is duplicated here,
 *  because nothing else about it needs an answer *now*.
 *
 *  Not rendered at all when nobody is waiting: an empty box explaining its own
 *  emptiness is exactly what the access panel is for. */
function JoinQueueSection({ requests, resolvingId, onResolve }: JoinQueueSectionProps) {
  const t = useT()

  return (
    <section className={styles.queue}>
      <h3 className={styles.queueHeading}>
        {t('room.joinQueue.heading')}
        <span className={styles.queueCount}>{requests.length}</span>
      </h3>
      <ul className={styles.queueList}>
        {requests.map(request => {
          const busy = resolvingId === request.id
          return (
            <li key={request.id} className={styles.queueRow}>
              <span className={styles.queueIdentity}>
                <span className={styles.name} title={request.name}>{request.name}</span>
                {/* The address they are asking with — the difference between
                    recognizing a student and guessing, same as in the access
                    panel's own queue. */}
                {request.email && (
                  <span className={styles.queueEmail} title={request.email}>{request.email}</span>
                )}
              </span>
              {/* Buttons on their own row rather than beside the name: the
                  panel's content column is 256px wide, and two 40px-tall touch
                  targets plus an ellipsised name in one line leaves the name
                  about four characters. */}
              <div className={styles.queueActions}>
                <button
                  type="button"
                  className={styles.approveBtn}
                  disabled={busy}
                  onClick={() => onResolve?.(request.id, true)}
                >
                  <Icon name="check" />
                  {t('access.approve')}
                </button>
                <button
                  type="button"
                  className={styles.denyBtn}
                  disabled={busy}
                  onClick={() => onResolve?.(request.id, false)}
                >
                  <Icon name="close" />
                  {t('access.deny')}
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** (#328) The participants tab of the right-hand SidePanel: one row per person
 *  in the room, their live status, and — for the owner — a "⋮" of moderation
 *  actions on each of them.
 *
 *  Replaces the row of colored dots that used to live in the top header
 *  (`ParticipantsBar`, #38). The dots carried the same three states, but a
 *  22px circle can only ever *hint* at them: the name lived in a tooltip a
 *  tablet has no way to show, and the freeze control was a 14px badge that
 *  appeared on hover — also not a thing on a tablet. They also grew the header
 *  without bound as a class filled up, which is exactly what #320 is
 *  unpicking.
 *
 *  Wrapped in memo for the same reason ParticipantsBar was (#127): Room
 *  re-renders on every pointermove while panning (#126), and none of these
 *  props change during one. */
export const ParticipantsPanel = memo(function ParticipantsPanel({
  participants, boards, assignments, teacherBoardId, myUserId, isOwner, onToggleFreeze,
  joinRequests, resolvingRequestId = null, onResolveJoinRequest,
  previews, selectedAssignmentId, activeAssignmentId, handsRaised = [], onLowerHand, workOf, onOpenWork, voiceMembers, voiceSpeakers,
}: ParticipantsPanelProps) {
  const t = useT()

  const [profileId, setProfileId] = useState<string | null>(null)
  const person = participants.find(p => p.userId === profileId)
  const profile = useParticipantProfile(person?.userId)

  // (#380) Owner-only twice over: the queue only ever arrives non-empty for
  // the owner (the endpoint that fills it is 403 for everyone else), and this
  // re-states it so a future caller passing the prop unconditionally can't
  // show a student who else is knocking.
  const queue = isOwner ? joinRequests ?? [] : []

  // Deliberately not an early return the way the empty list used to be: with
  // nobody in the room yet but someone waiting at the door, the door is the
  // part that matters.
  return (
    <>
      {person && (
        <Modal size="sm" title={t('nav.profile')} onClose={() => setProfileId(null)}>
          <div className={styles.profile}>
            <Avatar className={styles.photo} name={person.name} userId={person.userId} src={profile.data?.avatar ?? null} />
            <strong>{person.name}</strong>
            <p>{profile.isPending ? t('common.loading') : profile.isError ? t('profile.loadFailed')
              : profile.data?.bio || t('profile.empty')}</p>
          </div>
        </Modal>
      )}
      {queue.length > 0 && (
        <JoinQueueSection
          requests={queue}
          resolvingId={resolvingRequestId}
          onResolve={onResolveJoinRequest}
        />
      )}

      {participants.length === 0 ? (
        <p className={styles.empty}>{t('room.participants.empty')}</p>
      ) : (
        <ul className={styles.list}>
          {participants.map(p => {
            const board = boards.find(b => b.id === p.boardId)
            const frozen = p.role !== 'owner' && (p.frozen || !!board?.frozen)
            const assignment = assignments.find(a => a.id === (p.assignmentId ?? board?.assignmentId))
            const work = selectedAssignmentId
              ? boards.find(b => b.assignmentId === selectedAssignmentId && b.ownerId === p.userId)
              : undefined
            const live = work ? previews?.get(work.id) : undefined
            const thumbnail = work && (live && (!work.thumbnailUpdatedAt || live.updatedAt > work.thumbnailUpdatedAt)
              ? live.src : work.thumbnailUpdatedAt
                ? apiPath('GET /api/rooms/:roomId/thumbnail', { params: { roomId: work.id }, query: { v: work.thumbnailUpdatedAt } })
                : undefined)
            const isSelf  = p.userId === myUserId
            // The owner can't be frozen server-side (rooms.ts's
            // setParticipantFrozen), so there is nothing to offer on their row —
            // including the viewer's own row when the viewer is the owner. The
            // room-wide freeze in the panel header is the owner's own control.
            const canModerate = isOwner && p.role !== 'owner' && !isSelf
            const visitBoardId = canModerate && activeAssignmentId
              ? boards.find(b => b.assignmentId === (selectedAssignmentId ?? activeAssignmentId) && b.ownerId === p.userId)?.id
              : undefined

            // Use the actual board, not the class destination. Unknown private
            // boards stay unnamed rather than showing an incorrect location.
            const status = frozen
              ? t('room.participant.drawingFrozen')
              : assignment
                ? assignment.name
                : teacherBoardId !== undefined && p.boardId === teacherBoardId
                  ? t('room.participant.atTeacher')
                  : board?.name
            const tags = p.role === 'owner' ? [t('room.participant.owner'), status].filter(Boolean) : [status].filter(Boolean)

            const speaking = voiceSpeakers?.has(p.userId)

            return (
              <li key={p.userId} className={clsx(styles.row, speaking && styles.speaking)}>
                <button type="button" className={styles.profileTrigger} aria-haspopup="dialog"
                  aria-label={t('profile.view', { name: p.name })} onClick={() => setProfileId(p.userId)}>
                  {work ? (
                    <span className={styles.workPreview} aria-hidden="true">
                      {thumbnail ? <img src={thumbnail} alt="" draggable={false} /> : <Icon name="draw" />}
                    </span>
                  ) : (
                    <Avatar name={p.name} userId={p.userId} className={frozen ? styles.dotFrozen : undefined}>
                      {frozen ? <Icon name="ac_unit" /> : undefined}
                    </Avatar>
                  )}

                  <span className={styles.identity}>
                    <span className={styles.name} title={p.name}>
                      {p.name}
                      {isSelf && <span className={styles.selfTag}>{t('room.participants.you')}</span>}
                    </span>
                    {/* Joined rather than concatenated with a translated separator —
                        same reasoning as the old ParticipantsBar tooltip: a suffix
                        that carries its own punctuation is the kind of thing that
                        gets lost in translation. */}
                    <span className={clsx(styles.status, frozen && styles.statusFrozen)} title={tags.join(' · ')}>
                      {tags.join(' · ')}
                    </span>
                  </span>
                </button>

                {voiceMembers?.has(p.userId) && (
                  <span className={styles.voiceStatus}>{t(speaking ? 'voice.speaking' : 'voice.connected')}</span>
                )}

                {handsRaised.includes(p.userId) && (isOwner && onLowerHand ? (
                  <button
                    type="button"
                    className={clsx(styles.rowIconBtn, styles.hand)}
                    onClick={() => onLowerHand(p.userId)}
                    title={t('class.lowerHandOf', { name: p.name })}
                    aria-label={t('class.lowerHandOf', { name: p.name })}
                  >
                    <Icon name="front_hand" />
                  </button>
                ) : (
                  <span className={clsx(styles.rowIconBtn, styles.hand)} title={t('class.handRaised')} role="img" aria-label={t('class.handRaised')}>
                    <Icon name="front_hand" />
                  </span>
                ))}

                {isOwner && !isSelf && workOf && onOpenWork && (() => {
                  const work = workOf(p.userId)
                  return work && (
                    <button
                      type="button"
                      className={styles.rowIconBtn}
                      onClick={() => onOpenWork(work)}
                      title={t('class.openWorkOf', { name: p.name })}
                      aria-label={t('class.openWorkOf', { name: p.name })}
                    >
                      <Icon name="draw" />
                    </button>
                  )
                })()}

                {canModerate && (
                  <Menu
                    triggerClassName={styles.rowMenuBtn}
                    triggerLabel={t('common.moreActions')}
                    trigger={<Icon name="more_vert" />}
                    actions={[
                      ...(visitBoardId && onOpenWork ? [{
                        label: t('room.participants.visit'),
                        onClick: () => onOpenWork(visitBoardId),
                      }] : []),
                      {
                        label: t(p.frozen ? 'room.participants.unfreeze' : 'room.participants.freeze'),
                        onClick: () => onToggleFreeze?.(p.userId, !p.frozen),
                      },
                      // Room access control (block/kick — one action, see #226:
                      // the kick endpoint is what writes the RoomBlock) has no
                      // server side yet. Listed disabled rather than hidden so the
                      // moderation menu reads as a complete set from the start.
                      {
                        label: t('room.participants.ban'),
                        onClick: () => {},
                        danger: true,
                        disabled: true,
                        title: t('room.participants.banUnavailable'),
                      },
                    ]}
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
})

interface RoomActionsProps {
  isOwner: boolean
  roomFrozen: boolean
  onToggleRoomFrozen: () => void
}

/** #870: freeze the selected shared board. Personal freezes remain in each
 *  participant's menu. The caller hides this control on personal boards.
 *
 *  Non-owners get nothing here — the tab header is then just its title. */
export function ParticipantsRoomActions({ isOwner, roomFrozen, onToggleRoomFrozen }: RoomActionsProps) {
  const t = useT()
  if (!isOwner) return null
  return (
    <button
      type="button"
      className={clsx(styles.headerBtn, roomFrozen && styles.headerBtnActive)}
      onClick={onToggleRoomFrozen}
      title={t(roomFrozen ? 'room.unfreeze' : 'room.freeze')}
      aria-label={t(roomFrozen ? 'room.unfreezeShort' : 'room.freezeShort')}
      aria-pressed={roomFrozen}
    >
      <Icon name="ac_unit" />
      <span>{t(roomFrozen ? 'room.freezeState.on' : 'room.freezeState.off')}</span>
    </button>
  )
}
