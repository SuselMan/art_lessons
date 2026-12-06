import {expect,it} from "vitest"
import {digitalBrushFromPreset} from "./digitalBrushPresets"
import {beginBrushBehavior,behaviorStampsForDab} from "./brushBehavior"
import {packDabs,unpackDabs,makeBrushGradient,copyBrushSourceContext,type Dab,type BrushPattern} from "@grafetto/shared"
import {colorSourceOrigin,colorSourceNoisePixels,brushPixelColorSource,brushCapturesColorSourcePattern} from "./brushColorSource"
import {colorSourceStampFragment,createBrushStampFragment} from "../raster/brushBehaviorShaders"
import {assertBrushExecutionContext,requiresBrushExecutionContext} from "./brushExecutionContext"
import {brushUsesGradient} from "@grafetto/shared"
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

const gradientBrush=(mix?:{value:number;pressure:[number,number][]})=>{const b=brush();b.behavior!.colorSource=mix?{version:1,kind:"gradient",mix}:{version:1,kind:"gradient"};return b}
const gradientState=(p:Dab)=>{const s=beginBrushBehavior(p);s.execution={brushSource:copyBrushSourceContext({version:1,gradient:makeBrushGradient([1,0,0,1],[0,0,1,.5])})} as any;return s}
it("gradient source reads the captured gradient at the Mix position, end colour when Mix is off",()=>{
 const off=behaviorStampsForDab(gradientBrush(),dab,gradientState(dab),[.8,.4,.2])[0]
 expect(off.color.map(v=>Math.round(v*255))).toEqual([0,0,255])
 const full=structuredClone(dab),plain=behaviorStampsForDab(structuredClone(brush()),full,beginBrushBehavior(full),[.8,.4,.2])[0]
 expect(off.opacityScale).toBeCloseTo(plain.opacityScale*.5,2)
 const low={...dab,pressure:0},mixed=behaviorStampsForDab(gradientBrush({value:1,pressure:[[0,0],[1,1]]}),low,gradientState(low),[.8,.4,.2])[0]
 expect(mixed.color.map(v=>Math.round(v*255))).toEqual([255,0,0])
 expect(()=>behaviorStampsForDab(gradientBrush(),dab,beginBrushBehavior(dab),[.8,.4,.2])).toThrow()
 const b=gradientBrush();expect(brushUsesGradient(b)).toBe(true);expect(requiresBrushExecutionContext(b)).toBe(true)
})
it("pattern sources require a captured pattern or none and fall back to plain without one",()=>{
 const b=brush();b.behavior!.colorSource={version:1,kind:"pattern"}
 expect(brushCapturesColorSourcePattern(b)).toBe(true);expect(requiresBrushExecutionContext(b)).toBe(true)
 expect(()=>assertBrushExecutionContext(b,undefined)).toThrow()
 expect(()=>assertBrushExecutionContext(b,{brushSource:copyBrushSourceContext({version:1,pattern:{version:1,kind:"none"}})} as any)).not.toThrow()
 expect(brushPixelColorSource(b,{version:1,kind:"none"})).toBeUndefined()
 const total=brush();total.behavior!.colorSource={version:1,kind:"totalRandom"};expect(brushPixelColorSource(total,undefined)).toBe("totalRandom")
 expect(()=>assertBrushExecutionContext(brush(),{brushSource:copyBrushSourceContext({version:1,pattern:{version:1,kind:"none"}})} as any)).toThrow()
})
it("applies plain Mix and HSV only when the captured pattern is missing", () => {
 const b = brush()
 b.behavior!.colorSource = {version:1,kind:"lockedPattern"}
 b.behavior!.colorMix = {version:2,value:0,dynamic:{control:"off",minimum:0,jitter:0}}
 const asset = `asset:${"a".repeat(64)}` as const
 const rgba:BrushPattern = {version:1,kind:"rgba",alpha:asset,planes:[asset,asset,asset],
   side:2,sourceRect:{x:0,y:0,width:2,height:2},sampling:"world-repeat-nearest-v1"}
 const color = (pattern:BrushPattern) => {
   const state = beginBrushBehavior(dab)
   state.execution = {brushSource:copyBrushSourceContext({version:1,pattern,background:[0,0,255,255]})}
   return behaviorStampsForDab(b,dab,state,[1,0,0])[0].color
 }
 const none = {version:1,kind:"none"} as const
 expect(color(none)).toEqual([0,0,1])
 b.behavior!.colorAdjustment = {value:{control:"off",minimum:0,jitter:0}}
 expect(color(none)).toEqual([1,1,1])
 expect(color(rgba)).toEqual([1,0,0])
})
it("anchors locked patterns at the dab rect and unlocked ones by the rounded dab position",()=>{
 const s={x:20.4,y:30.6,radius:5,aspect:1,angle:0}
 expect(colorSourceOrigin("lockedPattern",s,0,0)).toEqual([-15,-25])
 expect(colorSourceOrigin("pattern",s,0,0)).toEqual([-15+20,-25+31])
 expect(colorSourceOrigin("pattern",s,64,0)[0]-colorSourceOrigin("pattern",s,0,0)[0]).toBe(64)
 const a=colorSourceOrigin("totalRandom",s,0,0),b=colorSourceOrigin("totalRandom",{...s,x:21.4},0,0)
 expect(a).toEqual(colorSourceOrigin("totalRandom",s,0,0));expect(a).not.toEqual(b)
 const noise=colorSourceNoisePixels();expect(noise.length).toBe(256*256*4);expect(new Set(Array.from(noise.subarray(0,4096).filter((_,i)=>i%4===0))).size).toBeGreaterThan(200)
 for(let i=3;i<noise.length;i+=4)if(noise[i]!==255)throw Error("noise alpha")
})
it("colour source stamp variant samples a nearest texel and multiplies its alpha into the mask",()=>{
 for(const args of [[false,false,false,false],[true,false,false,false],[true,true,false,false],[true,true,true,false],[true,true,true,true]] as const){
  const source=colorSourceStampFragment(createBrushStampFragment(...args))
  expect(source).toContain("uniform sampler2D u_colorSource;");expect(source).toContain("float amount = shape * sourceTexel.a * v_opacity;")
  expect(source).toContain("sourceTexel.a>0.0?sourceTexel.rgb/sourceTexel.a:u_color")
 }
 expect(()=>colorSourceStampFragment("void main() {}")).toThrow()
})

it('uses inverse filtered gray and tip alpha for the per-pixel source', () => {
  const source = colorSourceStampFragment(createBrushStampFragment(true, true, true, true), 'gradient')
  expect(source).toContain('shape=tipSample.a*(1.0-tipSample.r)')
  expect(source).toContain('shape * sourceTexel.a * v_opacity')
})

it('takes the inverse premultiplied gray mask for a nonuniform Lightness Map source', () => {
  const source = colorSourceStampFragment(createBrushStampFragment(), 'lightness')
  expect(source).toContain('shape=max(0.0,tipSample.a-tipSample.r)')
  expect(source).not.toContain('pigment=brushMaterialColor(u_color,gray,u_lightnessStrength)')
  expect(source).toContain('shape * sourceTexel.a * v_opacity')
})
