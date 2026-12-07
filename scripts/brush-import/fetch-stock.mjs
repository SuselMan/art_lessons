import {readFile, mkdir, writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {gunzipSync} from 'node:zlib'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../../',import.meta.url)),pin=JSON.parse(await readFile(new URL('./stock-catalog.json',import.meta.url),'utf8'))
const archive=fileURLToPath(new URL(`./resources/${pin.filename}`,import.meta.url)),bytes=await readFile(archive)
if(bytes.length!==pin.bytes||createHash('sha256').update(bytes).digest('hex')!==pin.sha256)throw Error('Stock catalog checksum mismatch')
const target=path.join(root,'apps/server/resources/brush-stock');await mkdir(target,{recursive:true})
execFileSync('tar',['-xzf',archive,'-C',target])
// #901: the pinned Deevad distribution predates Pixel EraserMode support.
const manifestPath = path.join(target, 'manifest.json')
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
const legacy = manifest.brushes.find(({ descriptor }) =>
  descriptor.id === 'imported-1e41924549ea74e7703132a5' && descriptor.version === 27)
if (legacy) {
  // The current importer converts the original CC0 preset with identical tip
  // assets. Keep the old descriptor for replay and ship the new identity.
  const corrected = structuredClone(legacy)
  corrected.descriptor.id = 'imported-23d1a828eed511bef55a6eb5'
  corrected.descriptor.behavior.erase = true
  corrected.descriptor.behavior.precision = {
    level: 5, auto: false, imprecisePosition: false, bitmapSize: { width: 64, height: 64 },
  }
  legacy.archived = true
  legacy.replacedBy = brushReference(corrected)
  manifest.brushes.push(corrected)
}
// #971: restore the Rake's original level-1 dab footprint reuse, keeping the
// existing independent mask and the immutable descriptor used by old strokes.
const rake = manifest.brushes.find(({ descriptor }) =>
  descriptor.id === 'imported-84bbbf1a5609b7b646fba403' && descriptor.version === 34)
if (rake) {
  const corrected = structuredClone(rake)
  corrected.descriptor.id = 'imported-2bdf23bc6ead4b255d1afab4'
  corrected.descriptor.behavior.precision = {
    level: 1, auto: false, imprecisePosition: true, bitmapSize: { width: 300, height: 300 },
  }
  rake.archived = true
  rake.replacedBy = brushReference(corrected)
  const alternate = manifest.brushes.find(({ descriptor }) =>
    descriptor.id === 'imported-0b2c3de5de2b00ad8183e55c' && descriptor.version === 128)
  if (alternate) {
    alternate.archived = true
    alternate.replacedBy = brushReference(corrected)
  }
  manifest.brushes.push(corrected)
}
// #980: the pinned Sharpen preset used fallback values for its KPP filterconfig.
// Retain the previous rendering identity for existing strokes.
const sharpen = manifest.brushes.find(({ descriptor }) =>
  descriptor.id === 'imported-fb4d298ac12766bbd6988781' && descriptor.version === 52)
if (sharpen) {
  const { id: previousId, ...descriptor } = sharpen.descriptor
  const filter = { ...descriptor.filter, radiusX: 4, radiusY: 4, amount: 2 }
  const rendering = { ...descriptor, filter }
  const hash = createHash('sha256').update(JSON.stringify({ previousId, filter })).digest('hex')
  const corrected = { ...sharpen, descriptor: { ...rendering, id: 'imported-' + hash.slice(0, 24) } }
  sharpen.archived = true
  sharpen.replacedBy = brushReference(corrected)
  manifest.brushes.push(corrected)
}
// Only explicitly reviewed aliases can retire a rendering identity.
function brushReference({ descriptor }) {
  return `brush:${descriptor.id}@${descriptor.version}`
}
const byReference = new Map(manifest.brushes.map(brush => [brushReference(brush), brush]))
if (byReference.size !== manifest.brushes.length) throw Error('Duplicate stock brush reference')
const superseded = JSON.parse(await readFile(new URL('./stock-superseded.json', import.meta.url), 'utf8'))
for (const [current, retired] of Object.entries(superseded)) {
  const replacement = byReference.get(current)
  if (!replacement || replacement.archived) throw Error(`Invalid stock replacement: ${current}`)
  for (const reference of retired) {
    const brush = byReference.get(reference)
    if (!brush || brush.archived || brush.name !== replacement.name || brush.source !== replacement.source) {
      throw Error(`Invalid superseded stock preset: ${reference} → ${current}`)
    }
    brush.archived = true
    brush.replacedBy = current
  }
}

// #976: install the pinned reimports while keeping the original identities
// available for existing strokes and resolving all catalog aliases to the new versions.
const parity = JSON.parse(await readFile(new URL('./stock-krita-parity.json', import.meta.url), 'utf8'))
for (const asset of parity.assets) {
  const match = /^asset:([0-9a-f]{64})$/.exec(asset.id)
  if (!match || asset.file !== match[1] + '.bin' || manifest.assets.some(item => item.id === asset.id)) {
    throw Error(`Invalid stock correction asset: ${asset.id}`)
  }
  const bytes = gunzipSync(await readFile(new URL(`./resources/${asset.file}.gz`, import.meta.url)))
  if (bytes.length !== asset.size ** 2 || createHash('sha256').update(bytes).digest('hex') !== match[1]) {
    throw Error(`Stock correction asset checksum mismatch: ${asset.id}`)
  }
  await writeFile(path.join(target, asset.file), bytes)
  manifest.assets.push(asset)
}
for (const [reference, changes] of Object.entries(parity.replacements)) {
  const previous = byReference.get(reference)
  if (!previous || previous.archived) throw Error(`Missing active stock preset: ${reference}`)
  const corrected = { ...previous, ...changes }
  const replacement = brushReference(corrected)
  if (byReference.has(replacement)) throw Error(`Duplicate stock correction: ${replacement}`)
  for (const brush of manifest.brushes) {
    if (brush.replacedBy === reference) brush.replacedBy = replacement
  }
  previous.archived = true
  previous.replacedBy = replacement
  manifest.brushes.push(corrected)
  byReference.set(replacement, corrected)
}

// Fail the build instead of silently publishing multiple versions of a stock
// preset. The source and name together allow unrelated presets sharing a title.
const activeSources = new Map()
for (const brush of manifest.brushes) {
  const reference = brushReference(brush)
  if (brush.archived) {
    const replacement = byReference.get(brush.replacedBy)
    if (brush.replacedBy && (!replacement || replacement.archived)) {
      throw Error(`Invalid stock alias: ${reference} → ${brush.replacedBy}`)
    }
    continue
  }
  const key = JSON.stringify([brush.source.normalize('NFC').trim().toLowerCase(), brush.name.normalize('NFC').trim().toLowerCase()])
  const previous = activeSources.get(key)
  if (previous) throw Error(`Duplicate active stock preset "${brush.name}": ${previous} and ${reference}`)
  activeSources.set(key, reference)
}

await writeFile(manifestPath, JSON.stringify(manifest))
console.log(`Verified stock catalog: ${manifest.brushes.filter(brush => !brush.archived).length} active brush presets`)
