/** Isolated WIP for private texture/framebuffer handles, not yet used by
 * AccumulationBuffer. A GL call which throws has an ambiguous outcome and is
 * never automatically repeated. A successful delete records API completion,
 * not physical driver-memory reclamation or transfer of pool accounting. */
export class ParticleWideGlCleanup {
 private textureState:'pending'|'done'|'unknown'='pending'
 private framebufferState:'pending'|'done'|'unknown'='pending'
 private running=false
 private readonly gl:WebGLRenderingContext
 private readonly texture:WebGLTexture
 private readonly framebuffer:WebGLFramebuffer
 constructor(gl:WebGLRenderingContext,texture:WebGLTexture,framebuffer:WebGLFramebuffer){this.gl=gl;this.texture=texture;this.framebuffer=framebuffer}
 cleanup():void {
  if(this.running)throw Error('Particle GL cleanup reentry')
  this.running=true
  try{
   if(this.textureState==='pending'){
    this.textureState='unknown'
    try{this.gl.deleteTexture(this.texture);this.textureState='done'}catch{/* outcome unknown */}
   }
   if(this.framebufferState==='pending'){
    this.framebufferState='unknown'
    try{this.gl.deleteFramebuffer(this.framebuffer);this.framebufferState='done'}catch{/* outcome unknown */}
   }
  }finally{this.running=false}
 }
 get status():Readonly<{texture:'pending'|'done'|'unknown';framebuffer:'pending'|'done'|'unknown'}>{
  return {texture:this.textureState,framebuffer:this.framebufferState}
 }
}
