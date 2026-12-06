import type {ParticleChunkPlan} from './brushParticle'
import type {BehaviorPlaced} from './brushBehavior'

/** Private narrow direct-over prototype. The caller owns validation, staged
 * scratch, texture authority and transactional publication. */
export function* particleWidePlacementChunks(plan:ParticleChunkPlan,flow:number,ceiling:number,pressure:number,distance:number,sizeMultiplier:number):Generator<BehaviorPlaced[],void,void>{
 const inRange=(value:number,lo:number,hi:number)=>Number.isFinite(value)&&value>=lo&&value<=hi
 if(!inRange(flow,0,1)||!inRange(ceiling,0,1)||!inRange(pressure,0,1)||!inRange(distance,0,Number.MAX_SAFE_INTEGER)||!inRange(sizeMultiplier,.5,100))throw RangeError('Invalid wide Particle placement settings')
 for(const chunk of plan.chunks())yield chunk.map(stamp=>({...stamp,wetGrade:0,edgeSoftness:0,bleed:0,opacityScale:1,grainDepth:1,flipX:1,flipY:1,distance,radius:stamp.size*sizeMultiplier*.5,flow:flow*stamp.flowScale,ceiling,pressure}))
}
