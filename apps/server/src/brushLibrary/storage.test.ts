import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BrushStorage, empty, merge } from './storage.js'
const dirs:string[]=[]
function fixture() { const dir=mkdtempSync(join(tmpdir(),'brush-storage-')); dirs.push(dir); return {dir,storage:new BrushStorage(dir)} }
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllEnvs();for(const dir of dirs.splice(0)) rmSync(dir,{recursive:true,force:true})})
describe('persistent private brush resources',()=> {
  it('persists bytes and owner manifests across restart without exposing other owners',()=> {
    const {dir,storage}=fixture(), bytes=Buffer.from([1,2,3,4]), hash=createHash('sha256').update(bytes).digest('hex')
    const library=empty(); library.assets.push({id:`asset:${hash}`,size:2,file:hash+'.bin'})
    storage.install('alice',library,new Map([[hash,bytes]]))
    const restarted=new BrushStorage(dir)
    expect(restarted.library('owners','alice')).toEqual(library)
    expect(restarted.library('owners','bob')).toEqual(empty())
    expect(restarted.asset(hash,2)).toEqual(bytes)
  })
  it('rejects mutated bytes and symlink assets',()=> {
    const {dir,storage}=fixture(), hash='a'.repeat(64)
    writeFileSync(join(dir,'private'),'secrets')
    symlinkSync(join(dir,'private'),join(dir,'assets',hash+'.bin'))
    expect(()=>storage.asset(hash,2)).toThrow()
    expect(()=>storage.asset('../private',2)).toThrow()
  })
  it('pins versioned resources durably and preserves them in a fork',()=> {
    const {dir,storage}=fixture(),bytes=Buffer.from([1,2,3,4]),hash=createHash('sha256').update(bytes).digest('hex')
    const secondFrame=Buffer.from([4,3,2,1]),secondHash=createHash('sha256').update(secondFrame).digest('hex')
    const library=empty()
    library.assets.push({id:`asset:${hash}`,size:2,file:hash+'.bin'})
    library.assets.push({id:`asset:${secondHash}`,size:2,file:secondHash+'.bin'})
    library.brushes.push({name:'test',source:'test.abr',warnings:[],descriptor:{
      id:'imported-'+'a'.repeat(16),version:1,model:'stamp',category:'paint',
      tip:{kind:'bitmap',mask:`asset:${hash}`,animation:{mode:'incremental',frames:[`asset:${hash}`,`asset:${secondHash}`]},hardness:1,aspect:1,rotation:'fixed',angle:0},
      paperInteraction:0,spacing:0.1,flow:1,flowPer:'pass',opacity:1,pressureSmoothingPx:0,
      sizeByPressure:[[0,0],[1,1]],flowByPressure:[[0,0],[1,1]],opacityByPressure:[[0,0],[1,1]],
    }})
    storage.install('alice',library,new Map([[hash,bytes],[secondHash,secondFrame]]))
    const token='brush:'+library.brushes[0].descriptor.id+'@1'
    storage.pin('room','alice',[token]);storage.pin('room','bob',[token])
    storage.copy('room','fork')
    const restarted=new BrushStorage(dir)
    expect(restarted.library('rooms','fork')).toEqual(library)
    expect(restarted.asset(secondHash,2)).toEqual(secondFrame)
    expect(()=>restarted.pin('other-room','bob',[token])).toThrow('unavailable')
  })
  it('does not record an unavailable brush and copies exact room references',()=> {
    const {storage}=fixture()
    expect(()=>storage.pin('room','alice',['brush:imported-aaaa@1'])).toThrow('Brush unavailable')
    expect(storage.library('rooms','room')).toEqual(empty())
    storage.copy('room','fork'); expect(storage.library('rooms','fork')).toEqual(empty())
  })
  it('recovers only a proven dead writer lock and applies the global disk quota',()=> {
    const {dir,storage}=fixture()
    mkdirSync(join(dir,'.write-lock'));writeFileSync(join(dir,'.write-lock','pid'),'2147483647')
    expect(storage.mutate(()=>42)).toBe(42)
    expect(()=>storage.ensureCapacity(5*1024*1024*1024)).toThrow('quota')
  })
  it('serializes writes and keeps path identities opaque',()=> {
    const {storage}=fixture()
    expect(()=>storage.mutate(()=>storage.mutate(()=>undefined))).toThrow()
    expect(storage.path('owners','../../private')).toMatch(/owners\/[a-f0-9]{64}\.json$/)
    expect(merge(empty(),empty())).toEqual(empty())
  })
})


