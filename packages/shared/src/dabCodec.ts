import {isSourceTwist,isSourceTangentialPressure,canonicalTwist} from './recordedPenInput.js'
import type { Dab, StrokeOperation } from './stroke.js'

// (#366) Compact encoding for a stroke operation's dab array.
//
// A legacy dab is ten numbers; v2 optionally adds a captured normalized speed.
// Serialized as JSON it measures ~250 bytes — a figure
// taken from real room data, not estimated (see engine/index.ts's
// STROKE_DAB_CHUNK_LIMIT). Packed as ten float32s it is 40, and base64 brings
// that back to ~53: a little under 5x, on the wire, in Postgres, in the room
// history that lives in RAM (#207), and in the JSON.parse/stringify either
// side of all three.
//
// That ratio matters because the count is not bounded by anything the user
// perceives. The brush is sized in world units and dab spacing follows the
// brush, so the number of dabs tracks a stroke's *world* length — the same
// hand movement at 10% zoom covers ten times the world distance and costs ten
// times the dabs. Zooming out is exactly when a teacher sketches broadly.
//
// Base64 inside the operation's JSON rather than a real binary field:
// `Operation.data` is a Prisma `Json` column and the operation travels through
// socket.io, the log, undo/redo and the snapshot path as one plain object.
// Threading a separate binary attachment through all of that would buy back
// the 33% base64 overhead at the cost of touching every one of those seams —
// and with perMessageDeflate now on (#366), that overhead is largely
// recovered on the wire anyway, since base64 of packed floats still
// compresses.

/** Order fields are written in. Changing it changes the format — see
 *  DAB_PACK_VERSION. */
const FIELDS = [
  'x', 'y', 'pressure', 'tiltX', 'tiltY', 'size', 'aspectRatio', 'angle', 'opacity', 't',
] as const satisfies ReadonlyArray<keyof Dab>

const FLOATS_PER_DAB = FIELDS.length
const BYTES_PER_DAB = FLOATS_PER_DAB * 4

/** Maximum supported layout. Encoding remains v1 when speed is absent on all
 * dabs. V2 adds one float, with -1 meaning absent only on the wire (mixed data).
 * Zero means a measured zero and must never be treated as missing.
 * V3 adds optional source allocation size and deterministic Size response.
 * The two source channels use -1 for absence; encoding remains v1/v2 otherwise.
 * V4 adds a float64 raw source angle; positive Infinity means absent only on
 * the wire. Every finite angle, including -1 and zero, remains representable.
 * V5 adds float64 author elapsed milliseconds with the same absent sentinel.
 * Versions 1–4 retain their exact layouts when no sourceTime is present.
 * V6 adds two optional F32 pen inputs (positive Infinity absence); versions1–5
 * remain byte-identical when neither new channel is present.
 * V7 adds two optional paired F64 Round Marker geometry values, with positive
 * Infinity in both slots for absence; versions 1–6 keep their existing bytes.
 * V8 adds optional F64 user-effective auto-generator diameter; zero is
 * distinct from absence (positive Infinity). This capture is WIP only.
 * V9 adds the generator scale. V10 adds the F64 Tangent Normal view angle. V11 adds the U8 mirror mask.
 * V12 adds the F64 spacing refresh draw count. Zero represents absence.
 * Written as a prefix
 *  on every packed payload so a client meeting an encoding it does not know
 *  says so instead of silently painting garbage — the log is permanent, and a
 *  room recorded today gets replayed by clients built much later. Costs two
 *  characters per stroke, not per dab. */
export const DAB_PACK_VERSION = 12

