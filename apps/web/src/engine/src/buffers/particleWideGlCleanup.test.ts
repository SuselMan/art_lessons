import {expect,it,vi} from 'vitest'
import {MockGL} from '../../testing/mockGL'
import {ParticleWideGlCleanup} from './particleWideGlCleanup'

it('records each successful deletion and never repeats an ambiguous one',()=>{
 const gl=new MockGL(),texture=gl.createTexture()!,framebuffer=gl.createFramebuffer()!,delTexture=vi.spyOn(gl,'deleteTexture').mockImplementationOnce(()=>{throw Error('ambiguous')}),delFramebuffer=vi.spyOn(gl,'deleteFramebuffer')
 const cleanup=new ParticleWideGlCleanup(gl as unknown as WebGLRenderingContext,texture,framebuffer)
 cleanup.cleanup();expect(cleanup.status).toEqual({texture:'unknown',framebuffer:'done'})
 cleanup.cleanup();expect(delTexture).toHaveBeenCalledOnce();expect(delFramebuffer).toHaveBeenCalledOnce()
})
