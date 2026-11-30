import {expect,it} from 'vitest'
import type {BrushDescriptor,Dab}from'@grafetto/shared'
import {bristleGeometryStamps,bristleStamps,type BristleState}from'./brushBristle'
import {beginBrushBehavior,behaviorStampsForDab}from'./brushBehavior'
import {isBrushBristle}from'../../../../../../packages/shared/src/brushBristle'
import {brush as soakBrush,soak} from './bristleSoak139TestFixture'
import {bristleSoakPoints139} from './bristleSoak139'
const brush:BrushDescriptor={id:'test',version:45,model:'stamp',category:'paint',tip:{kind:'round',hardness:1,aspect:1,rotation:'fixed',angle:0},paperInteraction:0,spacing:.1,flow:1,flowPer:'stamp',sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],pressureSmoothingPx:0,opacity:1,bristle:{version:1,hairs:[[.2,0,1],[-.2,0,.25]],scale:1,shear:0,random:0,mousePressure:false,threshold:false,connected:true,antialias:true,compositing:false},behavior:{version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}}
const dab:Dab={x:0,y:0,size:100,angle:0,aspectRatio:1,pressure:.5,tiltX:0,tiltY:0,opacity:1,t:0}
const state=():BristleState=>({ordinal:0,oldPressure:1,ends:[]})
it('drags separate hairs and keeps each mask contact strength',()=>{const s=state();expect(bristleStamps(brush,dab,s,[1,0,0],1)).toEqual([]);const a=bristleStamps(brush,{...dab,y:10},s,[1,0,0],1);expect(a).toHaveLength(2);expect(a[0]).toMatchObject({x:20,y:5,flowScale:1,segmentLength:10});expect(a[1]).toMatchObject({x:-20,flowScale:.25})})
it('connects transformed endpoints through size changes',()=>{const s=state();bristleStamps(brush,dab,s,[1,0,0],1);bristleStamps(brush,{...dab,y:10},s,[1,0,0],1);const a=bristleStamps(brush,{...dab,y:20,size:50},s,[1,0,0],1);expect(a[0].x).toBe(15);expect(a[0].segmentLength).toBeCloseTo(Math.hypot(10,10))})
it('pressure threshold lifts shorter hairs',()=>{const b={...brush,bristle:{...brush.bristle!,threshold:true}},s=state();bristleStamps(b,dab,s,[1,0,0],1);expect(bristleStamps(b,{...dab,y:10},s,[1,0,0],1)).toHaveLength(1)})
it('replay and structured-cloned savepoints preserve population and jitter',()=>{const b={...brush,bristle:{...brush.bristle!,random:7}},s=beginBrushBehavior(dab);behaviorStampsForDab(b,dab,s,[1,0,0]);behaviorStampsForDab(b,{...dab,y:10},s,[1,0,0]);const copy=structuredClone(s);expect(behaviorStampsForDab(b,{...dab,y:20},s,[1,0,0])).toEqual(behaviorStampsForDab(b,{...dab,y:20},copy,[1,0,0]))})
it('preserves signed jitter for a captured seed instead of taking its absolute value',()=>{const run=(random:number)=>{const b={...brush,bristle:{...brush.bristle!,random}},s=state();expect(isBrushBristle(b.bristle)).toBe(true);bristleStamps(b,dab,s,[1,0,0],1);return bristleStamps(b,{...dab,y:10},s,[1,0,0],1)};const positive=run(7),negative=run(-7);expect(negative[0].x).not.toBe(positive[0].x);expect((negative[0].x+positive[0].x)/2).toBeCloseTo(20);expect(run(-7)).toEqual(negative);expect(isBrushBristle({...brush.bristle,random:-101})).toBe(false)})
it('rejects unknown fields and oversized populations while accepting declared alpha-winner mode',()=>{expect(isBrushBristle(brush.bristle)).toBe(true);expect(isBrushBristle({...brush.bristle,ink:true})).toBe(false);expect(isBrushBristle({...brush.bristle,hairs:Array(8193).fill([0,0,1])})).toBe(false);expect(isBrushBristle({...brush.bristle,antialias:false,compositing:false})).toBe(true);expect(isBrushBristle({...brush.bristle,compositing:'maximum'})).toBe(false)})
it('empty fixed population paints nothing and survives replay state cloning',()=>{const b={...brush,bristle:{...brush.bristle!,hairs:[]}},s=beginBrushBehavior(dab);expect(isBrushBristle(b.bristle)).toBe(true);expect(behaviorStampsForDab(b,dab,s,[1,0,0])).toEqual([]);expect(behaviorStampsForDab(b,{...dab,y:10},s,[1,0,0])).toEqual([]);const copy=structuredClone(s);expect(behaviorStampsForDab(b,{...dab,y:20},s,[1,0,0])).toEqual(behaviorStampsForDab(b,{...dab,y:20},copy,[1,0,0]));expect(isBrushBristle({...b.bristle,version:2})).toBe(false)})

it('samples the original ink palette before signed scaling and replays transformed endpoints',()=>{
 const hair=soakBrush.bristle!
 if(hair.version!==2)throw Error('Expected ink fixture')
 const signed:BrushDescriptor={...soakBrush,bristle:{...hair,scale:-10,maskExpansion:1.5}}
 expect(isBrushBristle(signed.bristle)).toBe(true)
 expect(bristleSoakPoints139(signed,dab)).toEqual(bristleSoakPoints139(soakBrush,dab))
 const live={...state(),soak:soak()},next={...dab,y:10}
 bristleGeometryStamps(signed,dab,live,[0,0,0],1)
 const replay=structuredClone(live)
 const stamps=bristleGeometryStamps(signed,next,live,[0,0,0],1)
 expect(stamps).toEqual(bristleGeometryStamps(signed,next,replay,[0,0,0],1))
 expect(stamps[0].bristleInk?.end[0]).toBeCloseTo(250)
 expect(stamps[0].color).toEqual([1,0,0])
})
