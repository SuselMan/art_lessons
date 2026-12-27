import type { LayerText } from '@grafetto/shared'
import { faceKey, fontCSS, runsOf, type TextRange } from './textRuns'

export function readSelection(el: HTMLElement): TextRange | undefined {
  const selection = el.ownerDocument.getSelection()
  if (!selection?.rangeCount) return
  const range = selection.getRangeAt(0)
  if (!el.contains(range.commonAncestorContainer)) return
  const prefix = range.cloneRange()
  prefix.selectNodeContents(el)
  prefix.setEnd(range.startContainer, range.startOffset)
  const start = prefix.toString().length
  const backward = !selection.isCollapsed && selection.anchorNode === range.endContainer &&
    selection.anchorOffset === range.endOffset
  return { start, end: start + range.toString().length, backward }
}

export function restoreSelection(el: HTMLElement, offsets: TextRange) {
  const current = readSelection(el)
  if (current && current.start === offsets.start && current.end === offsets.end &&
    !!current.backward === !!offsets.backward) return
  const range = document.createRange()
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  let pos = 0, started = false
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const end = pos + (node.textContent?.length ?? 0)
    if (!started && offsets.start <= end) {
      range.setStart(node, offsets.start - pos)
      started = true
    }
    if (offsets.end <= end) {
      range.setEnd(node, offsets.end - pos)
      const selection = el.ownerDocument.getSelection()
      // Keep the stationary endpoint as the anchor when the user drags
      // the leading handle, including across formatting boundaries.
      if (offsets.backward) selection?.setBaseAndExtent(node, offsets.end - pos, range.startContainer, range.startOffset)
      else selection?.setBaseAndExtent(range.startContainer, range.startOffset, node, offsets.end - pos)
      return
    }
    pos = end
  }
}

// Keep the browser's own editable nodes (and IME/undo state) while typing.
// Only rebuild when formatting splits or merges spans.
export function syncContent(el: HTMLElement, text: LayerText, families: Map<string, string>, selection: TextRange) {
  const runs = runsOf(text)
  const values = runs.map((r, i) => text.value.slice(runs[i - 1]?.end ?? 0, r.end))
  const rebuild = el.childNodes.length !== runs.length || values.some((v, i) => {
    const node = el.childNodes[i]
    return node.nodeName !== 'SPAN' || node.textContent !== v || node.hasChildNodes() && (node as HTMLElement).childElementCount > 0
  })
  if (rebuild) el.replaceChildren(...values.map(value => {
    const span = document.createElement('span')
    span.textContent = value
    return span
  }))
  runs.forEach((r, i) => {
    const span = el.children[i] as HTMLElement
    Object.assign(span.style, fontCSS(r, families.get(faceKey(r)) ?? 'inherit'), {
      color: r.color, textDecorationLine: [r.underline && 'underline', r.strike && 'line-through'].filter(Boolean).join(' ') || 'none',
      textDecorationThickness: Math.max(1, r.size / 16) + 'px', textUnderlineOffset: '.1em', textDecorationSkipInk: 'none',
    })
  })
  if (rebuild && document.activeElement === el) restoreSelection(el, selection)
}