function resource(seed: number, letter: string) {
  const bytes = Buffer.from([seed, seed + 1, seed + 2, seed + 3])
  const hash = createHash('sha256').update(bytes).digest('hex')
  const library = empty()
  library.assets.push({ id: `asset:${hash}`, size: 2, file: hash + '.bin' })
  library.brushes.push({ name: 'Authored CAS', source: 'qa', warnings: [], descriptor: {
    id: 'imported-' + letter.repeat(16), version: 1, model: 'stamp', category: 'paint',
    tip: { kind: 'bitmap', mask: `asset:${hash}`, hardness: 1, aspect: 1, rotation: 'fixed', angle: 0 },
    paperInteraction: 0, spacing: .1, flow: 1, flowPer: 'pass', opacity: 1, pressureSmoothingPx: 0,
    sizeByPressure: [[0, 1], [1, 1]], flowByPressure: [[0, 1], [1, 1]], opacityByPressure: [[0, 1], [1, 1]],
  } })
  return { bytes, hash, library, assets: new Map([[hash, bytes]]), token: `brush:imported-${letter.repeat(16)}@1` }
}

describe('CAS-only operator provisioning', () => {
  it('preserves archive and old room pins byte-for-byte while making new operator resources pinnable', () => {
    const { storage } = fixture(), old = resource(1, 'a'), next = resource(5, 'b')
    storage.install('__operator__', old.library, old.assets)
    storage.pin('old-room', '__operator__', [old.token])
    const archive = readFileSync(storage.path('owners', '__operator__'))
    const room = readFileSync(storage.path('rooms', 'old-room'))
    storage.provision(next.assets)
    expect(readFileSync(storage.path('owners', '__operator__'))).toEqual(archive)
    expect(readFileSync(storage.path('rooms', 'old-room'))).toEqual(room)
    storage.pin('new-room', 'alice', [next.token], next.library)
    expect(storage.library('rooms', 'new-room')).toEqual(next.library)
    expect(storage.asset(next.hash, 2)).toEqual(next.bytes)
    expect(storage.asset(old.hash, 2)).toEqual(old.bytes)
  })

  it('charges zero additional bytes for verified existing CAS and only new bytes for a mixed batch', () => {
    const { storage } = fixture(), old = resource(1, 'a'), next = resource(5, 'b')
    storage.provision(old.assets)
    const quota = vi.spyOn(storage, 'ensureCapacity')
    storage.provision(old.assets)
    expect(quota).toHaveBeenLastCalledWith(0)
    storage.provision(new Map([...old.assets, ...next.assets]))
    expect(quota).toHaveBeenLastCalledWith(next.bytes.length)
    expect(existsSync(storage.path('owners', '__operator__'))).toBe(false)
  })

  it('preflights corrupt batches and rejects quota without writing new CAS or changing the archive', () => {
    const { storage, dir } = fixture(), old = resource(1, 'a'), next = resource(5, 'b')
    storage.install('__operator__', old.library, old.assets)
    const archive = readFileSync(storage.path('owners', '__operator__'))
    expect(() => storage.provision(new Map([...next.assets, ['a'.repeat(64), Buffer.from([0, 0, 0, 0])]]))).toThrow('Corrupt')
    expect(existsSync(join(dir, 'assets', next.hash + '.bin'))).toBe(false)
    vi.stubEnv('GRAFETTO_BRUSH_STORAGE_QUOTA_BYTES', '1')
    expect(() => storage.provision(next.assets)).toThrow('quota')
    expect(readFileSync(storage.path('owners', '__operator__'))).toEqual(archive)
    expect(readdirSync(join(dir, 'assets'))).toEqual([old.hash + '.bin'])
  })

  it('refuses corrupt or symlinked existing CAS instead of replacing immutable files', () => {
    const { storage, dir } = fixture(), next = resource(5, 'b')
    const path = join(dir, 'assets', next.hash + '.bin')
    writeFileSync(path, Buffer.from([0, 0, 0, 0]))
    expect(() => storage.provision(next.assets)).toThrow('Immutable asset conflict')
    expect(readFileSync(path)).toEqual(Buffer.from([0, 0, 0, 0]))
    rmSync(path); writeFileSync(join(dir, 'private'), next.bytes); symlinkSync(join(dir, 'private'), path)
    expect(() => storage.provision(next.assets)).toThrow()
    expect(readFileSync(join(dir, 'private'))).toEqual(next.bytes)
  })
})


