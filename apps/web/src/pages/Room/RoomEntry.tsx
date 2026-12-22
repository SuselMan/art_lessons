import { useState, useEffect, type ComponentType } from 'react'
import { useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { isBoardObserver } from './observerMode'
import { RestoreFailedOverlay } from './status/RestoreFailedOverlay'
import { RoomLoadingOverlay } from './status/RoomLoadingOverlay'
import { loadLocalBoard, type LocalBoard } from './net/localBoard'
import { ME_QUERY_KEY } from '../../lib/api/authState'
import { prepareBrushPresets, setBrushRoomScope } from '../../lib/api/brushLibrary'
import { NoWebGL } from './status/NoWebGL'
import { probeWebGL } from '../../lib/browser/webgl'

/** (#570) The route component. The editor below assumes a WebGL context is
 *  there for the taking — `new PencilEngine` throws otherwise, from a mount
 *  effect, and nothing between that throw and the root's unmount used to say
 *  a word. Asked once, here, before a single one of the editor's hooks runs:
 *  no socket is opened and no join is attempted for a browser that could not
 *  draw the answer anyway. The probe result is state, not a re-run per
 *  render — the reader gets a reload button, and a reload is the re-probe. */
export function RoomEntry({ editor: RoomEditor }: { editor: ComponentType<{ local: LocalBoard | null }> }) {
  const [webgl] = useState(() => probeWebGL())
  const { id } = useParams()
  const [entry] = useState(id)
  const client = useQueryClient()
  const [failed, setFailed] = useState(false)
  const [local, setLocal] = useState<LocalBoard | null>()
  useEffect(() => {
    let active = true
    async function readBoard() {
      if (!entry || isBoardObserver()) return null
      const online = navigator.onLine && !!client.getQueryData(ME_QUERY_KEY)
      const board = await loadLocalBoard(entry, online).catch(error => {
        if (online) return null
        throw error
      })
      if (active && board) {
        setBrushRoomScope(entry)
        const operations = [...(board.snapshot?.history ?? []), ...board.operations]
        await prepareBrushPresets(operations.map(op => 'preset' in op ? op.preset : undefined),
          operations.map(op => op.type === 'stroke' ? op.brushSource : undefined))
      }
      return board
    }
    void readBoard().then(board => { if (active) setLocal(board) }, () => { if (active) setFailed(true) })
    return () => { active = false }
  }, [entry, client])
  if (!webgl.ok) return <NoWebGL reason={webgl.reason} />
  if (failed) return <RestoreFailedOverlay reason="transfer" onRetry={() => window.location.reload()} />
  if (local === undefined) return <RoomLoadingOverlay fullscreen />

  return <RoomEditor local={local} />
}
