import type { LayerText } from '@grafetto/shared'

// Let the browser wrap using its own shaping and word boundaries. Read the
// resulting visual lines once at commit, preserving explicit blank lines.
function visualLines(el: HTMLElement) {
  const mirror = document.createElement('div')
  const css = getComputedStyle(el)
  Object.assign(mirror.style, {
    position: 'fixed', visibility: 'hidden', pointerEvents: 'none', left: '0', top: '0',
    width: css.width, font: css.font, lineHeight: css.lineHeight, whiteSpace: css.whiteSpace,
    overflowWrap: css.overflowWrap, wordBreak: css.wordBreak, letterSpacing: css.letterSpacing,
  })
  mirror.style.fontKerning = css.fontKerning
  mirror.dir = el.dir
  document.body.append(mirror)
  try {
    const lines: { value: string; direction: 'ltr' | 'rtl' }[] = []
    const range = document.createRange()
    for (const paragraph of (el.textContent ?? '').split('\n')) {
      const node = document.createTextNode(paragraph)
      mirror.replaceChildren(node)
      const direction = getComputedStyle(mirror).direction === 'rtl' ? 'rtl' : 'ltr'
      let start = 0, top = 0
      for (let i = 0; i < paragraph.length; i++) {
        range.setStart(node, i)
        range.setEnd(node, i + 1)
        const y = range.getBoundingClientRect().top
        if (i && y - top > parseFloat(css.lineHeight) / 2) {
          lines.push({ value: paragraph.slice(start, i), direction })
          start = i
        }
        top = y
      }
      lines.push({ value: paragraph.slice(start), direction })
    }
    return lines
  } finally { mirror.remove() }
}

export function paintText(ctx: CanvasRenderingContext2D, el: HTMLElement, text: LayerText, font: string) {
  if (text.runs) return paintRuns(ctx, el, text)
  ctx.font = font
  ctx.fillStyle = text.color
  ctx.fontKerning = text.kerning === false ? 'none' : 'auto'
  ctx.letterSpacing = (text.tracking ?? 0) + 'px'
  const metrics = ctx.measureText('Mg')
  const step = text.size * (text.lineHeight ?? 125) / 100
  const baseline = (step + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2
  const width = text.width ?? Math.max(text.size, ctx.canvas.width - text.x)
  const thickness = Math.max(1, text.size / 16)
  visualLines(el).forEach(({ value, direction }, i) => {
    ctx.direction = direction
    const align = text.align ?? (direction === 'rtl' ? 'right' : 'left')
    ctx.textAlign = align
    const factor = align === 'center' ? .5 : align === 'right' ? 1 : 0
    const x = text.x + width * factor
    const y = text.y + baseline + i * step
    ctx.fillText(value, x, y)
    if (!text.underline && !text.strike) return
    const length = ctx.measureText(value).width
    const start = x - length * factor
    if (text.underline) ctx.fillRect(start, y + text.size * .1, length, thickness)
    if (text.strike) ctx.fillRect(start, y - text.size * .3, length, thickness)
  })
}

// Measure the same styled spans outside the zoomed/rotated viewport. DOM
// ranges give each fragment its actual position after wrapping and bidi.
function paintRuns(ctx: CanvasRenderingContext2D, el: HTMLElement, text: LayerText) {
  const mirror = el.cloneNode(true) as HTMLElement
  mirror.removeAttribute('contenteditable')
  // Editing a newline can leave several adjacent text nodes inside one run.
  mirror.normalize()
  Object.assign(mirror.style, { position: 'fixed', visibility: 'hidden', left: '0', top: '0', height: 'auto' })
  document.body.append(mirror)
  try {
    const origin = mirror.getBoundingClientRect()
    const range = document.createRange()
    ctx.textAlign = 'left'
    ctx.fontKerning = text.kerning === false ? 'none' : 'auto'
    ctx.letterSpacing = (text.tracking ?? 0) + 'px'
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    text.runs!.forEach((run, i) => {
      const span = mirror.children[i] as HTMLElement
      const node = span.firstChild
      if (!node?.textContent) return
      const css = getComputedStyle(span)
      ctx.font = [css.fontStyle, css.fontWeight, css.fontSize, css.fontFamily].join(' ')
      ctx.fillStyle = run.color
      const metrics = ctx.measureText('Mg')
      const thickness = Math.max(1, run.size / 16)
      let value = '', left = 0, right = 0, top = 0, height = 0, rtl = false
      function flush() {
        if (!value) return
        ctx.direction = rtl ? 'rtl' : 'ltr'
        const x = text.x + left - origin.left
        const y = text.y + top - origin.top + (height + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2
        ctx.fillText(value, x, y)
        if (run.underline) ctx.fillRect(x, y + run.size * .1, right - left, thickness)
        if (run.strike) ctx.fillRect(x, y - run.size * .3, right - left, thickness)
        value = ''
      }
      for (const { index, segment } of segmenter.segment(node.textContent)) {
        if (segment === '\n') { flush(); continue }
        range.setStart(node, index)
        range.setEnd(node, index + segment.length)
        const box = range.getBoundingClientRect()
        if (value && (Math.abs(box.top - top) > .5 || box.left > right + 1 || box.right < left - 1)) flush()
        if (!value) {
          left = box.left; right = box.right; top = box.top; height = box.height
          rtl = css.direction === 'rtl'
        } else {
          if (box.left < left) rtl = true
          if (box.right > right) rtl = false
          left = Math.min(left, box.left); right = Math.max(right, box.right)
        }
        value += segment
      }
      flush()
    })
  } finally { mirror.remove() }
}