describe('rendering identity versus import metadata', () => {
  it('merges revised diagnostics with first-source metadata without changing inputs', () => {
    const old = resource(1, 'a').library, current = structuredClone(old)
    current.brushes[0].name = 'Updated label'
    current.brushes[0].source = 'updated.abr'
    current.brushes[0].warnings = ['Revised conversion diagnostics']
    const before = JSON.stringify(old)
    expect(merge(current, old).brushes[0]).toEqual(current.brushes[0])
    expect(JSON.stringify(old)).toBe(before)
    const reordered = structuredClone(current)
    reordered.brushes[0].descriptor = Object.fromEntries(Object.entries(reordered.brushes[0].descriptor).reverse()) as typeof reordered.brushes[0]['descriptor']
    expect(merge(current, reordered).brushes).toHaveLength(1)
  })

  it('updates owner metadata while preserving pinned rooms byte-for-byte across restart', () => {
    const { dir, storage } = fixture(), original = resource(1, 'a'), additional = resource(5, 'b')
    storage.install('alice', original.library, original.assets)
    storage.pin('room', 'alice', [original.token])
    const pin = readFileSync(storage.path('rooms', 'room'))
    const revised = structuredClone(original.library)
    revised.brushes[0].warnings = ['New metadata only']
    storage.install('alice', revised, original.assets)
    expect(storage.library('owners', 'alice')).toEqual(revised)
    expect(readFileSync(storage.path('rooms', 'room'))).toEqual(pin)
    storage.provision(additional.assets)
    storage.pin('room', 'alice', [original.token, additional.token], merge(revised, additional.library))
    const restarted = new BrushStorage(dir)
    expect(restarted.library('rooms', 'room').brushes[0]).toEqual(original.library.brushes[0])
    expect(restarted.library('rooms', 'room').brushes).toHaveLength(2)
  })

  it('rejects changed historical descriptors during merge, install and room pin without writes', () => {
    const { storage } = fixture(), original = resource(1, 'a'), additional = resource(5, 'b')
    storage.install('alice', original.library, original.assets)
    storage.pin('room', 'alice', [original.token])
    const changed = structuredClone(original.library)
    changed.brushes[0].descriptor.flow = .5
    expect(() => merge(changed, original.library)).toThrow('Immutable brush conflict')
    const ownerBefore = readFileSync(storage.path('owners', 'alice'))
    const pinBefore = readFileSync(storage.path('rooms', 'room'))
    expect(() => storage.install('alice', changed, original.assets)).toThrow('Immutable brush conflict')
    expect(() => storage.pin('room', 'alice', [additional.token], merge(changed, additional.library))).toThrow('Immutable brush conflict')
    expect(readFileSync(storage.path('owners', 'alice'))).toEqual(ownerBefore)
    expect(readFileSync(storage.path('rooms', 'room'))).toEqual(pinBefore)
  })
})


