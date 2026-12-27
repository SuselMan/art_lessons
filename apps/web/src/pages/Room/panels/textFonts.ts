import '@fontsource/pt-sans/400.css'
import '@fontsource/pt-serif/400.css'
import '@fontsource/caveat/400.css'
import '@fontsource/roboto-mono/400.css'
import '@fontsource/pt-sans/400-italic.css'
import '@fontsource/pt-sans/700.css'
import '@fontsource/pt-sans/700-italic.css'
import '@fontsource/pt-serif/400-italic.css'
import '@fontsource/pt-serif/700.css'
import '@fontsource/pt-serif/700-italic.css'
import '@fontsource/roboto-mono/100.css'
import '@fontsource/roboto-mono/100-italic.css'
import '@fontsource/roboto-mono/200.css'
import '@fontsource/roboto-mono/200-italic.css'
import '@fontsource/roboto-mono/300.css'
import '@fontsource/roboto-mono/300-italic.css'
import '@fontsource/roboto-mono/400-italic.css'
import '@fontsource/roboto-mono/500.css'
import '@fontsource/roboto-mono/500-italic.css'
import '@fontsource/roboto-mono/600.css'
import '@fontsource/roboto-mono/600-italic.css'
import '@fontsource/roboto-mono/700.css'
import '@fontsource/roboto-mono/700-italic.css'
import '@fontsource/caveat/500.css'
import '@fontsource/caveat/600.css'
import '@fontsource/caveat/700.css'
import catalog from './googleFonts.json'

export const bundled = ['PT Sans', 'PT Serif', 'Roboto Mono', 'Caveat']
export const google = new Map<string, string[]>(Object.entries(catalog))
const basic = ['400', '400i', '700', '700i']
export function fontFaces(id: string) {
  if (id.startsWith('google:')) return google.get(id.slice(7)) ?? ['400']
  if (id === 'Caveat') return ['400', '500', '600', '700']
  if (id === 'Roboto Mono') return google.get(id)!.filter(face => parseInt(face) <= 700)
  return !id || bundled.includes(id) ? basic : ['400']
}

export function faceName(face: string) {
  const names: Record<number, string> = { 100: 'Thin', 200: 'Extra Light', 300: 'Light', 400: 'Regular',
    500: 'Medium', 600: 'Semi Bold', 700: 'Bold', 800: 'Extra Bold', 900: 'Black' }
  const weight = parseInt(face)
  return face === '400i' ? 'Italic' : (names[weight] ?? weight) + (face.endsWith('i') ? ' Italic' : '')
}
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
async function googleFamily(name: string, signal?: AbortSignal, style?: string) {
  const entry = google.get(name)
  if (!entry) throw Error()
  const url = new URL('https://fonts.googleapis.com/css2')
  const variant = style ?? entry[0]
  if (!entry.includes(variant)) throw Error()
  url.searchParams.set('family', name + (variant.endsWith('i') ? ':ital,wght@1,' : ':wght@') + parseInt(variant))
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

export async function resolveFont(id: string, style?: string) {
  if (!id) return 'system-ui'
  if (bundled.includes(id)) return '"' + id + '"'
  const key = id.startsWith('google:') && style && style !== fontFaces(id)[0] ? id + ':' + style : id
  const cached = loaded.get(key)
  if (cached) return cached
  const device = installed.get(id)
  if (device) return register(id, await (await device.blob()).arrayBuffer())
  if (!id.startsWith('google:')) throw Error()
  const { alias, faces } = await googleFamily(id.slice(7), undefined, style)
  for (const face of faces) document.fonts.add(face)
  loaded.set(key, alias)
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

// Hit testing must not start network requests for every text layer.
export function cachedFamily(id = '', face?: string) {
  if (bundled.includes(id)) return '"' + id + '"'
  return loaded.get(id.startsWith('google:') && face && face !== fontFaces(id)[0] ? id + ':' + face : id) ?? 'system-ui'
}
