import { useEffect, useState } from 'react'
import { isBrushGradient } from '@grafetto/shared'
import { useT } from '../../i18n'
import { api } from '../../lib/api/api'
import { notifyError } from '../../stores/noticeStore'
import { useRoomStore, type CanvasGradientSelection } from '../../stores/roomStore'

interface CompiledGradient {
  selection: CanvasGradientSelection
  foreground: string
  background: string
  palette?: string
}

export function useCanvasGradient(enabled: boolean, color?: [number, number, number]) {
  const selected = useRoomStore(s => s.canvasGradientSelection)
  const board = useRoomStore(s => s.boardId)
  const background = useRoomStore(s => s.canvasGradientBackground) + 'ff'
  const selection = enabled && selected?.room === board ? selected : undefined
  const foreground = (color ?? [0, 0, 0]).map(n => Math.round(n * 255).toString(16).padStart(2, '0')).join('') + 'ff'
  const [compiled, setCompiled] = useState<CompiledGradient>()
  const t = useT()
  const current = Boolean(selection && compiled && compiled.selection === selection
    && compiled.foreground === foreground && compiled.background === background)
  useEffect(() => {
    if (!selection || current) return
    let cancelled = false
    const pending = setTimeout(async () => {
      try {
        const bytes = new Uint8Array(await selection.file.arrayBuffer())
        if (cancelled) return
        const chunks: string[] = []
        for (let offset = 0; offset < bytes.length; offset += 16384) {
          chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 16384)))
        }
        const { palette } = await api('POST /api/brush-library/canvas-gradient', {
          body: { format: selection.format, source: btoa(chunks.join('')), foreground, background },
        })
        if (!isBrushGradient(palette)) throw Error('Invalid canvas gradient palette')
        if (!cancelled) setCompiled({ selection, foreground, background, palette })
      } catch {
        if (cancelled) return
        setCompiled({ selection, foreground, background })
        notifyError(t('canvasGradient.error'))
      }
    }, 140)
    return () => { cancelled = true; clearTimeout(pending) }
  }, [selection, foreground, background, current, t])
  return { palette: current ? compiled?.palette : undefined, pending: Boolean(selection && !current) }
}
