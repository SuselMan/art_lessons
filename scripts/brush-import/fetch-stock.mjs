import {readFile, mkdir, writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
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
  manifest.brushes.push(corrected)
  await writeFile(manifestPath, JSON.stringify(manifest))
}
console.log(`Verified stock catalog: ${manifest.brushes.filter(brush => !brush.archived).length} active brush presets`)
