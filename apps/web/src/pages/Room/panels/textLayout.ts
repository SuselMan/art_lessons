import type { LayerText } from '@grafetto/shared'

// Let the browser wrap using its own shaping and word boundaries. Read the
// resulting visual lines once at commit, preserving explicit blank lines.
function visualLines(el: HTMLTextAreaElement) {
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
    for (const paragraph of el.value.split('\n')) {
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

export function paintText(ctx: CanvasRenderingContext2D, el: HTMLTextAreaElement, text: LayerText, font: string) {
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
