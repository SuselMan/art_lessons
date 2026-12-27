import type { LayerState, LayerText } from '@grafetto/shared'
import { computeCompositeOrder, isLayerLocked, isVisibleUnderSolo } from '../../../lib/layers/layers'
import { applyMatrix, invertMatrix } from '../../../lib/transform/transformMath'
import { cachedFamily } from './textFonts'
import { syncContent } from './textContent'
import { emptyRange, faceKey, fontCSS, runsOf } from './textRuns'

type Point = { x: number; y: number }

// Measure in sheet coordinates. A point label owns just its lines, not all
// the blank space between the last character and the edge of the sheet.
function contains(text: LayerText, point: Point, width: number, pad: number) {
  const inverse = text.matrix && invertMatrix(text.matrix)
  if (text.matrix && !inverse) return false
  const local = inverse ? applyMatrix(inverse, point.x, point.y) : point
  const x = local.x - text.x, y = local.y - text.y
  const w = text.width ?? Math.max(text.size, width - text.x)
  if (x < -pad || x > w + pad || y < -pad) return false
  const box = document.createElement('div')
  const families = new Map(runsOf(text).map(r => [faceKey(r), cachedFamily(r.font, r.face)]))
  Object.assign(box.style, fontCSS(text, cachedFamily(text.font, text.face)), {
    position: 'fixed', visibility: 'hidden', top: '0', left: '0', width: w + 'px',
    whiteSpace: text.width ? 'pre-wrap' : 'pre', overflowWrap: 'anywhere',
    textAlign: text.align ?? 'start', lineHeight: (text.lineHeight ?? 125) / 100,
    letterSpacing: (text.tracking ?? 0) + 'px', fontKerning: text.kerning === false ? 'none' : 'auto',
    unicodeBidi: text.direction === 'auto' ? 'plaintext' : 'isolate',
  })
  box.dir = text.direction ?? 'ltr'
  syncContent(box, text, families, emptyRange)
  document.body.append(box)
  try {
    if (text.width) return y <= box.offsetHeight + pad
    const range = document.createRange()
    range.selectNodeContents(box)
    return Array.from(range.getClientRects()).some(r => x >= r.left - pad && x <= r.right + pad &&
      y >= r.top - pad && y <= r.bottom + pad)
  } finally { box.remove() }
}

export function textAt(state: LayerState, solo: string[], owner: boolean, point: Point, width: number, zoom: number) {
  for (const { id, opacity } of computeCompositeOrder(state).reverse()) {
    const item = state.items[id]
    if (opacity && item?.kind === 'layer' && item.textOnly && item.text &&
      !isLayerLocked(state, id, owner) && isVisibleUnderSolo(state, id, solo) &&
      contains(item.text, point, width, 4 / zoom)) return item
  }
}

export function caretAt(el: HTMLElement, x: number, y: number) {
  const doc = el.ownerDocument
  const position = doc.caretPositionFromPoint?.(x, y)
  const range = position ? undefined : doc.caretRangeFromPoint?.(x, y)
  const node = position?.offsetNode ?? range?.startContainer
  if (!node || !el.contains(node)) return
  const prefix = doc.createRange()
  prefix.selectNodeContents(el)
  prefix.setEnd(node, position?.offset ?? range!.startOffset)
  const start = prefix.toString().length
  return { start, end: start }
}
