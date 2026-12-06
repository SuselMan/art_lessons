import type {WorldRect} from '../buffers/tileMath'
import type {PaintTarget} from '../buffers/ILayerBuffer'

const chunk = 64
function chunkRect(r: WorldRect): WorldRect {
  return {minX: Math.floor(r.minX/chunk)*chunk, minY: Math.floor(r.minY/chunk)*chunk,
    maxX: Math.ceil(r.maxX/chunk)*chunk, maxY: Math.ceil(r.maxY/chunk)*chunk}
}
function union(a: WorldRect | undefined, b: WorldRect) {
  return a ? {minX:Math.min(a.minX,b.minX), minY:Math.min(a.minY,b.minY), maxX:Math.max(a.maxX,b.maxX), maxY:Math.max(a.maxY,b.maxY)} : b
}
function intersect(a: WorldRect, b: WorldRect) {
  const r={minX:Math.max(a.minX,b.minX), minY:Math.max(a.minY,b.minY), maxX:Math.min(a.maxX,b.maxX), maxY:Math.min(a.maxY,b.maxY)}
  return r.minX<r.maxX && r.minY<r.maxY ? r : undefined
}
export function smallTilesRepeatRect(bounds: WorldRect, n: number) {
  return {minX:0,minY:0,maxX:n*Math.floor((bounds.maxX-bounds.minX)/n),maxY:n*Math.floor((bounds.maxY-bounds.minY)/n)}
}

/** Allocation, including transparent partial chunks, controls KisPaintDevice::extent(). */
export class SmallTilesChunks {
  private readonly cells=new Map<string,WorldRect>()
  clone() {
    const next=new SmallTilesChunks()
    for(const [key,r] of this.cells) next.cells.set(key,r)
    return next
  }
  private edit(rect: WorldRect | undefined, keep: (r: WorldRect, whole: boolean)=>boolean) {
    if (!rect) return
    const cover=chunkRect(rect)
    for(let y=cover.minY;y<cover.maxY;y+=chunk) for(let x=cover.minX;x<cover.maxX;x+=chunk) {
      const r={minX:x,minY:y,maxX:x+chunk,maxY:y+chunk}, key=x+','+y
      if(keep(r,x>=rect.minX && y>=rect.minY && r.maxX<=rect.maxX && r.maxY<=rect.maxY)) this.cells.set(key,r)
      else this.cells.delete(key)
    }
  }
  private extent() {
    let result: WorldRect | undefined
    for(const r of this.cells.values()) result=union(result,r)
    return result
  }
  afterUpdate(bounds: WorldRect, source: readonly PaintTarget[], over: boolean) {
    const rects=source.flatMap(t=>t.contentRect?[chunkRect(t.contentRect)]:[])
    if(over) {
      const extent=rects.reduce<WorldRect|undefined>(union,undefined)
      this.edit(extent && intersect(bounds,extent),()=>true)
    } else {
      this.edit(bounds,(r,whole)=>!whole || rects.some(src=>intersect(r,src)))
    }
    return this.extent()
  }
  afterFilter(bounds: WorldRect, repeats: WorldRect, n: number) {
    const before=this.extent()
    this.edit(before && intersect(bounds,before),(_r,whole)=>!whole)
    const w=repeats.maxX/n,h=repeats.maxY/n
    if(!w || !h) return
    // At zero offset KisPainter may fast-clone whole tiles from an empty thumbnail.
    for(let y=0;y<n;y++) for(let x=0;x<n;x++){
      this.edit({minX:x*w,minY:y*h,maxX:(x+1)*w,maxY:(y+1)*h},(_r,whole)=>!!before || !!x || !!y || !whole)
    }
  }
}

/** Read the nearest thumbnail samples from resident T, overlaying the updated dab.
 * Reads one bounded source row per intersecting thumbnail row and physical tile. */
export function smallTilesPixels(bounds: WorldRect, side: number, n: number, extent: WorldRect|undefined,
  temporary: readonly PaintTarget[], updated: Uint8Array) {
  const repeats=smallTilesRepeatRect(bounds,n), w=repeats.maxX/n,h=repeats.maxY/n
  const thumb=new Uint8Array(w*h*4)
  if(extent && w && h) {
    const width=extent.maxX-extent.minX,height=extent.maxY-extent.minY
    // Qt caps the requested thumbnail with KeepAspectRatio and fixes zero axes.
    let tw=w,th=h
    if(w>width || h>height) {
      if(width*h<=height*w){tw=width;th=Math.max(1,Math.floor(width*h/w))}
      else {th=height;tw=Math.max(1,Math.floor(height*w/h))}
    }
    const sx=(x:number)=>extent.minX+Math.floor(x*width/tw)
    const sy=(y:number)=>extent.minY+Math.floor(y*height/th)
    for(const t of temporary) {
      const left=Math.max(0,Math.ceil((t.originX-extent.minX)*tw/width))
      const right=Math.min(w,Math.ceil((t.originX+t.buffer.width-extent.minX)*tw/width))
      if(left>=right) continue
      const first=sx(left),last=sx(right-1)
      for(let y=Math.max(0,Math.ceil((t.originY-extent.minY)*th/height));y<h;y++) {
        const wy=sy(y)
        if(wy>=t.originY+t.buffer.height) break
        const row=t.buffer.readPixelsRegion(first-t.originX,t.buffer.height-1-(wy-t.originY),last-first+1,1)
        for(let x=left;x<right;x++) {
          const i=4*(sx(x)-first)
          thumb.set(row.subarray(i,i+4),4*(y*w+x))
        }
      }
    }
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const wx=sx(x),wy=sy(y)
      if(wx<bounds.minX || wx>=bounds.maxX || wy<bounds.minY || wy>=bounds.maxY) continue
      const i=4*((side-1-wy+bounds.minY)*side+wx-bounds.minX)
      thumb.set(updated.subarray(i,i+4),4*(y*w+x))
    }
  }
  // Reuse the readback for the cleared dab. The separate repeat patch is bottom-up.
  updated.fill(0)
  const repeated=new Uint8Array(repeats.maxX*repeats.maxY*4)
  for(let y=0;y<repeats.maxY;y++) for(let x=0;x<repeats.maxX;x++) {
    const i=4*((y%h)*w+x%w), pixel=thumb.subarray(i,i+4)
    repeated.set(pixel,4*((repeats.maxY-1-y)*repeats.maxX+x))
    if(x>=bounds.minX && x<bounds.maxX && y>=bounds.minY && y<bounds.maxY)
      updated.set(pixel,4*((side-1-y+bounds.minY)*side+x-bounds.minX))
  }
  return {repeats,repeated,dab:updated}
}
