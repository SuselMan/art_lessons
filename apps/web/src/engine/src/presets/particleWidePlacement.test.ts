import {expect,it} from 'vitest'
import {particleStamps,planParticleChunks,type ParticleState} from './brushParticle'
import {particleWidePlacementChunks} from './particleWidePlacement'
import type {Dab} from '@grafetto/shared'
it('preserves ordered single-dab placements in bounded chunks',()=>{
 const p={version:1 as const,count:80,iterations:200,gravity:.989,weight:.2,scaleX:.3,scaleY:.3},dab:Dab={x:4,y:5,size:10,pressure:.5,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0},state:ParticleState={values:new Float64Array(),ordinal:0}
 const plan=planParticleChunks(p,dab,state,[.2,.4,.8]),chunks=[...particleWidePlacementChunks(plan,.5,.75,dab.pressure,0,1)]
 const original=particleStamps(p,dab,structuredClone(state),[.2,.4,.8])
 expect(chunks.every(c=>c.length<=2048)).toBe(true);const placed=chunks.flat();expect(placed).toHaveLength(original.length)
 for(let i=0;i<placed.length;i++)expect(placed[i]).toEqual({...original[i],wetGrade:0,edgeSoftness:0,bleed:0,opacityScale:1,grainDepth:1,flipX:1,flipY:1,distance:0,radius:.5,flow:.1,ceiling:.75,pressure:.5})
 expect(state.ordinal).toBe(0)
})
