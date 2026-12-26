import '@fontsource/pt-sans/400.css'
import '@fontsource/pt-serif/400.css'
import '@fontsource/caveat/400.css'
import '@fontsource/roboto-mono/400.css'
import catalog from './googleFonts.json'

export const bundled = ['PT Sans', 'PT Serif', 'Roboto Mono', 'Caveat']
export const google = new Map<string, (number | boolean)[]>(Object.entries(catalog))
type DeviceFont = { postscriptName: string; fullName: string; blob(): Promise<Blob> }
export const queryFonts = typeof window === "undefined" ? undefined : (window as Window & { queryLocalFonts?: () => Promise<DeviceFont[]> }).queryLocalFonts
const installed = new Map<string, DeviceFont>()
const loaded = new Map<string, string>()
let sequence = 0

export let recent: string[] = []
export function rememberFont(id: string) {
  recent = [id, ...recent.filter(other => other !== id)].slice(0, 4)
}

export async function listDeviceFonts() {
  const fonts = await queryFonts!.call(window)
  for (const font of fonts) installed.set('device:' + font.postscriptName, font)
  return [...installed].map(([id, font]) => ({ id, name: font.fullName }))
}

async function register(id: string, data: ArrayBuffer) {
  const alias = 'GrafettoFont' + ++sequence
  const face = await new FontFace(alias, data).load()
  document.fonts.add(face)
  loaded.set(id, alias)
  return alias
}

export async function importFont(file: File) {
  if (file.size > 32 * 1024 * 1024) throw Error()
  const data = await file.arrayBuffer()
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  const id = 'file:' + Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') + ':' + file.name.slice(-160)
  if (!loaded.has(id)) await register(id, data)
  return id
}

export function fontLabel(id: string) {
  return installed.get(id)?.fullName ?? id.replace(/^(google:|device:|file:[a-f0-9]+:)/, '')
}

// Only visible previews or a selected catalog entry can cause a network request.
// Never interpolate a remote layer's CSS, file URL or text into a request.
async function googleFamily(name: string, signal?: AbortSignal) {
  const entry = google.get(name)
  if (!entry) throw Error()
  const url = new URL('https://fonts.googleapis.com/css2')
  url.searchParams.set('family', name + ':wght@' + entry[1])
  const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000) })
  if (!response.ok) throw Error()
  const css = new CSSStyleSheet()
  css.replaceSync(await response.text())
  const alias = 'GrafettoFont' + ++sequence
  const faces: FontFace[] = []
  for (const rule of css.cssRules) {
    if (!(rule instanceof CSSFontFaceRule)) continue
    const src = rule.style.getPropertyValue('src').match(/url\(["']?(https:\/\/fonts\.gstatic\.com\/[\w./?=&%-]+)["']?\)/)
    if (!src) continue
    const range = rule.style.getPropertyValue('unicode-range')
    faces.push(new FontFace(alias, 'url("' + src[1] + '")', range ? { unicodeRange: range } : {}))
  }
  if (!faces.length) throw Error()
  return { alias, faces }
}

export async function resolveFont(id: string) {
  if (!id) return 'system-ui'
  if (bundled.includes(id)) return '"' + id + '"'
  const cached = loaded.get(id)
  if (cached) return cached
  const device = installed.get(id)
  if (device) return register(id, await (await device.blob()).arrayBuffer())
  if (!id.startsWith('google:')) throw Error()
  const { alias, faces } = await googleFamily(id.slice(7))
  for (const face of faces) document.fonts.add(face)
  loaded.set(id, alias)
  return alias
}

export function localFonts() {
  return [...installed.keys(), ...Array.from(loaded.keys()).filter(id => id.startsWith('file:'))]
}

// Scrolling through the catalog must not retain thousands of faces in the document.
export async function previewFont(id: string, signal: AbortSignal) {
  if (loaded.has(id) || !id || bundled.includes(id)) return resolveFont(id)
  const device = installed.get(id)
  const localAlias = device ? 'GrafettoFont' + ++sequence : ''
  const { alias, faces } = device
    ? { alias: localAlias, faces: [new FontFace(localAlias, await (await device.blob()).arrayBuffer())] }
    : await googleFamily(id.slice(7), signal)
  signal.throwIfAborted()
  for (const face of faces) document.fonts.add(face)
  signal.addEventListener('abort', () => { for (const face of faces) document.fonts.delete(face) }, { once: true })
  return alias
}
