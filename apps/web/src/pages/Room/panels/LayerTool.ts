import { useEffect, type PointerEvent } from 'react'
import type { OperationDraft } from '@grafetto/shared'
import { isModalOpen } from '../../../components/Modal/modalSlot'
import type { PencilEngineAPI } from '../../../engine'
import { clientToCanvas, type ViewportTransform } from '../viewport/pointerTransform'

export interface LayerToolProps {
  owner: boolean
  engine: PencilEngineAPI
  dispatch: (draft: OperationDraft) => unknown
  close: () => void
  editor: HTMLElement
  vp: ViewportTransform
  hand: boolean
}

export function sheetPoint(event: PointerEvent<HTMLElement>, vp: ViewportTransform, width: number, height: number) {
  const box = event.currentTarget.getBoundingClientRect()
  const p = clientToCanvas(event.clientX - box.left, event.clientY - box.top, vp, { width, height })
  return { x: Math.round(p.x), y: Math.round(p.y) }
}

export function useExitTool(close: () => void) {
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.isComposing || isModalOpen() || e.defaultPrevented) return
      e.preventDefault()
      close()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [close])
}
