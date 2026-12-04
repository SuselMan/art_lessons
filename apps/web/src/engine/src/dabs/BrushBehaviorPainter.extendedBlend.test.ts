import {expect,it} from 'vitest'
import type {BrushDescriptor,Dab} from '@grafetto/shared'
import {BrushBehaviorPainter,type BehaviorScratch} from './BrushBehaviorPainter'
import type {BrushContext} from './BrushPainter'
import type {AccumulationBuffer} from '../buffers/AccumulationBuffer'
import type {PencilPreset} from '../presets/pencilPresets'
import {DIGITAL_BRUSHES} from '../presets/digitalBrushPresets'
import {filter147} from '../../../../../../packages/shared/src/filterSmudge147.testFixture'
const brush:BrushDescriptor={...DIGITAL_BRUSHES[0],version:102,behavior:{version:2,rendering:{mode:'buildUp',blendMode:'hardMixPhotoshop',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}}
function fixture(tiles=0,selectedBrush:BrushDescriptor=brush,glOverride?:WebGLRenderingContext){
 const gl=glOverride??new Proxy({}, {get:(_t,key)=>{
  if(key==='getUniformLocation')return (_p:unknown,name:string)=>name
  if(key==='getShaderParameter'||key==='getProgramParameter')return ()=>true
  if(key==='getAttribLocation')return ()=>0
  if(key==='getExtension')return ()=>null
  if(String(key).startsWith('create'))return ()=>({})
  return ()=>{}
 }}) as WebGLRenderingContext
 const painter=new BrushBehaviorPainter({gl,quadBuf:()=>({}),paper:{texture:{},worldSize:()=>({w:64,h:64}),scale:1},segmentLength:()=>1} as unknown as BrushContext,()=>({})as WebGLTexture,()=>({})as WebGLTexture,()=>{},()=>()=>{})
 painter.initGL()
 const buffer=()=>({width:64,height:64,texture:{},beginDraw(){},beginReplaceDraw(){},clear(){},endDraw(){},copyRegionInto(){}} as unknown as AccumulationBuffer)
 const original=buffer(),coverage=buffer(),ceiling=buffer()
 const scratch={getOrCreate:()=>({original,coverage}),brushCeiling:()=>ceiling,brushCeilingCopy:()=>ceiling,noteBrushEdgePx:()=>0} as unknown as BehaviorScratch
 const requested: {minX:number;minY:number;maxX:number;maxY:number}[] = []
 const target={resolveForPaint:(rect: typeof requested[number])=>{requested.push(rect);return Array.from({length:tiles},(_,i)=>({originX:i*64,originY:0,buffer:buffer(),contentRect:null}))},markContentPainted:()=>{}}
 const dab=(x:number):Dab=>({x,y:20,size:8,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:x})
 const paint=(points:number[])=>painter.paint(target,points.map(dab),{sizeMultiplier:1}as PencilPreset,selectedBrush,{size:true,opacity:true},[1,0,0],scratch)
 return {painter,scratch,paint,requested}
}
it('requires actual extended preflight before state mutation and reuses it until reset',()=>{
 const f=fixture();expect(()=>f.paint([20])).toThrow('Extended composite is not prepared');expect(f.scratch.brushBehavior).toBeUndefined()
 f.painter.prepareCompositeEffects();expect(()=>f.paint([20])).not.toThrow();expect(f.scratch.brushBehavior).toBeDefined()
 f.painter.prepareCompositeEffects();f.painter.initGL();expect(()=>f.paint([24])).toThrow('Extended composite is not prepared')
 f.painter.destroy()
})

it('prepares Krita27 with the same private program and fails before state after reset',()=>{
 const selected=structuredClone(brush);selected.version=104;selected.behavior!.rendering!.blendMode='kritaHardMix';const f=fixture(0,selected)
 expect(()=>f.paint([20])).toThrow('Extended composite is not prepared');expect(f.scratch.brushBehavior).toBeUndefined();f.painter.prepareCompositeEffects();expect(()=>f.paint([20])).not.toThrow();expect(f.scratch.brushBehavior).toBeDefined();f.painter.initGL();expect(()=>f.paint([24])).toThrow('Extended composite is not prepared');f.painter.destroy()
})

it('rejects malformed IMAGESTAMP erase262 before stroke state',()=>{
 const selected=structuredClone(brush);selected.version=262;selected.behavior!.erase=true
 const f=fixture(0,selected)
 expect(()=>f.paint([20])).toThrow('Invalid IMAGESTAMP erase262 scope')
 expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})

it('rejects master mask erase override before creating stroke state',()=>{
 const selected=structuredClone(brush);selected.version=260;selected.behavior!.erase=true
 const f=fixture(0,selected)
 expect(()=>f.paint([20])).toThrow('Master mask260 erase override')
 expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})

it('rejects forged wide Gaussian erase before creating stroke state',()=>{
 const selected=filter147();selected.version=52;selected.filter={version:1,kind:'gaussian',radiusX:19,radiusY:1,amount:.5,threshold:0,lightnessOnly:true};selected.behavior!.erase=true
 const f=fixture(0,selected);expect(()=>f.paint([20])).toThrow('Invalid wide spatial Filter brush scope');expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})
it('requires a separate Greater198 composite before mutating stroke state',()=>{
 const selected=structuredClone(brush);selected.version=198;selected.behavior!.rendering!.blendMode='normal';selected.behavior!.rendering!.accumulation='alphaDarken';selected.behavior!.rendering!.pixelComposite='greater'
 const f=fixture(0,selected);expect(()=>f.paint([20])).toThrow('Greater198 composite is not prepared');expect(f.scratch.brushBehavior).toBeUndefined()
 f.painter.prepareGreaterComposite198();expect(()=>f.paint([20])).not.toThrow();f.painter.initGL();expect(()=>f.paint([24])).toThrow('Greater198 composite is not prepared');f.painter.destroy()
})
it('sends Greater198 to its separate final-composite program',()=>{
 const selected=structuredClone(brush);selected.version=198;selected.behavior!.rendering!.blendMode='normal';selected.behavior!.rendering!.accumulation='alphaDarken';selected.behavior!.rendering!.pixelComposite='greater'
 const uniforms:{name:unknown;value:unknown}[]=[],sources:string[]=[]
 const gl=new Proxy({}, {get:(_t,key)=>{
  if(key==='getUniformLocation')return (_p:unknown,name:string)=>name
  if(key==='uniform1f')return (name:unknown,value:unknown)=>{uniforms.push({name,value})}
  if(key==='shaderSource')return (_s:unknown,source:string)=>{sources.push(source)}
  if(key==='getShaderParameter'||key==='getProgramParameter')return ()=>true
  if(key==='getAttribLocation')return ()=>0
  if(key==='getExtension')return ()=>null
  if(String(key).startsWith('create'))return ()=>({})
  return ()=>{}
 }}) as WebGLRenderingContext
 const f=fixture(1,selected,gl);f.painter.prepareGreaterComposite198();f.paint([20,24])
 expect(uniforms.some(x=>x.name==='u_blend'&&x.value===32)).toBe(true)
 expect(sources.some(s=>s.includes('float outAlpha=max(oldAlpha,mix(alpha,oldAlpha,w))'))).toBe(true)
 f.painter.destroy()
})
it('sends stable stroke seed and world tile coordinates to the dissolve composite',()=>{
 const selected=structuredClone(brush);selected.version=201;selected.behavior!.rendering!.blendMode='normal';selected.behavior!.rendering!.accumulation='alphaDarken';selected.behavior!.rendering!.pixelComposite='dissolve'
 const values:{name:unknown;args:unknown[]}[]=[]
 const gl=new Proxy({}, {get:(_t,key)=>{
  if(key==='getUniformLocation')return (_p:unknown,name:string)=>name
  if(key==='uniform1f'||key==='uniform2f')return (name:unknown,...args:unknown[])=>{values.push({name,args})}
  if(key==='getShaderParameter'||key==='getProgramParameter')return ()=>true
  if(key==='getAttribLocation')return ()=>0
  if(key==='getExtension')return ()=>null
  if(String(key).startsWith('create'))return ()=>({})
  return ()=>{}
 }}) as WebGLRenderingContext
 const f=fixture(2,selected,gl);f.painter.prepareGreaterComposite198();f.paint([20,24])
 expect(values.some(x=>x.name==='u_blend'&&x.args[0]===33)).toBe(true)
 expect(values.filter(x=>x.name==='u_dissolveOrigin').map(x=>x.args)).toEqual([[0,0],[64,0]])
 const seeds=values.filter(x=>x.name==='u_dissolveSeed').map(x=>x.args[0]);expect(seeds).toHaveLength(2);expect(seeds[0]).toBe(seeds[1]);f.painter.destroy()
})
it('prepares and routes a closed Allanon236 pixel through its extended shader',()=>{
 const selected=structuredClone(brush);selected.version=236;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode='allanon'
 const uniforms:{name:unknown;value:unknown}[]=[],sources:string[]=[]
 const gl=new Proxy({}, {get:(_t,key)=>{if(key==='getUniformLocation')return (_p:unknown,name:string)=>name;if(key==='uniform1f')return(name:unknown,value:unknown)=>uniforms.push({name,value});if(key==='shaderSource')return(_s:unknown,source:string)=>sources.push(source);if(key==='getShaderParameter'||key==='getProgramParameter')return()=>true;if(key==='getAttribLocation')return()=>0;if(key==='getExtension')return()=>null;if(String(key).startsWith('create'))return()=>({});return()=>{}}}) as WebGLRenderingContext
 const f=fixture(1,selected,gl);expect(()=>f.paint([20])).toThrow('Extended composite is not prepared');f.painter.prepareCompositeEffects();f.paint([20,24]);expect(uniforms.some(x=>x.name==='u_blend'&&x.value===31)).toBe(true);expect(sources.some(s=>s.includes('if(mode>30.5) return (b+s)*0.5;'))).toBe(true);f.painter.destroy()
})
it('rejects Allanon236 outside root ordinary Pixel scope before state changes',()=>{
 const selected=structuredClone(brush);selected.version=236;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode='allanon';selected.behavior!.erase=true
 const f=fixture(0,selected);expect(()=>f.paint([20])).toThrow('Invalid PixelAllanon236 scope');expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})
it('validates a root Allanon descriptor and rejects a changed version',async()=>{
 const {isBrushLibrary}=await import('@grafetto/shared')
 const selected=structuredClone(brush);selected.version=236;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode='allanon'
 selected.id='imported-aaaaaaaaaaaaaaaa';const lib={schemaVersion:1,brushes:[{name:'Allanon',source:'x.kpp',warnings:[],descriptor:selected}],assets:[],skipped:[]}
 expect(isBrushLibrary(lib)).toBe(true);selected.version=27;expect(isBrushLibrary(lib)).toBe(false)
})
it('prepares and routes Pixel237 grain modes to the bounded extended shader',()=>{
 for(const [mode,code] of [['grainMerge',28],['grainExtract',29]] as const){
  const selected=structuredClone(brush);selected.version=237;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode=mode
  const uniforms:{name:unknown;value:unknown}[]=[],sources:string[]=[]
  const gl=new Proxy({}, {get:(_t,key)=>{if(key==='getUniformLocation')return (_p:unknown,name:string)=>name;if(key==='uniform1f')return(name:unknown,value:unknown)=>uniforms.push({name,value});if(key==='shaderSource')return(_s:unknown,source:string)=>sources.push(source);if(key==='getShaderParameter'||key==='getProgramParameter')return()=>true;if(key==='getAttribLocation')return()=>0;if(key==='getExtension')return()=>null;if(String(key).startsWith('create'))return()=>({});return()=>{}}}) as WebGLRenderingContext
  const f=fixture(1,selected,gl);expect(()=>f.paint([20])).toThrow('Extended composite is not prepared');f.painter.prepareCompositeEffects();f.paint([20,24]);expect(uniforms.some(x=>x.name==='u_blend'&&x.value===code)).toBe(true);expect(sources.some(s=>s.includes(mode==='grainMerge'?'clamp(b+s-vec3(0.5)':'clamp(b-s+vec3(0.5)'))).toBe(true);f.painter.destroy()
 }
})
it('rejects malformed Pixel237 before touching state',()=>{
 const selected=structuredClone(brush);selected.version=237;selected.behavior!.rendering!.blendMode='grainMerge';const f=fixture(0,selected)
 expect(()=>f.paint([20])).toThrow('Invalid PixelGrain237 scope');expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})
it('accepts only closed root Pixel237 grain descriptors in shared library',async()=>{
 const {isBrushLibrary}=await import('@grafetto/shared')
 for(const mode of ['grainMerge','grainExtract'] as const){
  const selected=structuredClone(brush);selected.id='imported-aaaaaaaaaaaaaaaa';selected.version=237;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode=mode
  const lib={schemaVersion:1,brushes:[{name:'grain',source:'x.kpp',warnings:[],descriptor:selected}],assets:[],skipped:[]}
  expect(isBrushLibrary(lib)).toBe(true);selected.version=27;expect(isBrushLibrary(lib)).toBe(false)
 }
})
it('routes closed Pixel238 negation through the private extended composite',async()=>{
 const {isBrushLibrary}=await import('@grafetto/shared')
 const selected=structuredClone(brush);selected.id='imported-aaaaaaaaaaaaaaaa';selected.version=238;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode='negation'
 const lib={schemaVersion:1,brushes:[{name:'negation',source:'x.kpp',warnings:[],descriptor:selected}],assets:[],skipped:[]};expect(isBrushLibrary(lib)).toBe(true)
 const uniforms:{name:unknown;value:unknown}[]=[],sources:string[]=[]
 const gl=new Proxy({}, {get:(_t,key)=>{if(key==='getUniformLocation')return (_p:unknown,name:string)=>name;if(key==='uniform1f')return(name:unknown,value:unknown)=>uniforms.push({name,value});if(key==='shaderSource')return(_s:unknown,source:string)=>sources.push(source);if(key==='getShaderParameter'||key==='getProgramParameter')return()=>true;if(key==='getAttribLocation')return()=>0;if(key==='getExtension')return()=>null;if(String(key).startsWith('create'))return()=>({});return()=>{}}}) as WebGLRenderingContext
 const f=fixture(1,selected,gl);expect(()=>f.paint([20])).toThrow('Extended composite is not prepared');f.painter.prepareCompositeEffects();f.paint([20,24]);expect(uniforms.some(x=>x.name==='u_blend'&&x.value===30)).toBe(true);expect(sources.some(s=>s.includes('vec3(1.0)-abs(vec3(1.0)-b-s)'))).toBe(true);f.painter.destroy()
 selected.version=27;expect(isBrushLibrary(lib)).toBe(false)
})
it('rejects invalid Pixel238 before painter effects',()=>{
 const selected=structuredClone(brush);selected.version=238;selected.behavior!.rendering!.blendMode='negation';const f=fixture(0,selected)
 expect(()=>f.paint([20])).toThrow('Invalid PixelNegation238 scope');expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})
it('routes the existing difference compositor selected by Pixel equivalence',()=>{
 const selected=structuredClone(brush);selected.version=27;selected.behavior!.rendering!.blendMode='difference'
 const uniforms:{name:unknown;value:unknown}[]=[],sources:string[]=[]
 const gl=new Proxy({}, {get:(_t,key)=>{if(key==='getUniformLocation')return (_p:unknown,name:string)=>name;if(key==='uniform1f')return(name:unknown,value:unknown)=>uniforms.push({name,value});if(key==='shaderSource')return(_s:unknown,source:string)=>sources.push(source);if(key==='getShaderParameter'||key==='getProgramParameter')return()=>true;if(key==='getAttribLocation')return()=>0;if(key==='getExtension')return()=>null;if(String(key).startsWith('create'))return()=>({});return()=>{}}}) as WebGLRenderingContext
 const f=fixture(1,selected,gl);f.paint([20,24]);expect(uniforms.some(x=>x.name==='u_blend'&&x.value===11)).toBe(true);expect(sources.some(s=>s.includes('if (mode < 11.5) return abs(b-s);'))).toBe(true);f.painter.destroy()
})
it('routes closed Pixel239 additive-subtractive through its private composite',async()=>{
 const {isBrushLibrary}=await import('@grafetto/shared')
 const selected=structuredClone(brush);selected.id='imported-aaaaaaaaaaaaaaaa';selected.version=239;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode='additiveSubtractive'
 const lib={schemaVersion:1,brushes:[{name:'additive subtractive',source:'x.kpp',warnings:[],descriptor:selected}],assets:[],skipped:[]};expect(isBrushLibrary(lib)).toBe(true)
 const uniforms:{name:unknown;value:unknown}[]=[],sources:string[]=[]
 const gl=new Proxy({}, {get:(_t,key)=>{if(key==='getUniformLocation')return (_p:unknown,name:string)=>name;if(key==='uniform1f')return(name:unknown,value:unknown)=>uniforms.push({name,value});if(key==='shaderSource')return(_s:unknown,source:string)=>sources.push(source);if(key==='getShaderParameter'||key==='getProgramParameter')return()=>true;if(key==='getAttribLocation')return()=>0;if(key==='getExtension')return()=>null;if(String(key).startsWith('create'))return()=>({});return()=>{}}}) as WebGLRenderingContext
 const f=fixture(1,selected,gl);expect(()=>f.paint([20])).toThrow('Extended composite is not prepared');f.painter.prepareCompositeEffects();f.paint([20,24]);expect(uniforms.some(x=>x.name==='u_blend'&&x.value===34)).toBe(true);expect(sources.some(s=>s.includes('abs(sqrt(max(b,vec3(0.0)))-sqrt(max(s,vec3(0.0))))'))).toBe(true);f.painter.destroy()
 selected.version=27;expect(isBrushLibrary(lib)).toBe(false)
})
it('rejects invalid Pixel239 before painter effects',()=>{
 const selected=structuredClone(brush);selected.version=239;selected.behavior!.rendering!.blendMode='additiveSubtractive';const f=fixture(0,selected)
 expect(()=>f.paint([20])).toThrow('Invalid PixelAdditiveSubtractive239 scope');expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})
it('routes Pixel240 arc tangent through guarded zero-aware extended composite',async()=>{
 const {isBrushLibrary}=await import('@grafetto/shared')
 const selected=structuredClone(brush);selected.id='imported-aaaaaaaaaaaaaaaa';selected.version=240;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode='arcTangent'
 const lib={schemaVersion:1,brushes:[{name:'arc tangent',source:'x.kpp',warnings:[],descriptor:selected}],assets:[],skipped:[]};expect(isBrushLibrary(lib)).toBe(true)
 const uniforms:{name:unknown;value:unknown}[]=[],sources:string[]=[]
 const gl=new Proxy({}, {get:(_t,key)=>{if(key==='getUniformLocation')return (_p:unknown,name:string)=>name;if(key==='uniform1f')return(name:unknown,value:unknown)=>uniforms.push({name,value});if(key==='shaderSource')return(_s:unknown,source:string)=>sources.push(source);if(key==='getShaderParameter'||key==='getProgramParameter')return()=>true;if(key==='getAttribLocation')return()=>0;if(key==='getExtension')return()=>null;if(String(key).startsWith('create'))return()=>({});return()=>{}}}) as WebGLRenderingContext
 const f=fixture(1,selected,gl);expect(()=>f.paint([20])).toThrow('Extended composite is not prepared');f.painter.prepareCompositeEffects();f.paint([20,24]);expect(uniforms.some(x=>x.name==='u_blend'&&x.value===35)).toBe(true);expect(sources.some(s=>s.includes('d<=0.0?(s<=0.0?0.0:1.0):atan(s,d)'))).toBe(true);f.painter.destroy()
 for(const [dst,src,want] of [[0,0,0],[0,1,1],[1,0,0],[1,1,.5]])expect(2*Math.atan2(src,dst)/Math.PI).toBeCloseTo(want)
 selected.version=27;expect(isBrushLibrary(lib)).toBe(false)
})
it('rejects invalid Pixel240 before painter effects',()=>{
 const selected=structuredClone(brush);selected.version=240;selected.behavior!.rendering!.blendMode='arcTangent';const f=fixture(0,selected)
 expect(()=>f.paint([20])).toThrow('Invalid PixelArcTangent240 scope');expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})
it('routes Pixel241 geometric mean through guarded zero-aware extended composite',async()=>{
 const {isBrushLibrary}=await import('@grafetto/shared')
 const selected=structuredClone(brush);selected.id='imported-aaaaaaaaaaaaaaaa';selected.version=241;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode='geometricMean'
 const lib={schemaVersion:1,brushes:[{name:'geometric mean',source:'x.kpp',warnings:[],descriptor:selected}],assets:[],skipped:[]};expect(isBrushLibrary(lib)).toBe(true)
 const uniforms:{name:unknown;value:unknown}[]=[],sources:string[]=[]
 const gl=new Proxy({}, {get:(_t,key)=>{if(key==='getUniformLocation')return (_p:unknown,name:string)=>name;if(key==='uniform1f')return(name:unknown,value:unknown)=>uniforms.push({name,value});if(key==='shaderSource')return(_s:unknown,source:string)=>sources.push(source);if(key==='getShaderParameter'||key==='getProgramParameter')return()=>true;if(key==='getAttribLocation')return()=>0;if(key==='getExtension')return()=>null;if(String(key).startsWith('create'))return()=>({});return()=>{}}}) as WebGLRenderingContext
 const f=fixture(1,selected,gl);expect(()=>f.paint([20])).toThrow('Extended composite is not prepared');f.painter.prepareCompositeEffects();f.paint([20,24]);expect(uniforms.some(x=>x.name==='u_blend'&&x.value===36)).toBe(true);expect(sources.some(s=>s.includes('sqrt(max(b,vec3(0.0))*max(s,vec3(0.0)))'))).toBe(true);f.painter.destroy()
 for(const [dst,src,want] of [[0,0,0],[0,1,0],[1,0,0],[1,1,1],[.25,1,.5]])expect(Math.sqrt(dst*src)).toBeCloseTo(want)
 selected.version=27;expect(isBrushLibrary(lib)).toBe(false)
})
it('rejects invalid Pixel241 before painter effects',()=>{
 const selected=structuredClone(brush);selected.version=241;selected.behavior!.rendering!.blendMode='geometricMean';const f=fixture(0,selected)
 expect(()=>f.paint([20])).toThrow('Invalid PixelGeometricMean241 scope');expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})
it('routes Pixel242 parallel through guarded zero-aware extended composite',async()=>{
 const {isBrushLibrary}=await import('@grafetto/shared')
 const selected=structuredClone(brush);selected.id='imported-aaaaaaaaaaaaaaaa';selected.version=242;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode='parallel'
 const lib={schemaVersion:1,brushes:[{name:'parallel',source:'x.kpp',warnings:[],descriptor:selected}],assets:[],skipped:[]};expect(isBrushLibrary(lib)).toBe(true)
 const uniforms:{name:unknown;value:unknown}[]=[],sources:string[]=[]
 const gl=new Proxy({}, {get:(_t,key)=>{if(key==='getUniformLocation')return (_p:unknown,name:string)=>name;if(key==='uniform1f')return(name:unknown,value:unknown)=>uniforms.push({name,value});if(key==='shaderSource')return(_s:unknown,source:string)=>sources.push(source);if(key==='getShaderParameter'||key==='getProgramParameter')return()=>true;if(key==='getAttribLocation')return()=>0;if(key==='getExtension')return()=>null;if(String(key).startsWith('create'))return()=>({});return()=>{}}}) as WebGLRenderingContext
 const f=fixture(1,selected,gl);expect(()=>f.paint([20])).toThrow('Extended composite is not prepared');f.painter.prepareCompositeEffects();f.paint([20,24]);expect(uniforms.some(x=>x.name==='u_blend'&&x.value===37)).toBe(true);expect(sources.some(s=>s.includes('(d<0.000001||s<0.000001)?0.0:2.0*d*s/(d+s)'))).toBe(true);f.painter.destroy()
 for(const [dst,src,want] of [[0,0,0],[0,1,0],[1,0,0],[1,1,1],[.25,1,.4]])expect(dst===0||src===0?0:2*dst*src/(dst+src)).toBeCloseTo(want)
 selected.version=27;expect(isBrushLibrary(lib)).toBe(false)
})
it('rejects invalid Pixel242 before painter effects',()=>{
 const selected=structuredClone(brush);selected.version=242;selected.behavior!.rendering!.blendMode='parallel';const f=fixture(0,selected)
 expect(()=>f.paint([20])).toThrow('Invalid PixelParallel242 scope');expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})

it.each([['gammaDark',38],['gammaLight',39],['gammaIllumination',40]] as const)('routes Pixel243 %s through extended composite',async(mode,code)=>{
 const {isBrushLibrary}=await import('@grafetto/shared')
 const selected=structuredClone(brush);selected.id='imported-aaaaaaaaaaaaaaaa';selected.version=243;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode=mode
 const lib={schemaVersion:1,brushes:[{name:'parallel',source:'x.kpp',warnings:[],descriptor:selected}],assets:[],skipped:[]};expect(isBrushLibrary(lib)).toBe(true)
 const uniforms:{name:unknown;value:unknown}[]=[],sources:string[]=[]
 const gl=new Proxy({}, {get:(_t,key)=>{if(key==='getUniformLocation')return (_p:unknown,name:string)=>name;if(key==='uniform1f')return(name:unknown,value:unknown)=>uniforms.push({name,value});if(key==='shaderSource')return(_s:unknown,source:string)=>sources.push(source);if(key==='getShaderParameter'||key==='getProgramParameter')return()=>true;if(key==='getAttribLocation')return()=>0;if(key==='getExtension')return()=>null;if(String(key).startsWith('create'))return()=>({});return()=>{}}}) as WebGLRenderingContext
 const f=fixture(1,selected,gl);expect(()=>f.paint([20])).toThrow('Extended composite is not prepared');f.painter.prepareCompositeEffects();f.paint([20,24]);expect(uniforms.some(x=>x.name==='u_blend'&&x.value===code)).toBe(true);expect(sources.some(s=>s.includes('float brushGammaDark('))).toBe(true);f.painter.destroy()
 selected.version=27;expect(isBrushLibrary(lib)).toBe(false)
})
it('rejects invalid Pixel243 before painter effects',()=>{
 const selected=structuredClone(brush);selected.version=243;selected.behavior!.rendering!.blendMode='gammaDark';const f=fixture(0,selected)
 expect(()=>f.paint([20])).toThrow('Invalid PixelGamma243 scope');expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})

it('matches gamma formulas at SDR endpoints in the scalar reference',()=>{
 const dark=(d:number,s:number)=>d===0?0:d===1?1:s===0?0:Math.pow(d,1/s)
 const light=(d:number,s:number)=>d===0?0:d===1?1:Math.pow(d,s)
 const illumination=(d:number,s:number)=>1-dark(1-d,1-s)
 for(const [d,s,a,b,c] of [[0,0,0,0,0],[0,1,0,0,0],[1,0,1,1,1],[1,1,1,1,1],[.25,.5,.0625,.5,1-.75*.75]]){
  expect(dark(d,s)).toBeCloseTo(a);expect(light(d,s)).toBeCloseTo(b);expect(illumination(d,s)).toBeCloseTo(c)
 }
})

it.each([['glow',41],['reflect',42],['heat',43],['freeze',44],['glowHeat',45],['heatGlow',46],['reflectFreeze',47],['freezeReflect',48],['heatGlowFreezeReflectHybrid',49]] as const)('routes Pixel245 %s through extended composite',async(mode,code)=>{
 const {isBrushLibrary}=await import('@grafetto/shared')
 const selected=structuredClone(brush);selected.id='imported-aaaaaaaaaaaaaaaa';selected.version=245;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode=mode
 const lib={schemaVersion:1,brushes:[{name:'parallel',source:'x.kpp',warnings:[],descriptor:selected}],assets:[],skipped:[]};expect(isBrushLibrary(lib)).toBe(true)
 const uniforms:{name:unknown;value:unknown}[]=[],sources:string[]=[]
 const gl=new Proxy({}, {get:(_t,key)=>{if(key==='getUniformLocation')return (_p:unknown,name:string)=>name;if(key==='uniform1f')return(name:unknown,value:unknown)=>uniforms.push({name,value});if(key==='shaderSource')return(_s:unknown,source:string)=>sources.push(source);if(key==='getShaderParameter'||key==='getProgramParameter')return()=>true;if(key==='getAttribLocation')return()=>0;if(key==='getExtension')return()=>null;if(String(key).startsWith('create'))return()=>({});return()=>{}}}) as WebGLRenderingContext
 const f=fixture(1,selected,gl);expect(()=>f.paint([20])).toThrow('Extended composite is not prepared');f.painter.prepareCompositeEffects();f.paint([20,24]);expect(uniforms.some(x=>x.name==='u_blend'&&x.value===code)).toBe(true);expect(sources.some(s=>s.includes('float brushQuadratic('))).toBe(true);f.painter.destroy()
 selected.version=27;expect(isBrushLibrary(lib)).toBe(false)
})
it('rejects invalid Pixel245 before painter effects',()=>{
 const selected=structuredClone(brush);selected.version=245;selected.behavior!.rendering!.blendMode='glow';const f=fixture(0,selected)
 expect(()=>f.paint([20])).toThrow('Invalid PixelQuadratic245 scope');expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})

it.each([['interpolation',50],['interpolation2x',51]] as const)('routes Pixel246 %s through extended composite',async(mode,code)=>{
 const {isBrushLibrary}=await import('@grafetto/shared')
 const selected=structuredClone(brush);selected.id='imported-aaaaaaaaaaaaaaaa';selected.version=246;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode=mode
 const lib={schemaVersion:1,brushes:[{name:'parallel',source:'x.kpp',warnings:[],descriptor:selected}],assets:[],skipped:[]};expect(isBrushLibrary(lib)).toBe(true)
 const uniforms:{name:unknown;value:unknown}[]=[],sources:string[]=[]
 const gl=new Proxy({}, {get:(_t,key)=>{if(key==='getUniformLocation')return (_p:unknown,name:string)=>name;if(key==='uniform1f')return(name:unknown,value:unknown)=>uniforms.push({name,value});if(key==='shaderSource')return(_s:unknown,source:string)=>sources.push(source);if(key==='getShaderParameter'||key==='getProgramParameter')return()=>true;if(key==='getAttribLocation')return()=>0;if(key==='getExtension')return()=>null;if(String(key).startsWith('create'))return()=>({});return()=>{}}}) as WebGLRenderingContext
 const f=fixture(1,selected,gl);expect(()=>f.paint([20])).toThrow('Extended composite is not prepared');f.painter.prepareCompositeEffects();f.paint([20,24]);expect(uniforms.some(x=>x.name==='u_blend'&&x.value===code)).toBe(true);expect(sources.some(s=>s.includes('float brushInterpolation('))).toBe(true);f.painter.destroy()
 selected.version=27;expect(isBrushLibrary(lib)).toBe(false)
})
it('rejects invalid Pixel246 before painter effects',()=>{
 const selected=structuredClone(brush);selected.version=246;selected.behavior!.rendering!.blendMode='interpolation';const f=fixture(0,selected)
 expect(()=>f.paint([20])).toThrow('Invalid PixelInterpolation246 scope');expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})

it.each([['penumbraA',52],['penumbraB',53],['penumbraC',54],['penumbraD',55],['pixelIn',127],['pixelOut',128],['pixelBumpmap',129]] as const)('routes Pixel248 %s through extended composite',async(mode,code)=>{
 const {isBrushLibrary}=await import('@grafetto/shared')
 const selected=structuredClone(brush);selected.id='imported-aaaaaaaaaaaaaaaa';selected.version=248;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode=mode
 const lib={schemaVersion:1,brushes:[{name:'parallel',source:'x.kpp',warnings:[],descriptor:selected}],assets:[],skipped:[]};expect(isBrushLibrary(lib)).toBe(true)
 const uniforms:{name:unknown;value:unknown}[]=[],sources:string[]=[]
 const gl=new Proxy({}, {get:(_t,key)=>{if(key==='getUniformLocation')return (_p:unknown,name:string)=>name;if(key==='uniform1f')return(name:unknown,value:unknown)=>uniforms.push({name,value});if(key==='shaderSource')return(_s:unknown,source:string)=>sources.push(source);if(key==='getShaderParameter'||key==='getProgramParameter')return()=>true;if(key==='getAttribLocation')return()=>0;if(key==='getExtension')return()=>null;if(String(key).startsWith('create'))return()=>({});return()=>{}}}) as WebGLRenderingContext
 const f=fixture(1,selected,gl);expect(()=>f.paint([20])).toThrow('Extended composite is not prepared');f.painter.prepareCompositeEffects();f.paint([20,24]);expect(uniforms.some(x=>x.name==='u_blend'&&x.value===code)).toBe(true);expect(sources.some(s=>s.includes('float brushPenumbra('))).toBe(true);f.painter.destroy()
 selected.version=27;expect(isBrushLibrary(lib)).toBe(false)
})
it('rejects invalid Pixel248 before painter effects',()=>{
 const selected=structuredClone(brush);selected.version=248;selected.behavior!.rendering!.blendMode='penumbraA';const f=fixture(0,selected)
 expect(()=>f.paint([20])).toThrow('Invalid PixelPenumbra248 scope');expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})

it.each([['softLightIFS',56],['softLightPegtop',57],['shadeIFS',94],['fogDarkenIFS',95],['flatLight',96],['superLight',97],['tintIFS',98],['fogLightenIFS',99],['luminositySAI',100]] as const)('routes Pixel249 %s through extended composite',async(mode,code)=>{
 const {isBrushLibrary}=await import('@grafetto/shared')
 const selected=structuredClone(brush);selected.id='imported-aaaaaaaaaaaaaaaa';selected.version=249;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode=mode
 const lib={schemaVersion:1,brushes:[{name:'parallel',source:'x.kpp',warnings:[],descriptor:selected}],assets:[],skipped:[]};expect(isBrushLibrary(lib)).toBe(true)
 const uniforms:{name:unknown;value:unknown}[]=[],sources:string[]=[]
 const gl=new Proxy({}, {get:(_t,key)=>{if(key==='getUniformLocation')return (_p:unknown,name:string)=>name;if(key==='uniform1f')return(name:unknown,value:unknown)=>uniforms.push({name,value});if(key==='shaderSource')return(_s:unknown,source:string)=>sources.push(source);if(key==='getShaderParameter'||key==='getProgramParameter')return()=>true;if(key==='getAttribLocation')return()=>0;if(key==='getExtension')return()=>null;if(String(key).startsWith('create'))return()=>({});return()=>{}}}) as WebGLRenderingContext
 const f=fixture(1,selected,gl);expect(()=>f.paint([20])).toThrow('Extended composite is not prepared');f.painter.prepareCompositeEffects();f.paint([20,24]);expect(uniforms.some(x=>x.name==='u_blend'&&x.value===code)).toBe(true);expect(sources.some(s=>s.includes('float brushSoftIFS('))).toBe(true);f.painter.destroy()
 selected.version=27;expect(isBrushLibrary(lib)).toBe(false)
})
it('rejects invalid Pixel249 before painter effects',()=>{
 const selected=structuredClone(brush);selected.version=249;selected.behavior!.rendering!.blendMode='softLightIFS';const f=fixture(0,selected)
 expect(()=>f.paint([20])).toThrow('Invalid PixelSoftVariants249 scope');expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})

it.each([['pNormA',58],['pNormB',59]] as const)('routes Pixel247 %s through extended composite',async(mode,code)=>{
 const {isBrushLibrary}=await import('@grafetto/shared')
 const selected=structuredClone(brush);selected.id='imported-aaaaaaaaaaaaaaaa';selected.version=247;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode=mode
 const lib={schemaVersion:1,brushes:[{name:'parallel',source:'x.kpp',warnings:[],descriptor:selected}],assets:[],skipped:[]};expect(isBrushLibrary(lib)).toBe(true)
 const uniforms:{name:unknown;value:unknown}[]=[],sources:string[]=[]
 const gl=new Proxy({}, {get:(_t,key)=>{if(key==='getUniformLocation')return (_p:unknown,name:string)=>name;if(key==='uniform1f')return(name:unknown,value:unknown)=>uniforms.push({name,value});if(key==='shaderSource')return(_s:unknown,source:string)=>sources.push(source);if(key==='getShaderParameter'||key==='getProgramParameter')return()=>true;if(key==='getAttribLocation')return()=>0;if(key==='getExtension')return()=>null;if(String(key).startsWith('create'))return()=>({});return()=>{}}}) as WebGLRenderingContext
 const f=fixture(1,selected,gl);expect(()=>f.paint([20])).toThrow('Extended composite is not prepared');f.painter.prepareCompositeEffects();f.paint([20,24]);expect(uniforms.some(x=>x.name==='u_blend'&&x.value===code)).toBe(true);expect(sources.some(s=>s.includes('float brushPNorm('))).toBe(true);f.painter.destroy()
 selected.version=27;expect(isBrushLibrary(lib)).toBe(false)
})
it('rejects invalid Pixel247 before painter effects',()=>{
 const selected=structuredClone(brush);selected.version=247;selected.behavior!.rendering!.blendMode='pNormA';const f=fixture(0,selected)
 expect(()=>f.paint([20])).toThrow('Invalid PixelPNorm247 scope');expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})

it.each([['easyDodge',60],['easyBurn',61]] as const)('routes Pixel250 %s through extended composite',async(mode,code)=>{
 const {isBrushLibrary}=await import('@grafetto/shared')
 const selected=structuredClone(brush);selected.id='imported-aaaaaaaaaaaaaaaa';selected.version=250;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode=mode
 const lib={schemaVersion:1,brushes:[{name:'parallel',source:'x.kpp',warnings:[],descriptor:selected}],assets:[],skipped:[]};expect(isBrushLibrary(lib)).toBe(true)
 const uniforms:{name:unknown;value:unknown}[]=[],sources:string[]=[]
 const gl=new Proxy({}, {get:(_t,key)=>{if(key==='getUniformLocation')return (_p:unknown,name:string)=>name;if(key==='uniform1f')return(name:unknown,value:unknown)=>uniforms.push({name,value});if(key==='shaderSource')return(_s:unknown,source:string)=>sources.push(source);if(key==='getShaderParameter'||key==='getProgramParameter')return()=>true;if(key==='getAttribLocation')return()=>0;if(key==='getExtension')return()=>null;if(String(key).startsWith('create'))return()=>({});return()=>{}}}) as WebGLRenderingContext
 const f=fixture(1,selected,gl);expect(()=>f.paint([20])).toThrow('Extended composite is not prepared');f.painter.prepareCompositeEffects();f.paint([20,24]);expect(uniforms.some(x=>x.name==='u_blend'&&x.value===code)).toBe(true);expect(sources.some(s=>s.includes('float brushEasyDodge('))).toBe(true);f.painter.destroy()
 selected.version=27;expect(isBrushLibrary(lib)).toBe(false)
})
it('rejects invalid Pixel250 before painter effects',()=>{
 const selected=structuredClone(brush);selected.version=250;selected.behavior!.rendering!.blendMode='easyDodge';const f=fixture(0,selected)
 expect(()=>f.paint([20])).toThrow('Invalid PixelEasy250 scope');expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})

it.each([['hsyTint',86],['hsyLuminize',87],['hsyIncreaseSaturation',88],['hsyDecreaseSaturation',89],['hsyIncreaseLuminosity',90],['hsyDecreaseLuminosity',91]] as const)('routes Pixel254 %s through extended composite',async(mode,code)=>{
 const {isBrushLibrary}=await import('@grafetto/shared')
 const selected=structuredClone(brush);selected.id='imported-aaaaaaaaaaaaaaaa';selected.version=254;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode=mode
 const lib={schemaVersion:1,brushes:[{name:'parallel',source:'x.kpp',warnings:[],descriptor:selected}],assets:[],skipped:[]};expect(isBrushLibrary(lib)).toBe(true)
 const uniforms:{name:unknown;value:unknown}[]=[],sources:string[]=[]
 const gl=new Proxy({}, {get:(_t,key)=>{if(key==='getUniformLocation')return (_p:unknown,name:string)=>name;if(key==='uniform1f')return(name:unknown,value:unknown)=>uniforms.push({name,value});if(key==='shaderSource')return(_s:unknown,source:string)=>sources.push(source);if(key==='getShaderParameter'||key==='getProgramParameter')return()=>true;if(key==='getAttribLocation')return()=>0;if(key==='getExtension')return()=>null;if(String(key).startsWith('create'))return()=>({});return()=>{}}}) as WebGLRenderingContext
 const f=fixture(1,selected,gl);expect(()=>f.paint([20])).toThrow('Extended composite is not prepared');f.painter.prepareCompositeEffects();f.paint([20,24]);expect(uniforms.some(x=>x.name==='u_blend'&&x.value===code)).toBe(true);expect(sources.some(s=>s.includes('vec3 hsy254Blend('))).toBe(true);f.painter.destroy()
 selected.version=27;expect(isBrushLibrary(lib)).toBe(false)
})
it('rejects invalid Pixel254 before painter effects',()=>{
 const selected=structuredClone(brush);selected.version=254;selected.behavior!.rendering!.blendMode='hsyTint';const f=fixture(0,selected)
 expect(()=>f.paint([20])).toThrow('Invalid PixelHsy254 scope');expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})

it.each([['hslColor',78],['hslHue',79],['hslSaturation',80],['hslIncreaseSaturation',81],['hslDecreaseSaturation',82],['hslLightness',83],['hslIncreaseLightness',84],['hslDecreaseLightness',85]] as const)('routes Pixel253 %s through extended composite',async(mode,code)=>{
 const {isBrushLibrary}=await import('@grafetto/shared')
 const selected=structuredClone(brush);selected.id='imported-aaaaaaaaaaaaaaaa';selected.version=253;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode=mode
 const lib={schemaVersion:1,brushes:[{name:'parallel',source:'x.kpp',warnings:[],descriptor:selected}],assets:[],skipped:[]};expect(isBrushLibrary(lib)).toBe(true)
 const uniforms:{name:unknown;value:unknown}[]=[],sources:string[]=[]
 const gl=new Proxy({}, {get:(_t,key)=>{if(key==='getUniformLocation')return (_p:unknown,name:string)=>name;if(key==='uniform1f')return(name:unknown,value:unknown)=>uniforms.push({name,value});if(key==='shaderSource')return(_s:unknown,source:string)=>sources.push(source);if(key==='getShaderParameter'||key==='getProgramParameter')return()=>true;if(key==='getAttribLocation')return()=>0;if(key==='getExtension')return()=>null;if(String(key).startsWith('create'))return()=>({});return()=>{}}}) as WebGLRenderingContext
 const f=fixture(1,selected,gl);expect(()=>f.paint([20])).toThrow('Extended composite is not prepared');f.painter.prepareCompositeEffects();f.paint([20,24]);expect(uniforms.some(x=>x.name==='u_blend'&&x.value===code)).toBe(true);expect(sources.some(s=>s.includes('vec3 hsl253Blend('))).toBe(true);f.painter.destroy()
 selected.version=27;expect(isBrushLibrary(lib)).toBe(false)
})
it('rejects invalid Pixel253 before painter effects',()=>{
 const selected=structuredClone(brush);selected.version=253;selected.behavior!.rendering!.blendMode='hslColor';const f=fixture(0,selected)
 expect(()=>f.paint([20])).toThrow('Invalid PixelHsl253 scope');expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})

it.each([['hsiColor',70],['hsiHue',71],['hsiSaturation',72],['hsiIncreaseSaturation',73],['hsiDecreaseSaturation',74],['hsiIntensity',75],['hsiIncreaseIntensity',76],['hsiDecreaseIntensity',77]] as const)('routes Pixel252 %s through extended composite',async(mode,code)=>{
 const {isBrushLibrary}=await import('@grafetto/shared')
 const selected=structuredClone(brush);selected.id='imported-aaaaaaaaaaaaaaaa';selected.version=252;selected.paperInteraction=0;selected.tip={kind:'procedural',hardness:1,aspect:1,rotation:'fixed',angle:0,profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};selected.behavior!.rendering!.blendMode=mode
 const lib={schemaVersion:1,brushes:[{name:'parallel',source:'x.kpp',warnings:[],descriptor:selected}],assets:[],skipped:[]};expect(isBrushLibrary(lib)).toBe(true)
 const uniforms:{name:unknown;value:unknown}[]=[],sources:string[]=[]
 const gl=new Proxy({}, {get:(_t,key)=>{if(key==='getUniformLocation')return (_p:unknown,name:string)=>name;if(key==='uniform1f')return(name:unknown,value:unknown)=>uniforms.push({name,value});if(key==='shaderSource')return(_s:unknown,source:string)=>sources.push(source);if(key==='getShaderParameter'||key==='getProgramParameter')return()=>true;if(key==='getAttribLocation')return()=>0;if(key==='getExtension')return()=>null;if(String(key).startsWith('create'))return()=>({});return()=>{}}}) as WebGLRenderingContext
 const f=fixture(1,selected,gl);expect(()=>f.paint([20])).toThrow('Extended composite is not prepared');f.painter.prepareCompositeEffects();f.paint([20,24]);expect(uniforms.some(x=>x.name==='u_blend'&&x.value===code)).toBe(true);expect(sources.some(s=>s.includes('vec3 hsi252Blend('))).toBe(true);f.painter.destroy()
 selected.version=27;expect(isBrushLibrary(lib)).toBe(false)
})
it('rejects invalid Pixel252 before painter effects',()=>{
 const selected=structuredClone(brush);selected.version=252;selected.behavior!.rendering!.blendMode='hsiColor';const f=fixture(0,selected)
 expect(()=>f.paint([20])).toThrow('Invalid PixelHsi252 scope');expect(f.scratch.brushBehavior).toBeUndefined();f.painter.destroy()
})

it.each([
  ['pixelDestinationIn', 'directOver'],
  ['pixelDestinationAtop', 'alphaDarken'],
] as const)('includes transparent procedural pixels in %s with %s', (mode, accumulation) => {
  const descriptor = structuredClone(brush)
  descriptor.version = 248
  descriptor.paperInteraction = 0
  descriptor.tip = {
    kind: 'procedural', hardness: 1, aspect: 1, rotation: 'fixed', angle: 0,
    profile: {kind: 'standard', shape: 'ellipse', horizontalFade: 1, verticalFade: 1, antialias: false},
  }
  descriptor.behavior!.rendering!.blendMode = mode
  descriptor.behavior!.rendering!.accumulation = accumulation
  const f = fixture(1, descriptor)
  f.painter.prepareCompositeEffects()
  try {
    f.paint([6])
    if (accumulation === 'alphaDarken') {
      expect(f.requested).toContainEqual({minX: -64, minY: 0, maxX: 0, maxY: 64})
    } else {
      expect(f.requested).toContainEqual({minX: -2, minY: 12, maxX: 14, maxY: 28})
    }
  } finally {
    f.painter.destroy()
  }
})
