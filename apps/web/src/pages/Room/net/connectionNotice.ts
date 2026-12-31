import type { TranslationKey } from '../../../i18n'

/** Everything the connection notice's wording depends on. */
export interface ConnectionNoticeInput {
  /** Socket is connected right now. */
  connected: boolean
  /** The socket has completed a connection at least once on this mount.
   *  Stays false for an offline draft until it actually connects. */
  everConnected: boolean
  /** Operations queued but not yet confirmed by the server. */
  pending: number
  /** How many of those have stopped retrying on their own (#298's
   *  MAX_ATTEMPTS) — still queued and persisted, but no longer trying. */
  stalled: number
}

/** Which message ConnectionBanner shows, or null for "say nothing".
 *
 *  Its own module rather than inline in the component because the interesting
 *  part is not the markup, it is which state a given (connected,
 *  everConnected, pending, stalled) tuple is — including the ones that must
 *  stay silent. That is worth a test; a `<Notice>` with an icon is not.
 */
export function connectionNotice(
  { connected, everConnected, pending, stalled }: ConnectionNoticeInput,
): { key: TranslationKey; n: number } | null {
  // A live socket: the banner has nothing left to say about a queue that is
  // simply draining. (#376) It used to report exactly that — "Saving N
  // strokes…" — which meant a banner appearing and leaving on every single
  // stroke, and a message that was gone again before it could be read. That
  // state moved to the header's permanent indicator (SyncIndicator.tsx), where
  // a steady fact belongs. What is left here are the two cases that are not
  // a fact but a problem: a socket that is down, and work that has stopped
  // retrying — neither of which resolves itself in a moment.
  if (connected && stalled === 0) return null

  // Local edits, including a restored queue, do not imply a dropped connection.
  if (!connected && !everConnected) return null

  if (!connected) {
    return pending > 0
      ? { key: 'room.connection.offlineWithPending', n: pending }
      : { key: 'room.connection.offline', n: 0 }
  }
  return { key: 'room.connection.stalled', n: stalled }
}
