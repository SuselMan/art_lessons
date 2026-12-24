import { LAYER_BLEND_MODES } from '@grafetto/shared'
import { readPsd, type Layer } from 'ag-psd'
import type { BoardFile } from './boardFile'

/** One document-sized PNG per layer, including the offset of trimmed PSD planes. */
export function psdBoard(bytes: ArrayBuffer, name: string): BoardFile {
  const view = new DataView(bytes)
  const width = view.getUint32(18), height = view.getUint32(14)
  if (view.getUint32(0) !== 0x38425053 || view.getUint16(4) !== 1 || view.getUint16(22) !== 8 ||
      view.getUint16(24) !== 3 || Math.min(width, height) < 100 || Math.max(width, height) > 4096) throw Error('Unsupported PSD')
  const psd = readPsd(bytes, { skipThumbnail: true, skipCompositeImageData: true, totalMemoryLimit: 256 * 1024 * 1024 })
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  let count = 0
  function stack(layers: Layer[], depth: number): BoardFile['layers'] {
    if (depth > 32) throw Error('Group depth')
    return [...layers].reverse().map(layer => {
      const common = { name: layer.name ?? 'Layer', visible: !layer.hidden, opacity: layer.opacity ?? 1 }
      if (layer.children) return { ...common, children: stack(layer.children, depth + 1) }
      if (++count * width * height > 64 * 1024 * 1024) throw Error('Document too large')
      ctx.clearRect(0, 0, width, height)
      if (layer.canvas) ctx.drawImage(layer.canvas, layer.left ?? 0, layer.top ?? 0)
      return { ...common, image: canvas.toDataURL(), clipped: !!layer.clipping,
        alphaLocked: !!layer.transparencyProtected, blendMode: LAYER_BLEND_MODES.find(m => m === layer.blendMode) }
    })
  }
  return { format: 'grafetto-board-1', name, paper: 'flat', backgroundVisible: false,
    width, height, x: 0, y: 0, infinite: false, layers: stack(psd.children ?? [], 0) }
}