// float32, not float64, and that is a real (if tiny) loss rather than pure
// repacking: dab values are computed in double precision and rounded here.
// Worst case is world coordinates, where float32 resolves ~0.008 units at a
// magnitude of 100 000 — far below a pixel, and far below the sub-pixel
// sampling error #303 is about. It is safe for *consistency* regardless of
// size: every participant decodes the same rounded numbers, so no two clients
// can drift apart from this. Doubles would halve the saving for precision
// nothing downstream can express. Source angle is the explicit exception:
// its F64 value participates in integer allocation before rasterization.
//
// Explicitly little-endian on both sides rather than letting Float32Array
// take the platform's byte order. Every target in practice is little-endian,
// but "in practice" is not a property to bake into a permanent log format
// that clients on unknown future hardware must read.
const LITTLE_ENDIAN = true

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  // Chunked rather than one spread call: a long stroke is tens of thousands
  // of bytes and String.fromCharCode(...bytes) blows the argument limit.
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/** Optional recorded source request inputs; zero scale is distinct from absence. */
export function isDabSourceSize(value: unknown): value is number {
  return typeof value==='number' && Number.isFinite(value) && Math.fround(value)>0 && value<=100000
}
export function isDabSourceAngle(value: unknown): value is number {
  return typeof value==='number' && Number.isFinite(value)
}
export function isDabSourceTime(value: unknown): value is number {
  return typeof value==='number' && Number.isFinite(value) && value>=0 && value<=Number.MAX_SAFE_INTEGER
}
export function isDabNormalRotation(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= Math.PI
}
export function isDabSpacingRandomDraws(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}
export function isDabNormalMirror(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 3
}
export function isDabSourceScale(value: unknown): value is number {
  return typeof value==='number' && Number.isFinite(value) && value>=0 && value<=1
}

/** Packs dabs into the base64 form a StrokeOperation carries. */
export function packDabs(dabs: Dab[]): string {
  const source=dabs.some(dab=>dab.sourceSize!==undefined || dab.sourceScale!==undefined)
  const version=dabs.some(dab=>dab.spacingRandomDraws!==undefined)?12:dabs.some(dab=>dab.normalMirror!==undefined)?11:dabs.some(dab=>dab.normalRotation!==undefined)?10:dabs.some(dab=>dab.generatorSourceScale!==undefined)?9:dabs.some(dab=>dab.generatorDiameter!==undefined)?8:dabs.some(dab=>dab.markerSourceSize!==undefined||dab.markerSourceScale!==undefined)?7:dabs.some(dab=>dab.sourceTwist!==undefined||dab.sourceTangentialPressure!==undefined)?6:dabs.some(dab=>dab.sourceTime!==undefined)?5:dabs.some(dab=>dab.sourceAngle!==undefined)?4:source?3:dabs.some(dab=>dab.normalizedSpeed!==undefined)?2:1
  const stride=BYTES_PER_DAB+(version>=2?4:0)+(version>=3?8:0)+(version>=4?8:0)+(version>=5?8:0)+(version>=6?8:0)+(version>=7?16:0)+(version>=8?8:0)+(version>=9?8:0)+(version>=10?8:0)+(version>=11?1:0)+(version>=12?8:0)
  const buffer = new ArrayBuffer(dabs.length * stride)
  const view = new DataView(buffer)
  let offset = 0
  for (const dab of dabs) {
    for (const field of FIELDS) {
      view.setFloat32(offset, dab[field], LITTLE_ENDIAN)
      offset += 4
    }
    if(version>=2){
      const speed=dab.normalizedSpeed
      if(speed!==undefined && (!Number.isFinite(speed)||speed<0||speed>1))throw new Error('packed dabs: invalid normalized speed')
      view.setFloat32(offset,speed??-1,LITTLE_ENDIAN)
      offset+=4
    }
    if(version>=3){
      if(dab.sourceSize!==undefined && !isDabSourceSize(dab.sourceSize))throw new Error('packed dabs: invalid source size')
      if(dab.sourceScale!==undefined && !isDabSourceScale(dab.sourceScale))throw new Error('packed dabs: invalid source scale')
      view.setFloat32(offset,dab.sourceSize??-1,LITTLE_ENDIAN);offset+=4
      view.setFloat32(offset,dab.sourceScale??-1,LITTLE_ENDIAN);offset+=4
    }
    if(version>=4){
      if(dab.sourceAngle!==undefined && !isDabSourceAngle(dab.sourceAngle))throw new Error('packed dabs: invalid source angle')
      view.setFloat64(offset,dab.sourceAngle??Infinity,LITTLE_ENDIAN);offset+=8
    }
    if(version>=5){
      if(dab.sourceTime!==undefined && !isDabSourceTime(dab.sourceTime))throw new Error('packed dabs: invalid source time')
      view.setFloat64(offset,dab.sourceTime??Infinity,LITTLE_ENDIAN);offset+=8
    }

    if(version>=6){
      if(dab.sourceTwist!==undefined&&!isSourceTwist(dab.sourceTwist))throw Error('packed dabs: invalid source twist')
      if(dab.sourceTangentialPressure!==undefined&&!isSourceTangentialPressure(dab.sourceTangentialPressure))throw Error('packed dabs: invalid tangential pressure')
      view.setFloat32(offset,dab.sourceTwist===undefined?Infinity:canonicalTwist(dab.sourceTwist),LITTLE_ENDIAN);offset+=4
      view.setFloat32(offset,dab.sourceTangentialPressure??Infinity,LITTLE_ENDIAN);offset+=4
    }
    if(version>=7){
      const size=dab.markerSourceSize,scale=dab.markerSourceScale
      if((size===undefined)!==(scale===undefined)||size!==undefined&&(!isDabSourceSize(size)||!isDabSourceScale(scale)))throw Error('packed dabs: invalid marker source geometry')
      view.setFloat64(offset,size??Infinity,LITTLE_ENDIAN);offset+=8
      view.setFloat64(offset,scale??Infinity,LITTLE_ENDIAN);offset+=8
    }
    if(version>=8){const n=dab.generatorDiameter;if(n!==undefined&&(!Number.isFinite(n)||n<0||n>100000))throw Error('packed dabs: invalid generator diameter');view.setFloat64(offset,n??Infinity,LITTLE_ENDIAN);offset+=8}
    if(version>=9){const n=dab.generatorSourceScale;if(n!==undefined&&!isDabSourceScale(n))throw Error('packed dabs: invalid generator scale');view.setFloat64(offset,n??Infinity,LITTLE_ENDIAN);offset+=8}
    if(version>=10){
      const angle=dab.normalRotation
      if(angle!==undefined&&!isDabNormalRotation(angle))throw Error('packed dabs: invalid normal rotation')
      view.setFloat64(offset,angle??Infinity,LITTLE_ENDIAN);offset+=8
    }
    if(version>=11){
      const mirror=dab.normalMirror
      if(mirror!==undefined&&!isDabNormalMirror(mirror))throw Error('packed dabs: invalid normal mirror')
      view.setUint8(offset++,mirror??0)
    }
    if(version>=12){
      const count=dab.spacingRandomDraws
      if(count!==undefined&&!isDabSpacingRandomDraws(count))throw Error('packed dabs: invalid spacing random draws')
      view.setFloat64(offset,count??0,LITTLE_ENDIAN);offset+=8
    }
  }
  return `${version}:${toBase64(new Uint8Array(buffer))}`
}

