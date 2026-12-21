import { useCallback, useMemo, useRef, useState, type RefObject } from 'react'
import { nanoid } from 'nanoid'

import type { LayerState } from '@grafetto/shared'

import type { PencilEngineAPI } from '../../engine'
import { useT } from '../../i18n'
import { useRoomStore } from '../../stores/roomStore'
import { recoveryOperations } from './net/lostWork'

import type { Recovery } from './net/recoveryQueue'

/** What the banner reports. `restoredLayerIds` non-empty means the content was
 *  actually recovered onto fresh layers and the banner offers to undo that;
 *  empty means there was nothing recoverable — a rejected merge/transform —
 *  and it stays the plain notice it has always been. */
export interface LostWork {
  layerNames: string[]
  restoredLayerIds: string[]
}

export interface LostWorkDeps {
  engineRef: RefObject<PencilEngineAPI | null>
  /** useLogDerivedState's snapshot base — where a deleted layer's name may
   *  still be remembered. */
  restoredLayerStateRef: RefObject<LayerState | null>
}

/** The outbox owns the timer and durable ids. Paint through the confirmed
 * stream only, so local dispatch cannot enqueue the same replacements twice. */
export function useLostWork({ engineRef, restoredLayerStateRef }: LostWorkDeps) {
  const t = useT()
  const translate = useRef(t)
  translate.current = t
  const [lostWork, setLostWork] = useState<LostWork | null>(null)
  const recovery = useMemo<Recovery>(() => ({
    author: () => useRoomStore.getState().userId,
    plan: lost => {
      const { layerState: live, userId } = useRoomStore.getState()
      return recoveryOperations({
        lost, live, log: engineRef.current?.getOperations() ?? [], restored: restoredLayerStateRef.current, userId,
        unnamedLayer: translate.current('room.lostWork.unnamedLayer'),
        restoredName: name => translate.current('room.lostWork.restoredLayerName', { name }),
        newId: () => nanoid(10), now: () => Date.now(),
      })
    },
    complete: setLostWork,
  }), [engineRef, restoredLayerStateRef])
  const resetLostWork = useCallback(() => setLostWork(null), [])
  return { lostWork, setLostWork, recovery, resetLostWork }
}
