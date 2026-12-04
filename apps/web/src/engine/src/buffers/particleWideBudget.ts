import type {AccumulationBuffer} from './AccumulationBuffer'

const fixedBytes=512*512*4+2048*6*10*4*4
export function particleWideRegionBytes(count:number,width:number,height:number,maxBytes:number):number {
 const bytes=count*width*height*4*12+fixedBytes
 if(![count,width,height,maxBytes,bytes].every(Number.isSafeInteger)||count<=0||width<=0||height<=0||bytes>maxBytes)throw RangeError('Wide Particle reservation exceeds budget')
 return bytes
}
/** Pessimistic reservation. Twelve RGBA planes per selected
 * tile match the existing Particle212 envelope; one 512² request plane and
 * CPU and GPU staging for two fixed 2048-quad batches are added. This is NOT yet a claim that
 * every wide-Particle allocation is accounted for. */
export function estimateParticleWideReservation(tiles:readonly {originX:number;originY:number;buffer:AccumulationBuffer}[],maxBytes:number):number {
 if(!Number.isSafeInteger(maxBytes)||maxBytes<0||tiles.length===0)throw RangeError('Invalid wide Particle budget')
 let bytes=fixedBytes
 const seen=new Set<AccumulationBuffer>(),origins=new Set<string>()
 for(const tile of tiles){
  const b=tile.buffer,key=`${tile.originX},${tile.originY}`
  if(!Number.isSafeInteger(tile.originX)||!Number.isSafeInteger(tile.originY)||seen.has(b)||origins.has(key)||!Number.isSafeInteger(b.width)||!Number.isSafeInteger(b.height)||b.width<=0||b.height<=0)throw RangeError('Invalid wide Particle tile inventory')
  seen.add(b);origins.add(key);const cost=b.width*b.height*4*12
  if(!Number.isSafeInteger(cost)||!Number.isSafeInteger(bytes+cost))throw RangeError('Wide Particle budget overflow')
  bytes+=cost
 }
 if(bytes>maxBytes)throw RangeError('Wide Particle reservation exceeds budget')
 return bytes
}