/** Inverse of packDabs. Throws on a payload that is not a whole number of
 *  dabs — that means a truncated or foreign encoding, and painting the
 *  prefix of it would put content on the canvas that nobody drew. */
export function unpackDabs(packed: string): Dab[] {
  const separator = packed.indexOf(':')
  const version = separator === -1 ? NaN : Number(packed.slice(0, separator))
  if (version !== 1 && version !== 2 && version !== 3 && version !== 4 && version !== 5 && version !== 6 && version !== 7 && version !== 8 && version !== 9 && version !== 10 && version !== 11 && version !== DAB_PACK_VERSION) {
    throw new Error(`packed dabs: unknown encoding version ${packed.slice(0, Math.max(separator, 0)) || '(none)'}`)
  }
  if(version>=6&&packed.slice(0,separator)!==String(version))throw Error('packed dabs: noncanonical prefix')
  const bytes = fromBase64(packed.slice(separator + 1))
  const stride=BYTES_PER_DAB+(version>=2?4:0)+(version>=3?8:0)+(version>=4?8:0)+(version>=5?8:0)+(version>=6?8:0)+(version>=7?16:0)+(version>=8?8:0)+(version>=9?8:0)+(version>=10?8:0)+(version>=11?1:0)+(version>=12?8:0)
  if (bytes.length % stride !== 0) {
    throw new Error(`packed dabs: ${bytes.length} bytes is not a multiple of ${stride}`)
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const dabs: Dab[] = []
  let offset = 0
  for (let i = 0; i < bytes.length / stride; i++) {
    const dab = {} as Dab
    for (const field of FIELDS) {
      dab[field] = view.getFloat32(offset, LITTLE_ENDIAN)
      offset += 4
    }
    if(version>=2){
      const speed=view.getFloat32(offset,LITTLE_ENDIAN);offset+=4
      if(speed!==-1){
        if(!Number.isFinite(speed)||speed<0||speed>1)throw new Error('packed dabs: invalid normalized speed')
        dab.normalizedSpeed=speed
      }
    }
    if(version>=3){
      const size=view.getFloat32(offset,LITTLE_ENDIAN);offset+=4
      const scale=view.getFloat32(offset,LITTLE_ENDIAN);offset+=4
      if(size!==-1){if(!isDabSourceSize(size))throw new Error('packed dabs: invalid source size');dab.sourceSize=size}
      if(scale!==-1){if(!isDabSourceScale(scale))throw new Error('packed dabs: invalid source scale');dab.sourceScale=scale}
    }
    if(version>=4){
      const angle=view.getFloat64(offset,LITTLE_ENDIAN);offset+=8
      if(angle!==Infinity){
        if(!isDabSourceAngle(angle))throw new Error('packed dabs: invalid source angle')
        dab.sourceAngle=angle
      }
    }
    if(version>=5){
      const time=view.getFloat64(offset,LITTLE_ENDIAN);offset+=8
      if(time!==Infinity){
        if(!isDabSourceTime(time))throw new Error('packed dabs: invalid source time')
        dab.sourceTime=time
      }
    }
    if(version>=6){
      const twist=view.getFloat32(offset,LITTLE_ENDIAN);offset+=4
      const tangential=view.getFloat32(offset,LITTLE_ENDIAN);offset+=4
      if(twist!==Infinity){if(!isSourceTwist(twist))throw Error('packed dabs: invalid source twist');dab.sourceTwist=twist}
      if(tangential!==Infinity){if(!isSourceTangentialPressure(tangential))throw Error('packed dabs: invalid tangential pressure');dab.sourceTangentialPressure=tangential}
    }
    if(version>=7){
      const size=view.getFloat64(offset,LITTLE_ENDIAN);offset+=8
      const scale=view.getFloat64(offset,LITTLE_ENDIAN);offset+=8
      if(size!==Infinity||scale!==Infinity){if(!isDabSourceSize(size)||!isDabSourceScale(scale))throw Error('packed dabs: invalid marker source geometry');dab.markerSourceSize=size;dab.markerSourceScale=scale}
    }
    if(version>=8){const n=view.getFloat64(offset,LITTLE_ENDIAN);offset+=8;if(n!==Infinity){if(!Number.isFinite(n)||n<0||n>100000)throw Error('packed dabs: invalid generator diameter');dab.generatorDiameter=n}}
    if(version>=9){const n=view.getFloat64(offset,LITTLE_ENDIAN);offset+=8;if(n!==Infinity){if(!isDabSourceScale(n))throw Error('packed dabs: invalid generator scale');dab.generatorSourceScale=n}}
    if(version>=10){
      const angle=view.getFloat64(offset,LITTLE_ENDIAN);offset+=8
      if(angle!==Infinity){
        if(!isDabNormalRotation(angle))throw Error('packed dabs: invalid normal rotation')
        dab.normalRotation=angle
      }
    }
    if(version>=11){
      const mirror=view.getUint8(offset++)
      if(mirror!==0){
        if(!isDabNormalMirror(mirror))throw Error('packed dabs: invalid normal mirror')
        dab.normalMirror=mirror
      }
    }
    if(version>=12){
      const count=view.getFloat64(offset,LITTLE_ENDIAN);offset+=8
      if(count!==0){
        if(!isDabSpacingRandomDraws(count))throw Error('packed dabs: invalid spacing random draws')
        dab.spacingRandomDraws=count
      }
    }
    dabs.push(dab)
  }
  return dabs
}

/** The dabs of a stroke operation, whichever way it happens to carry them.
 *  Every consumer must go through this rather than reading `dabs` or
 *  `dabsPacked` — an operation from before #366 has only the former and one
 *  recorded since has only the latter, and both replay forever.
 *
 *  Decodes on each call rather than caching: replay paints an operation's
 *  dabs once and moves on, and the one caller that reads the same operation
 *  repeatedly (a peer's live-stroke reveal, which walks the array as time
 *  passes) holds its own reference to the result. */
export function strokeDabs(op: StrokeOperation): Dab[] {
  const plain=op.dabs
  if (plain) {
    for(const dab of plain){
      if(dab.spacingRandomDraws!==undefined&&!isDabSpacingRandomDraws(dab.spacingRandomDraws))throw Error('plain dabs: invalid spacing random draws')
      if(dab.normalMirror!==undefined&&!isDabNormalMirror(dab.normalMirror))throw Error('plain dabs: invalid normal mirror')
      if(dab.normalRotation!==undefined&&!isDabNormalRotation(dab.normalRotation))throw Error('plain dabs: invalid normal rotation')
      if(dab.generatorSourceScale!==undefined&&!isDabSourceScale(dab.generatorSourceScale))throw Error('plain dabs: invalid generator scale')
      if(dab.generatorDiameter!==undefined&&(!Number.isFinite(dab.generatorDiameter)||dab.generatorDiameter<0||dab.generatorDiameter>100000))throw Error('plain dabs: invalid generator diameter')
      if((dab.markerSourceSize===undefined)!==(dab.markerSourceScale===undefined)||dab.markerSourceSize!==undefined&&(!isDabSourceSize(dab.markerSourceSize)||!isDabSourceScale(dab.markerSourceScale)))throw Error('plain dabs: invalid marker source geometry')
      if(dab.sourceTwist!==undefined&&!isSourceTwist(dab.sourceTwist))throw Error('plain dabs: invalid source twist')
      if(dab.sourceTangentialPressure!==undefined&&!isSourceTangentialPressure(dab.sourceTangentialPressure))throw Error('plain dabs: invalid tangential pressure')
      if(dab.sourceTime!==undefined && !isDabSourceTime(dab.sourceTime))throw new Error('plain dabs: invalid source time')
      if(dab.sourceAngle!==undefined && !isDabSourceAngle(dab.sourceAngle))throw new Error('plain dabs: invalid source angle')
      if(dab.sourceSize!==undefined && !isDabSourceSize(dab.sourceSize))throw new Error('plain dabs: invalid source size')
      if(dab.sourceScale!==undefined && !isDabSourceScale(dab.sourceScale))throw new Error('plain dabs: invalid source scale')
      const speed=dab.normalizedSpeed
      if(speed!==undefined && (!Number.isFinite(speed)||speed<0||speed>1))throw new Error('plain dabs: invalid normalized speed')
    }
    return plain
  }
  return op.dabsPacked ? unpackDabs(op.dabsPacked) : []
}

/** Whether descriptor-aware admission must inspect the new generator channel. */
export function strokeMayHaveGeneratorDiameter(op: StrokeOperation): boolean {
  return (Array.isArray(op.dabs)&&op.dabs.some(d=>d!=null&&typeof d==='object'&&(d.generatorDiameter!==undefined||d.generatorSourceScale!==undefined)))
    || typeof op.dabsPacked==='string'&&(op.dabsPacked.startsWith('8:')||op.dabsPacked.startsWith('9:')||op.dabsPacked.startsWith('10:')||op.dabsPacked.startsWith('11:')||op.dabsPacked.startsWith('12:'))
    || op.strokeEndSample?.generatorDiameter!==undefined || op.strokeEndSample?.generatorSourceScale!==undefined
    || typeof op.strokeEndSamplePacked==='string'&&(op.strokeEndSamplePacked.startsWith('1|8:')||op.strokeEndSamplePacked.startsWith('1|9:')||op.strokeEndSamplePacked.startsWith('1|10:')||op.strokeEndSamplePacked.startsWith('1|11:')||op.strokeEndSamplePacked.startsWith('1|12:'))
}

/** Binary scalar for endpoint metadata; uses the same explicit endian/base64 law. */
export function packEndpointBaseSize(value: number): string {
  const bytes=new Uint8Array(8)
  new DataView(bytes.buffer).setFloat64(0,value,LITTLE_ENDIAN)
  return toBase64(bytes)
}
export function unpackEndpointBaseSize(text: string): number {
  const bytes=fromBase64(text)
  if(bytes.length!==8 || toBase64(bytes)!==text)throw Error('endpoint: invalid scalar')
  return new DataView(bytes.buffer).getFloat64(0,LITTLE_ENDIAN)
}

/** Validate only the new optional ABI before operation permission early returns. */
export function hasValidRecordedPenOperation(value:unknown):boolean {
 if(!value||typeof value!=='object')return false
 const op=value as Record<string,unknown>;if(op.type!=='stroke')return true
 const token=typeof op.preset==='string'?/^brush:[A-Za-z0-9-]+@(\d+)(?::[A-Za-z0-9-]+)*$/.exec(op.preset):null
 const capturedGeometry=!!token&&[190,191,192,193,194,260].includes(Number(token[1]))
 const stationary195=!!token&&Number(token[1])===195
 const capturedSizePair=!!token&&[258,277].includes(Number(token[1]))
 const generatorValid=(v:unknown):boolean=>{if(!v||typeof v!=='object')return false;const n=(v as Record<string,unknown>).generatorDiameter;return typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100000}
 const markerValid=(v:unknown):boolean=>{if(!v||typeof v!=='object')return false;const d=v as Record<string,unknown>;return isDabSourceSize(d.markerSourceSize)&&isDabSourceScale(d.markerSourceScale)}
 const required=!!token&&(Number(token[1])===188||Number(token[1])===216||Number(token[1])===217||Number(token[1])===273||stationary195||capturedGeometry)
 let decoded:Dab[]|undefined
 const both=(v:unknown):boolean=>{if(!v||typeof v!=='object')return false;const d=v as Record<string,unknown>;return isSourceTwist(d.sourceTwist)&&isSourceTangentialPressure(d.sourceTangentialPressure)&&Math.fround(d.sourceTwist)===d.sourceTwist&&Math.fround(d.sourceTangentialPressure)===d.sourceTangentialPressure}
 const canonical=(v:unknown):boolean=>{if(!both(v)||stationary195&&!isDabSourceTime((v as Record<string,unknown>).sourceTime))return false;if(!capturedGeometry)return true;const d=v as Record<string,unknown>;return isDabSourceSize(d.sourceSize)&&isDabSourceScale(d.sourceScale)&&isDabSourceAngle(d.sourceAngle)&&Math.fround(d.sourceSize)===d.sourceSize&&Math.fround(d.sourceScale)===d.sourceScale}
 try{
  if(typeof op.dabsPacked==='string'&&[6,7,8,9,10,11,12].includes(Number(op.dabsPacked.slice(0,op.dabsPacked.indexOf(':'))))){if(op.dabs!==undefined)return false;decoded=unpackDabs(op.dabsPacked)}
  if(Array.isArray(op.dabs))for(const v of op.dabs){if(!v||typeof v!=='object')continue;const d=v as Record<string,unknown>;if(d.spacingRandomDraws!==undefined&&!isDabSpacingRandomDraws(d.spacingRandomDraws)||d.normalMirror!==undefined&&!isDabNormalMirror(d.normalMirror)||d.normalRotation!==undefined&&!isDabNormalRotation(d.normalRotation)||d.generatorSourceScale!==undefined&&!isDabSourceScale(d.generatorSourceScale)||d.generatorDiameter!==undefined&&!generatorValid(d)||d.sourceTwist!==undefined&&!isSourceTwist(d.sourceTwist)||d.sourceTangentialPressure!==undefined&&!isSourceTangentialPressure(d.sourceTangentialPressure))return false}
  if(capturedSizePair){
   if(op.dabs!==undefined&&op.dabsPacked!==undefined||op.strokeEndSample!==undefined&&op.strokeEndSamplePacked!==undefined)return false
   const dabs=op.dabsPacked!==undefined?(typeof op.dabsPacked==='string'?(decoded??unpackDabs(op.dabsPacked)):null):op.dabs??[]
   if(!Array.isArray(dabs)||!dabs.every(markerValid))return false
   if(op.strokeEndSample!==undefined&&!markerValid(op.strokeEndSample))return false
   if(op.strokeEndSamplePacked!==undefined){if(typeof op.strokeEndSamplePacked!=='string')return false;const parts=op.strokeEndSamplePacked.split('|');if(parts.length!==3||parts[0]!=='1')return false;const end=unpackDabs(parts[1]);if(end.length!==1||!markerValid(end[0]))return false}
  }
  if(required){
   if(op.dabs!==undefined&&op.dabsPacked!==undefined||op.strokeEndSample!==undefined&&op.strokeEndSamplePacked!==undefined)return false
   const dabs=op.dabsPacked!==undefined?(typeof op.dabsPacked==='string'?(decoded??unpackDabs(op.dabsPacked)):null):op.dabs??[]
   if(!Array.isArray(dabs)||!dabs.every(canonical))return false
   if(op.strokeEndSample!==undefined&&!canonical(op.strokeEndSample))return false
   if(op.strokeEndSamplePacked!==undefined){if(typeof op.strokeEndSamplePacked!=='string')return false;const parts=op.strokeEndSamplePacked.split('|');if(parts.length!==3||parts[0]!=='1')return false;const end=unpackDabs(parts[1]);if(end.length!==1||!canonical(end[0]))return false}
  }
  return true
 }catch{return false}
}
