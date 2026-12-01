import {expect,it} from "vitest"
import {digitalBrushFromPreset} from "./digitalBrushPresets"
import {beginBrushBehavior,behaviorStampsForDab} from "./brushBehavior"
import {packDabs,unpackDabs,type Dab} from "@grafetto/shared"
const dab:Dab={x:10,y:10,size:20,pressure:.5,angle:0,aspectRatio:1,tiltX:0,tiltY:0,opacity:1,t:0}
const brush=()=>{const b=structuredClone(digitalBrushFromPreset("hard-round"));b.version=290;b.behavior={version:2,colorSource:{version:1,kind:"uniformRandom"}};return b}
const points=Array.from({length:12},(_,i)=>({...dab,x:10+i*3,y:10+(i%3),pressure:.2+i*.05,t:i}))
it("draws one 8-bit random RGB per dab, independent of the foreground",()=>{
 const b=brush(),colors=points.map(p=>behaviorStampsForDab(b,p,beginBrushBehavior(p),[.8,.4,.2])[0].color)
 for(const c of colors)for(const v of c){expect(v).toBeGreaterThanOrEqual(0);expect(v).toBeLessThanOrEqual(1);expect(Number.isInteger(Math.round(v*255*1e6)/1e6)).toBe(true)}
 expect(new Set(colors.map(c=>c.join())).size).toBeGreaterThan(8)
 const other=points.map(p=>behaviorStampsForDab(b,p,beginBrushBehavior(p),[0,0,0])[0].color);expect(other).toEqual(colors)
 const plain=structuredClone(b);plain.version=27;delete plain.behavior!.colorSource;expect(behaviorStampsForDab(plain,dab,beginBrushBehavior(dab),[.8,.4,.2])[0].color).toEqual([.8,.4,.2])
})
it("replays recorded dabs with identical colors across chunk boundaries",()=>{
 const b=brush()
 const run=(chunk:number)=>{let state=beginBrushBehavior(points[0]),out:number[][]=[];for(let i=0;i<points.length;i+=chunk){state=structuredClone(state);for(const p of unpackDabs(packDabs(points.slice(i,i+chunk))))out.push(behaviorStampsForDab(b,p,state,[.8,.4,.2])[0].color)}return out}
 expect(run(1)).toEqual(run(5));expect(run(5)).toEqual(run(12))
})
