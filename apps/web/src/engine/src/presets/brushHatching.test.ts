import{expect,it}from'vitest'
import type{BrushHatching,BrushDescriptor,BrushDynamic,Dab}from'@grafetto/shared'
import{beginBrushBehavior,behaviorStampsForDab}from'./brushBehavior'
import{DIGITAL_BRUSHES}from'./digitalBrushPresets'
import{hatchingPlacement,hatchingPlane}from'./brushHatching'
import{isBrushHatching}from'../../../../../../packages/shared/src/brushHatching'
import{hatchingStampFragment}from'../raster/brushHatchingShader'
it('the versioned hatching shader applies noise before hatching coverage',()=>{const s=hatchingStampFragment(createBrushStampFragment(true,true,true,true));expect(s).toContain('brushAutoMaskNoiseU8');expect(s).toContain('hatchingLineUnion');expect(s.indexOf('shape=brushAutoMaskNoiseU8')).toBeLessThan(s.indexOf('shape*=hatch'))})
import{createBrushStampFragment}from'../raster/brushBehaviorShaders'
const h:BrushHatching={version:1,angle:0,separation:8,thickness:2,origin:[0,0],style:'none',intervals:4,antialias:true,subpixel:true}
const c={angle:1,cross:1,separation:1,thickness:1}
it('suppresses every zero-period line and keeps the unit separation multiplier',()=>{
 expect(isBrushHatching({...h,separation:0})).toBe(true)
 for(const angle of [0,Math.PI/2,-.37])for(const subpixel of [true,false])
  expect(hatchingPlane(angle,0,[0,0],512,-512,subpixel)).toEqual([0,0,0,0])
 for(const value of [0,.5,1])
  expect(hatchingPlacement({...h,intervals:1,dynamics:{separation:[]}},{...c,separation:value}).separation).toBe(h.separation)
})
it('clamps zero nominal thickness to one pixel for every sensor value',()=>{
 expect(isBrushHatching({...h,thickness:0})).toBe(true)
 expect(isBrushHatching({...h,thickness:-.1})).toBe(false)
 for(const value of [0,.5,1])expect(hatchingPlacement({...h,thickness:0},{...c,thickness:value}).thickness).toBe(1)
})
it('always draws configured unchecked cross passes but gates checked ones',()=>{expect(hatchingPlacement({...h,style:'perpendicular'},c).angles).toEqual([Math.PI/2,0]);expect(hatchingPlacement({...h,style:'perpendicular',dynamics:{cross:[]}},{...c,cross:.5}).angles).toEqual([0]);expect(hatchingPlacement({...h,style:'minusPlus',dynamics:{cross:[]}},{...c,cross:.5}).angles).toEqual([-Math.PI/4,0])})
it('moire replaces the base hatch and uses the cross sensor angle',()=>{expect(hatchingPlacement({...h,style:'moire'},c).angles[0]).toBeCloseTo(-10*Math.PI/180);expect(hatchingPlacement({...h,style:'moire',dynamics:{cross:[]}},{...c,cross:.25}).angles).toEqual([Math.PI/2])})
it('uses native closed-upper dyadic separation intervals',()=>{const b={...h,dynamics:{separation:[]}};expect([0,.25,.5,.75,1].map(separation=>hatchingPlacement(b,{...c,separation}).separation)).toEqual([16,16,8,4,2])})
it('folds each dynamic angle into the native half-turn',()=>{
 const brush:BrushHatching={...h,angle:50,style:'perpendicular',dynamics:{angle:[]}}
 const result=hatchingPlacement(brush,{...c,angle:.5})
 expect(result.angles[0]).toBeCloseTo(-40*Math.PI/180)
 expect(result.angles[1]).toBeCloseTo(-80*Math.PI/180)
 expect(hatchingPlacement({...h,angle:-75,style:'moire',dynamics:{cross:[]}},{...c,cross:0}).angles[0]).toBeCloseTo(-75*Math.PI/180)
})
it('uses nominal separation for a sensor value outside the native bins',()=>{
 const brush={...h,dynamics:{separation:[]}}
 expect(hatchingPlacement(brush,{...c,separation:1.1}).separation).toBe(h.separation)
 expect(hatchingPlacement(brush,{...c,separation:-.1}).separation).toBe(h.separation)
})
it('rounds thickness and retains a minimum one-pixel contact',()=>{expect(hatchingPlacement(h,{...c,thickness:0}).thickness).toBe(1);expect(hatchingPlacement({...h,thickness:2.6},c).thickness).toBe(3)})
it('world phase matches across tile boundaries and negative coordinates',()=>{const angle=.37,sep=18,a=hatchingPlane(angle,sep,[20,-30],-512,0,true),b=hatchingPlane(angle,sep,[20,-30],0,0,true);const mod=(v:number)=>(v%sep+sep)%sep;expect(mod(a[0]*512+a[2])).toBeCloseTo(b[2],10);expect(a[2]).toBeGreaterThanOrEqual(0);expect(a[2]).toBeLessThan(sep)})
it('validates geometry and generates an opt-in shader without changing legacy',()=>{expect(isBrushHatching(h)).toBe(true);expect(isBrushHatching({...h,separation:-1})).toBe(false);expect(isBrushHatching({...h,extra:true})).toBe(false);const legacy=createBrushStampFragment(true,true,true),s=hatchingStampFragment(legacy);expect(s).toContain('hatchLine');expect(legacy).not.toContain('hatchLine');expect(()=>hatchingStampFragment('bad')).toThrow()})
it('assembles a coloured request before common opacity and keeps historical line-only branch explicit',()=>{
 const source=hatchingStampFragment(createBrushStampFragment(true,true,true))
 expect(source).toContain('uniform vec4 u_hatchBackground')
 expect(source).toContain('hatchingBackgroundRequest(vec4(pigment,1.0),background,hatch,1.0,1.0)')
 expect(source).toContain('background.a*=mix(1.0,inside,u_hatchBackgroundClipped)')
 expect(source).toContain('pigment=request.a>0.0?request.rgb/request.a:vec3(0.0)')
 expect(source).toContain('shape*=request.a')
 expect(source).toContain('else shape*=hatch')
 expect(source.match(/float amount = shape \* v_opacity;/g)).toHaveLength(1)
})

