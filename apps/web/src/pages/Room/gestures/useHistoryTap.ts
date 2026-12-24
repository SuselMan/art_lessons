import { useEffect, useRef } from 'react'
import { useSettingsStore } from '../../../stores/settingsStore'
import { HistoryTap } from './historyTap'

export function useHistoryTap(view: HTMLElement | null, blocked: boolean, undo: () => void, redo: () => void) {
  const enabled = useSettingsStore(s => s.historyTaps)
  const actions = useRef({ undo, redo })
  actions.current = { undo, redo }
  useEffect(() => {
    if (!view || blocked || !enabled) return
    const tracker = new HistoryTap()
    let pen = false, penUntil = 0
    const cancel = () => { tracker.cancel(); pen = false }
    function pointer(e: PointerEvent) {
      if (e.pointerType === 'pen') {
        tracker.cancel()
        pen = e.buttons !== 0
        penUntil = e.timeStamp + 500
        return
      }
      if (e.pointerType !== 'touch') return
      const { pointerId: id, clientX: x, clientY: y, timeStamp: time } = e
      if (e.type === 'pointercancel' || pen || time < penUntil || Math.max(e.width, e.height) > 35) {
        tracker.cancel()
        return
      }
      if (e.type === 'pointerdown') {
        if (!(e.target instanceof Element) || !view?.contains(e.target) ||
            e.target.closest('button,input,textarea,select,[role="dialog"],[role="slider"]')) {
          tracker.cancel()
          return
        }
        tracker.down(id, x, y, time, Math.max(e.width, e.height))
      } else if (e.type === 'pointermove') tracker.move(id, x, y)
      else {
        const action = tracker.up(id, x, y, time)
        if (action) actions.current[action]()
      }
    }
    const events = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'] as const
    for (const event of events) window.addEventListener(event, pointer, true)
    window.addEventListener('blur', cancel)
    return () => {
      for (const event of events) window.removeEventListener(event, pointer, true)
      window.removeEventListener('blur', cancel)
    }
  }, [view, blocked, enabled])
}