it('compares JSON rendering semantics across signed-zero serialization and nested settings', () => {
  const authored = resource(1, 'a').library
  authored.brushes[0].descriptor.tip.angle = -0
  authored.brushes[0].descriptor.scatter = { count: 1, radius: -0, scale: 1, sizeJitter: 0, angleJitter: -0, flowJitter: 0 }
  const pinned = JSON.parse(JSON.stringify(authored)) as typeof authored
  expect(Object.is(authored.brushes[0].descriptor.tip.angle, -0)).toBe(true)
  expect(Object.is(pinned.brushes[0].descriptor.tip.angle, -0)).toBe(false)
  pinned.brushes[0].descriptor = Object.fromEntries(Object.entries(pinned.brushes[0].descriptor).reverse()) as typeof pinned.brushes[0]['descriptor']
  expect(merge(authored, pinned).brushes).toHaveLength(1)
  const changed = structuredClone(pinned)
  changed.brushes[0].descriptor.scatter!.angleJitter = .01
  expect(() => merge(authored, changed)).toThrow('Immutable brush conflict')
})

function radialResources() {
  const original = resource(1, 'a')
  const primary = Buffer.alloc(64), secondary = Buffer.alloc(64)
  primary.writeUInt32BE(0xffffffff, 4); secondary.writeUInt32BE(0x7fffffff, 4)
  const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')
  const first = hash(primary), second = hash(secondary)
  const library = structuredClone(original.library)
  const descriptor = library.brushes[0].descriptor
  const tip = (lookup: `asset:${string}`): typeof descriptor.tip => ({ kind: 'procedural', hardness: 1, aspect: 1, rotation: 'fixed', angle: 0,
    profile: { kind: 'radialCurve', lookup, resolution: 8, encoding: 'unorm32be', antialias: false } })
  descriptor.tip = tip(`asset:${first}`)
  const child = structuredClone(descriptor)
  child.id = 'imported-' + 'b'.repeat(16)
  child.tip = tip(`asset:${second}`)
  child.behavior = { version: 2 }
  descriptor.behavior = { version: 2, dual: { brush: child, blendMode: 'multiply' } }
  library.assets.push(...[first, second].map(h => ({ id: `asset:${h}` as const, size: 8, file: h + '.bin' })))
  // This declared image appears only in human diagnostics, never in rendering.
  library.brushes[0].warnings = ['Unrelated source preview: ' + original.library.assets[0].id]
  return { library, first, second, primary, secondary, token: original.token,
    assets: new Map([...original.assets, [first, primary] as [string, Buffer], [second, secondary] as [string, Buffer]]) }
}

