import { useState, useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { LocalBoard } from './net/localBoard'
import { ME_QUERY_KEY } from '../../lib/api/authState'
import { useT } from '../../i18n'
import type { RoomStatePayload } from './restoreRoomState'
import type { useBoardStream } from './useBoardStream'
import { notifyError } from '../../stores/noticeStore'
import { fetchMe } from '../../lib/api/api'

export function useLocalSnapshot(local: LocalBoard | null, stream: ReturnType<typeof useBoardStream>['stream']) {
  const { pendingIdsRef, latestKnownSeqRef, restoredSeqRef } = stream
  const pendingSnapshotRef = useRef<RoomStatePayload | null>(null)
  useState(() => {
    if (!local) return
    pendingSnapshotRef.current = {
      latestSnapshotSeq: null, tailOperations: local.operations, participants: [local.self],
      palette: local.palette, frozen: local.frozen,
    }
    for (const op of local.operations) {
      if (!op.seq && (op.type === 'layer_add' || op.type === 'folder_add')) pendingIdsRef.current.add(op.layerId)
    }
    latestKnownSeqRef.current = restoredSeqRef.current = stream.lastConfirmedSeqRef.current = local.head
  })
  return pendingSnapshotRef
}

export function useLocalConnection(local: LocalBoard | null, roomContentReady: boolean) {
  const queryClient = useQueryClient()
  const t = useT()
  const [localReady, setLocalReady] = useState(!local)
  useEffect(() => {
    if (!local || localReady || !roomContentReady) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    async function verify() {
      clearTimeout(timer)
      if (!navigator.onLine) return
      try {
        const me = await fetchMe()
        if (stopped) return
        if (me.userId !== local?.author) {
          notifyError(t('create.wrongAuthor'), { key: 'local-author', durationMs: null })
          return
        }
        queryClient.setQueryData(ME_QUERY_KEY, me)
        setLocalReady(true)
      } catch {
        if (!stopped) timer = setTimeout(verify, 5000)
      }
    }
    void verify()
    window.addEventListener('online', verify)
    return () => {
      stopped = true
      clearTimeout(timer)
      window.removeEventListener('online', verify)
    }
  }, [local, localReady, roomContentReady, queryClient, t])

  return localReady
}
