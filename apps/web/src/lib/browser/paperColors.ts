const key = (author: string) => 'grafetto.paper-colors.' + author

export function readPaperColors(author: string | null) {
  const empty = { colors: [] as string[], followPaper: true }
  if (!author) return empty
  try {
    const saved = JSON.parse(localStorage.getItem(key(author)) ?? 'null')
    if (!Array.isArray(saved?.colors)) return empty
    const colors = new Set<string>()
    for (const color of saved.colors) {
      if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) colors.add(color.toLowerCase())
      if (colors.size === 5) break
    }
    return { colors: [...colors], followPaper: saved.followPaper === true }
  } catch { return empty }
}

export function rememberPaperColor(author: string | null, color: string | null) {
  if (!author) return
  const { colors } = readPaperColors(author)
  // Reset restores the texture's own default without erasing custom swatches.
  const next = color ? [color, ...colors.filter(c => c !== color)].slice(0, 5) : colors
  try {
    localStorage.setItem(key(author), JSON.stringify({ colors: next, followPaper: color === null }))
  } catch { /* Storage restrictions must not prevent room creation. */ }
}