describe('radial curve room resource lifetime', () => {
  it('pins primary and child lookup CAS across fork/restart without retaining warning references', () => {
    const { dir, storage } = fixture(), radial = radialResources()
    storage.install('alice', radial.library, radial.assets)
    storage.pin('room', 'alice', [radial.token])
    storage.copy('room', 'fork')
    const restarted = new BrushStorage(dir)
    expect(restarted.library('rooms', 'fork').assets.map(a => a.id).sort()).toEqual([`asset:${radial.first}`, `asset:${radial.second}`].sort())
    expect(restarted.asset(radial.first, 8)).toEqual(radial.primary)
    expect(restarted.asset(radial.second, 8)).toEqual(radial.secondary)
  })

  it('retains bitmap, image-pipe, material and grain roles together with a child lookup', () => {
    const { storage } = fixture(), radial = radialResources()
    const images = [resource(11, 'c'), resource(21, 'd'), resource(31, 'e'), resource(41, 'f'), resource(51, '9')]
    const descriptor = radial.library.brushes[0].descriptor
    const ids = images.map(image => image.library.assets[0].id)
    descriptor.tip = { ...images[0].library.brushes[0].descriptor.tip,
      animation: { mode: 'incremental', frames: [ids[0], ids[1]] },
      material: { kind: 'lightness', gray: ids[2], grayFrames: [ids[2], ids[3]], strength: .5 } }
    descriptor.texture = { id: ids[4], periodPx: 100, strength: .5 }
    for (const image of images) {
      radial.library.assets.push(...image.library.assets)
      for (const [hash, bytes] of image.assets) radial.assets.set(hash, bytes)
    }
    storage.install('alice', radial.library, radial.assets)
    storage.pin('room', 'alice', [radial.token])
    expect(storage.library('rooms', 'room').assets.map(asset => asset.id).sort()).toEqual([...ids, `asset:${radial.second}`].sort())
  })

  it('provisions operator lookup bytes without rewriting protected historical archives or rooms', () => {
    const { storage } = fixture(), old = resource(1, 'd'), radial = radialResources()
    storage.install('__operator__', old.library, old.assets)
    storage.pin('historical', '__operator__', [old.token])
    const archive = readFileSync(storage.path('owners', '__operator__')), room = readFileSync(storage.path('rooms', 'historical'))
    storage.provision(radial.assets)
    storage.pin('new-room', 'alice', [radial.token], radial.library)
    expect(storage.library('rooms', 'new-room').assets).toHaveLength(2)
    expect(readFileSync(storage.path('owners', '__operator__'))).toEqual(archive)
    expect(readFileSync(storage.path('rooms', 'historical'))).toEqual(room)
  })

  it('rejects missing lookup bytes and malformed manifests before publishing owner or room state', () => {
    const { storage, dir } = fixture(), old = resource(1, 'd'), radial = radialResources()
    storage.install('alice', old.library, old.assets)
    storage.pin('room', 'alice', [old.token])
    const owner = readFileSync(storage.path('owners', 'alice')), room = readFileSync(storage.path('rooms', 'room'))
    const missing = new Map(radial.assets)
    missing.delete(radial.second)
    expect(() => storage.install('alice', radial.library, missing)).toThrow()
    expect(existsSync(join(dir, 'assets', radial.first + '.bin'))).toBe(false)
    expect(() => storage.pin('room', 'alice', [radial.token], radial.library)).toThrow()
    const malformed = structuredClone(radial.library)
    malformed.assets = malformed.assets.filter(a => a.id !== `asset:${radial.second}`)
    expect(() => storage.install('alice', malformed, radial.assets)).toThrow()
    expect(readFileSync(storage.path('owners', 'alice'))).toEqual(owner)
    expect(readFileSync(storage.path('rooms', 'room'))).toEqual(room)
  })
})

it('requires the recorded canvas palette for a gradient foreground',async()=>{
 const {createBrushRandomStrokeId,createBrushSourceNonce,makeBrushGradient}=await import('@grafetto/shared')
 const {storage}=fixture(),library=empty()
 library.brushes.push({name:'gradient',source:'authored.kpp',warnings:[],descriptor:{
  id:'imported-0123456789abcdef01234567',version:39,model:'mixer',category:'paint',tip:{kind:'round',hardness:1,aspect:1,rotation:'fixed',angle:0},
  paperInteraction:0,spacing:.1,flow:1,flowPer:'pass',opacity:1,pressureSmoothingPx:0,sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],
  mixer:{source:'previousCanvas',load:0,initialLoad:0,pickup:1,strength:1,foreground:{gradient:{rate:1,value:1}}},
 }})
 storage.install('author',library,new Map())
 const op:import('@grafetto/shared').StrokeOperation={id:'gradient-op',type:'stroke',userId:'author',timestamp:0,layerId:'ink',tool:'digitalBrush',preset:'brush:imported-0123456789abcdef01234567@39',color:[0,0,0],dabs:[],strokeId:'legacy-stroke'}
 expect(storage.acceptsExecutionInputs('room','author',op)).toBe(false)
 const source={version:1 as const,gradient:makeBrushGradient([0,0,0,1],[1,1,1,1])},seeds={version:1 as const,sequentialSeed:1,strokeSeed:2}
 op.brushSource=source;op.brushRandom=seeds;op.strokeId=createBrushRandomStrokeId(createBrushSourceNonce('gradient_nonce',source),seeds)
 expect(storage.acceptsExecutionInputs('room','author',op)).toBe(true)
})