it('applies the imported unchecked thickness factor while retaining historical strokes',()=>{
 const dab:Dab={x:0,y:0,size:20,pressure:.4,angle:0,aspectRatio:1,tiltX:0,tiltY:0,opacity:1,t:0}
 const half:BrushDynamic={control:'off',minimum:0,jitter:0,curve:[[0,.5],[1,.5]]}
 const base:BrushDescriptor={...DIGITAL_BRUSHES[0],hatching:{...h,thickness:4}}
 const sample=(brush:BrushDescriptor)=>behaviorStampsForDab(brush,dab,beginBrushBehavior(dab),[1,1,1])[0].hatching!.thickness
 expect(isBrushHatching({...base.hatching!,dynamics:{thickness:[half]}})).toBe(true)
 expect(sample({...base,hatching:{...base.hatching!,dynamics:{thickness:[half]}}})).toBe(2)
 expect(sample({...base,hatching:{...base.hatching!,dynamics:{thickness:[]}}})).toBe(4)
 expect(sample(base)).toBe(4)
})

it('carries recorded allocation inputs into geometry-enabled hatching stamps',()=>{
 const dab:Dab={x:3,y:4,size:8,pressure:.5,angle:0,aspectRatio:1,tiltX:0,tiltY:0,opacity:1,t:0,sourceSize:Math.fround(16.3),sourceScale:.5}
 const base:BrushDescriptor={...DIGITAL_BRUSHES[0],hatching:{...h,nativeGeometry:{version:1,width:12,height:9,brushScale:2}}}
 const stamp=behaviorStampsForDab(base,dab,beginBrushBehavior(dab),[1,1,1])[0]
 expect(stamp.hatchingSource).toEqual({size:Math.fround(16.3),scale:.5})
 const legacy={...base,hatching:h}
 expect(behaviorStampsForDab(legacy,dab,beginBrushBehavior(dab),[1,1,1])[0].hatchingSource).toBeUndefined()
})
