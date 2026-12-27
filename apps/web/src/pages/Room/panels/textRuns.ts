import type { LayerText, TextRun, TextStyle } from '@grafetto/shared'
import { fontFaces } from './textFonts'

export type TextRange = { start: number; end: number; backward?: boolean }
export const emptyRange: TextRange = { start: 0, end: 0 }
export function styleOf({ font, face, color, size, underline, strike }: TextStyle): TextStyle {
  return { font, face, color, size, underline: underline || undefined, strike: strike || undefined }
}
export function runsOf(text: LayerText): TextRun[] {
  return text.runs ?? [{ ...styleOf(text), end: text.value.length }]
}
export function selectedRuns(text: LayerText, { start, end }: TextRange) {
  const runs = runsOf(text)
  return start === end ? runs : runs.filter((r, i) => r.end > start && (runs[i - 1]?.end ?? 0) < end)
}
function pack(text: LayerText, parts: TextRun[]): LayerText {
  const runs: TextRun[] = []
  for (const part of parts) {
    const prev = runs.at(-1)
    if (part.end <= (prev?.end ?? 0)) continue
    const style = styleOf(part)
    if (prev && JSON.stringify(styleOf(prev)) === JSON.stringify(style)) prev.end = part.end
    else runs.push({ ...style, end: part.end })
  }
  return { ...text, ...styleOf(runs[0] ?? text), runs: runs.length > 1 ? runs : undefined }
}

export function formatRange(text: LayerText, range: TextRange, change: (style: TextStyle) => Partial<TextStyle>) {
  if (!text.value) return { ...text, ...change(text) }
  const { start, end } = range.start === range.end ? { start: 0, end: text.value.length } : range
  const parts: TextRun[] = []
  let from = 0
  for (const run of runsOf(text)) {
    if (run.end <= start || from >= end) parts.push(run)
    else {
      if (from < start) parts.push({ ...run, end: start })
      parts.push({ ...run, ...change(run), end: Math.min(end, run.end) })
      if (run.end > end) parts.push(run)
    }
    from = run.end
  }
  return pack(text, parts)
}

// Bound the common prefix by the caret so typing into repeated letters
// keeps the styles on the correct side of the edit.
export function replaceValue(text: LayerText, value: string, caret: number, before: TextRange) {
  if (!text.runs || !value) return { ...text, value, runs: undefined }
  let start = 0
  while (start < caret && start < text.value.length && text.value[start] === value[start]) start++
  let oldEnd = text.value.length, end = value.length
  while (end > caret && oldEnd > start && text.value[oldEnd - 1] === value[end - 1]) { oldEnd--; end-- }
  const source = before.start !== before.end ? before.start : Math.max(0, start - 1)
  const inherited = text.runs.find(r => r.end > source) ?? text.runs.at(-1)!
  return pack({ ...text, value }, [
    ...text.runs.map(r => ({ ...r, end: Math.min(start, r.end) })),
    { ...inherited, end },
    ...text.runs.filter(r => r.end > oldEnd).map(r => ({ ...r, end: r.end + end - oldEnd })),
  ])
}

export function faceInfo(style: TextStyle) {
  const faces = fontFaces(style.font ?? '')
  const face = style.face ?? faces[0]
  const italic = face.endsWith('i')
  const bold = parseInt(face) >= 600
  const alternate = italic ? face.slice(0, -1) : face + 'i'
  const distance = (f: string) => Math.abs(parseInt(f) - (bold ? 400 : 700))
  const boldFace = faces.filter(f => f.endsWith('i') === italic && (parseInt(f) >= 600) !== bold)
    .sort((a, b) => distance(a) - distance(b))[0]
  return { faces, face, bold, italic, boldFace, italicFace: faces.includes(alternate) ? alternate : undefined }
}

export function faceKey(style: TextStyle) {
  return JSON.stringify([style.font ?? '', style.face ?? fontFaces(style.font ?? '')[0]])
}
export function fontCSS(style: TextStyle, family: string) {
  const face = style.face ?? fontFaces(style.font ?? '')[0]
  const google = style.font?.startsWith('google:')
  return {
    fontFamily: family, fontSize: Math.max(6, Math.min(1024, style.size || 16)) + 'px',
    fontWeight: google ? '400' : String(parseInt(face)),
    fontStyle: !google && face.endsWith('i') ? 'italic' : 'normal',
  }
}