it('requires captured velocity for primary and independent child packets and endpoints',async()=>{
 const {packDabs}=await import('@grafetto/shared')
 for(const childOnly of [false,true]){
  const {storage}=fixture(),library=empty(),bytes=Buffer.from([1,2,3,4]),hash=createHash('sha256').update(bytes).digest('hex'),asset=`asset:${hash}` as const
  const descriptor:import('@grafetto/shared').BrushDescriptor={id:'imported-0123456789abcdef01234567',version:92,model:'stamp',category:'paint',tip:{kind:'bitmap',mask:asset,hardness:1,aspect:1,rotation:'fixed',angle:0,animation:{mode:'velocity',rank:5,frames:[asset,asset]}},paperInteraction:0,spacing:.1,flow:1,flowPer:'pass',opacity:1,pressureSmoothingPx:0,sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],behavior:{version:2,speedInput:{version:1,space:'view',maximum:30,estimator:'grafettoEMA30ms'}}}
  if(childOnly){const child=structuredClone(descriptor);descriptor.tip.animation=undefined;descriptor.behavior!.dual={brush:child,blendMode:'multiply',sampling:'independent'}}
  library.assets.push({id:asset,size:2,file:hash+'.bin'});library.brushes.push({name:'velocity',source:'authored.kpp',warnings:[],descriptor})
  storage.install('author',library,new Map([[hash,bytes]]))
  storage.pin('room','author',['brush:'+descriptor.id+'@92'])
  const dab:import('@grafetto/shared').Dab={x:1,y:2,size:10,pressure:.5,tiltX:0,tiltY:0,angle:0,aspectRatio:1,opacity:1,t:0}
  const op:import('@grafetto/shared').StrokeOperation={id:'velocity-op',type:'stroke',userId:'author',timestamp:0,layerId:'ink',tool:'digitalBrush',preset:'brush:'+descriptor.id+'@92',color:[0,0,0],strokeId:'legacy-stroke',dabs:[dab]}
  expect(storage.acceptsExecutionInputs('room','author',op)).toBe(false)
  op.dabs=[{...dab,normalizedSpeed:.5}]
  expect(storage.acceptsExecutionInputs('room','author',op)).toBe(true)
  op.dabsPacked=packDabs([dab]);delete op.dabs
  expect(storage.acceptsExecutionInputs('room','author',op)).toBe(false)
  op.dabsPacked=packDabs([{...dab,normalizedSpeed:.5}])
  expect(storage.acceptsExecutionInputs('room','author',op)).toBe(true)
  op.strokeEndSample={...dab,baseSize:10}
  expect(storage.acceptsExecutionInputs('room','author',op)).toBe(false)
  op.strokeEndSample.normalizedSpeed=.5
  expect(storage.acceptsExecutionInputs('room','author',op)).toBe(true)
 }
})


