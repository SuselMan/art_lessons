/** Isolated accounting prototype. Not connected to the engine or pool. Its
 * counters do not establish GPU allocation, cleanup or ownership by themselves. */
export class ParticleWideBudgetLedger {
 private readonly owners=new Map<object,number>()
 private readonly pooled=new Map<object,number>()
 private used=0
 private readonly limit:number
 constructor(limit:number){this.limit=limit;if(!Number.isSafeInteger(limit)||limit<0)throw RangeError('Invalid budget')}
 reserve(owner:object,bytes:number):void {
  if(this.owners.has(owner)||this.pooled.has(owner)||!Number.isSafeInteger(bytes)||bytes<=0||bytes>this.limit-this.used)throw Error('Particle budget reservation rejected')
  this.owners.set(owner,bytes);this.used+=bytes
 }
 /** Both maps are private and no user callbacks run during transfer. */
 transfer(owner:object,buffer:object,bytes:number):void {
  const held=this.owners.get(owner)
  if(held===undefined||this.pooled.has(buffer)||!Number.isSafeInteger(bytes)||bytes<=0||bytes>held)throw Error('Particle budget transfer rejected')
  this.pooled.set(buffer,bytes);this.owners.set(owner,held-bytes)
 }
 reclaim(owner:object,buffer:object):void {
  const held=this.owners.get(owner),pooled=this.pooled.get(buffer)
  if(held===undefined||pooled===undefined||!Number.isSafeInteger(held+pooled))throw Error('Particle budget reclaim rejected')
  this.owners.set(owner,held+pooled);this.pooled.delete(buffer)
 }
 releaseOwner(owner:object):void {
  const held=this.owners.get(owner);if(held===undefined)throw Error('Unknown particle owner')
  this.owners.delete(owner);this.used-=held
 }
 releasePool(buffer:object):void {
  const held=this.pooled.get(buffer);if(held===undefined)throw Error('Unknown particle buffer')
  this.pooled.delete(buffer);this.used-=held
 }
 snapshot():Readonly<{used:number;ownerBytes:number;poolBytes:number}>{
  return {used:this.used,ownerBytes:[...this.owners.values()].reduce((a,b)=>a+b,0),poolBytes:[...this.pooled.values()].reduce((a,b)=>a+b,0)}
 }
}
