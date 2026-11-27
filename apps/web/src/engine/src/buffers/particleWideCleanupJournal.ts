/** Experimental per-resource cleanup journal. Not connected to the renderer.
 * A throwing cleanup is never retried: an independent postcondition must
 * prove completion before the journal can release its reservation. */
export class ParticleWideCleanupJournal {
 private readonly entries=new Map<string,{cleanup:()=>void;isReleased:()=>boolean;state:'pending'|'released'|'unknown'}>()
 private running=false
 private closed=false
 add(name:string,cleanup:()=>void,isReleased:()=>boolean):void {
  if(this.running||this.closed||this.entries.has(name))throw Error('Particle cleanup journal unavailable')
  this.entries.set(name,{cleanup,isReleased,state:'pending'})
 }
 cleanup():void {
  if(this.running||this.closed)throw Error('Particle cleanup journal unavailable')
  this.running=true
  try{
   for(const entry of this.entries.values()){
    if(entry.state!=='pending')continue
    // Set unknown before invoking code which can throw or reenter.
    entry.state='unknown'
    try{entry.cleanup();if(entry.isReleased())entry.state='released'}catch{/* remain unknown */}
   }
  }finally{this.running=false}
 }
 verify():boolean {
  if(this.running||this.closed)throw Error('Particle cleanup journal unavailable')
  this.running=true
  try{
   for(const entry of this.entries.values())if(entry.state==='unknown'){
    try{if(entry.isReleased())entry.state='released'}catch{/* remain unknown */}
   }
   return [...this.entries.values()].every(entry=>entry.state==='released')
  }finally{this.running=false}
 }
 releaseReservation(release:()=>void):void {
  if(!this.verify())throw Error('Particle cleanup unresolved')
  // A throwing release is ambiguous too: never call it twice.
  this.closed=true;release()
 }
}