it('requires a captured palette for genuine Pixel Gradient97 raw packed empty and endpoint packets',async()=>{
 const {isBrushLibrary,makeBrushGradient,packDabs,createBrushSourceNonce,createBrushRandomStrokeId}=await import('@grafetto/shared')
 const {storage}=fixture(),library=empty(),alpha=Buffer.from([255,128,64,0,32,192,255,16,64,255,128,0,255,32,192,64]),gray=Buffer.from([0,17,34,51,68,85,102,119,136,153,170,187,204,221,238,255])
 const ah=createHash('sha256').update(alpha).digest('hex'),gh=createHash('sha256').update(gray).digest('hex')
 const descriptor:import('@grafetto/shared').BrushDescriptor={id:'imported-979797979797979797979797',version:97,model:'stamp',category:'paint',tip:{kind:'bitmap',mask:`asset:${ah}`,color:{gradient:{gray:`asset:${gh}`}},hardness:1,aspect:1,rotation:'fixed',angle:0},paperInteraction:0,spacing:.1,flow:1,flowPer:'pass',opacity:1,pressureSmoothingPx:0,sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],behavior:{version:2,rendering:{accumulation:'directOver',mode:'buildUp',blendMode:'normal',wetEdges:0,burntEdges:0,burntEdgesMode:'normal'}}}
 library.assets.push({id:`asset:${ah}`,size:4,file:ah+'.bin'},{id:`asset:${gh}`,size:4,file:gh+'.bin'});library.brushes.push({name:'Authored Pixel Gradient97',source:'authored97.kpp',warnings:[],descriptor})
 expect(isBrushLibrary(library)).toBe(true)
 storage.install('author97',library,new Map([[ah,alpha],[gh,gray]]));const preset='brush:'+descriptor.id+'@97';storage.pin('room97','author97',[preset])
 expect(storage.asset(ah,4)).toEqual(alpha);expect(storage.asset(gh,4)).toEqual(gray)
 const dab:import('@grafetto/shared').Dab={x:1,y:2,size:10,pressure:.5,tiltX:0,tiltY:0,angle:0,aspectRatio:1,opacity:1,t:0}
 const source={version:1 as const,gradient:makeBrushGradient([1,0,0,.25],[0,1,1,1])},seeds={version:1 as const,sequentialSeed:1,strokeSeed:2}
 const base:import('@grafetto/shared').StrokeOperation={id:'pixel-gradient97-op',type:'stroke',userId:'author97',timestamp:0,layerId:'ink',tool:'digitalBrush',preset,color:[0,0,0],strokeId:'legacy-stroke'}
 for(const shape of [{dabs:[dab]},{dabsPacked:packDabs([dab])},{dabs:[]},{dabs:[],strokeEndSample:{...dab,baseSize:10}}]){
  const missing={...base,...shape};expect(storage.acceptsExecutionInputs('room97','author97',missing)).toBe(false)
  const captured={...missing,brushSource:source,brushRandom:seeds,strokeId:createBrushRandomStrokeId(createBrushSourceNonce('pixel97_nonce',source),seeds)}
  expect(storage.acceptsExecutionInputs('room97','author97',captured)).toBe(true)
 }
})


it('requires a captured palette for genuine Pixel texture Gradient111 raw packed empty and endpoint packets',async()=>{
 const {isBrushLibrary,makeBrushGradient,packDabs,createBrushSourceNonce,createBrushRandomStrokeId}=await import('@grafetto/shared')
 const {storage}=fixture(),library=empty(),alpha=Buffer.from([255,128,64,0,32,192,255,16,64,255,128,0,255,32,192,64]),gray=Buffer.from([0,17,34,51,68,85,102,119,136,153,170,187,204,221,238,255])
 const ah=createHash('sha256').update(alpha).digest('hex'),gh=createHash('sha256').update(gray).digest('hex')
 const descriptor:import('@grafetto/shared').BrushDescriptor={id:'imported-111111111111111111111111',version:111,model:'stamp',category:'paint',tip:{kind:'bitmap',mask:`asset:${ah}`,hardness:1,aspect:1,rotation:'fixed',angle:0},texture:{id:`asset:${gh}`,material:{kind:'gradient',alpha:`asset:${ah}`},patternSize:{width:4,height:4},periodPx:4,strength:.5},paperInteraction:0,spacing:.1,flow:1,flowPer:'pass',opacity:1,pressureSmoothingPx:0,sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],behavior:{version:2,rendering:{accumulation:'directOver',mode:'buildUp',blendMode:'normal',wetEdges:0,burntEdges:0,burntEdgesMode:'normal'}}}
 library.assets.push({id:`asset:${ah}`,size:4,file:ah+'.bin'},{id:`asset:${gh}`,size:4,file:gh+'.bin'});library.brushes.push({name:'Authored Pixel texture Gradient111',source:'authored111.kpp',warnings:[],descriptor})
 expect(isBrushLibrary(library)).toBe(true)
 storage.install('author111',library,new Map([[ah,alpha],[gh,gray]]));const preset='brush:'+descriptor.id+'@111';storage.pin('room111','author111',[preset])
 expect(storage.asset(ah,4)).toEqual(alpha);expect(storage.asset(gh,4)).toEqual(gray)
 const dab:import('@grafetto/shared').Dab={x:1,y:2,size:10,pressure:.5,tiltX:0,tiltY:0,angle:0,aspectRatio:1,opacity:1,t:0}
 const source={version:1 as const,gradient:makeBrushGradient([1,0,0,.25],[0,1,1,1])},seeds={version:1 as const,sequentialSeed:1,strokeSeed:2}
 const base:import('@grafetto/shared').StrokeOperation={id:'pixel-gradient111-op',type:'stroke',userId:'author111',timestamp:0,layerId:'ink',tool:'digitalBrush',preset,color:[0,0,0],strokeId:'legacy-stroke'}
 for(const shape of [{dabs:[dab]},{dabsPacked:packDabs([dab])},{dabs:[]},{dabs:[],strokeEndSample:{...dab,baseSize:10}}]){
  const missing={...base,...shape};expect(storage.acceptsExecutionInputs('room111','author111',missing)).toBe(false)
  const captured={...missing,brushSource:source,brushRandom:seeds,strokeId:createBrushRandomStrokeId(createBrushSourceNonce('pixel111_nonce',source),seeds)}
  expect(storage.acceptsExecutionInputs('room111','author111',captured)).toBe(true)
  const changed={...captured,brushSource:{version:1 as const,gradient:makeBrushGradient([0,1,0,0],[1,0,1,1])}};expect(storage.acceptsExecutionInputs('room111','author111',changed)).toBe(false)
 }
})

it('rejects generator diameter on a legacy brush in plain, packed and endpoint input',async()=>{
 const {packDabs,packStrokeEndSample}=await import('@grafetto/shared')
 const {storage}=fixture(),library=empty()
 library.brushes.push({name:'legacy',source:'test',warnings:[],descriptor:{id:'imported-aaaaaaaaaaaaaaaaaaaaaaaa',version:1,model:'stamp',category:'paint',tip:{kind:'round',hardness:1,aspect:1,rotation:'fixed',angle:0},paperInteraction:0,spacing:.1,flow:1,flowPer:'pass',opacity:1,pressureSmoothingPx:0,sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]]}})
 storage.install('author',library,new Map())
 const dab={x:1,y:2,size:1,pressure:1,tiltX:0,tiltY:0,angle:0,aspectRatio:1,opacity:1,t:0}, end={...dab,baseSize:0,generatorDiameter:0}
 const base:import('@grafetto/shared').StrokeOperation={id:'op',type:'stroke',userId:'author',timestamp:0,layerId:'ink',tool:'digitalBrush',preset:'brush:imported-aaaaaaaaaaaaaaaaaaaaaaaa@1',color:[0,0,0],strokeId:'stroke',strokeEnd:true}
 expect(storage.acceptsExecutionInputs('room','author',{...base,dabs:[dab]})).toBe(true)
 for(const packet of [{dabs:[{...dab,generatorDiameter:0}]},{dabsPacked:packDabs([{...dab,generatorDiameter:0}])},{dabs:[],strokeEndSample:end},{dabs:[],strokeEndSamplePacked:packStrokeEndSample(end)}])expect(storage.acceptsExecutionInputs('room','author',{...base,...packet})).toBe(false)
})
