import {it,expect,vi} from 'vitest'
import {filter147} from '../../../../packages/shared/src/filterSmudge147.testFixture'
import {copyBrushSourceContext,brushSourceKey,createBrushSourceNonce,hasValidBrushSourceContext,isBrushLibrary} from '@grafetto/shared'
import {installBrushLibrary} from './brushLibrary'
import {createTestEngine,paperReady,pointerSample} from './testing/engineTestUtils'

it('captures a fresh clone offset on each gesture only for Reset213',async()=>{
 const {engine}=createTestEngine()
 try{
  await paperReady(engine);engine.initLayer('ink');engine.setActiveLayer('ink');engine.setTool('digitalBrush')
  for(const reset of [false,true]){
   const b=filter147();delete b.filter;delete b.mixer;b.id=reset?'imported-213213213213213213213213':'imported-054054054054054054054054';b.version=reset?213:54;b.model='stamp';b.clone={version:1,moveSourcePoint:true,...(reset?{resetSourcePoint:true as const}:{})}
   const library={schemaVersion:1 as const,assets:[],skipped:[],brushes:[{name:'Clone',source:'own',warnings:[],descriptor:b}]};expect(isBrushLibrary(library)).toBe(true);installBrushLibrary(library);engine.setPencil(`brush:${b.id}@${b.version}`);engine['_cloneSource']={x:3,y:4};engine['_cloneOffset']=undefined
   if(!reset){
    expect(()=>engine['_captureAuthorStart'](pointerSample(2e7,0),0)).toThrow('Invalid brush source context')
    expect(engine['_cloneOffset']).toBeUndefined()
   }
   const a=engine['_captureAuthorStart'](pointerSample(10,20),0)!.brushSource!,key=brushSourceKey(a)
   const z=engine['_captureAuthorStart'](pointerSample(20,30),1)!.brushSource!
   expect(a.clone).toEqual({x:3,y:4,offsetX:-7,offsetY:-16});expect(z.clone).toEqual({x:3,y:4,offsetX:reset?-17:-7,offsetY:reset?-26:-16})
   expect(brushSourceKey(copyBrushSourceContext(JSON.parse(JSON.stringify(a))))).toBe(key);expect(Object.isFrozen(a.clone)).toBe(true)
   const wire=JSON.parse(JSON.stringify({tool:'digitalBrush',strokeId:createBrushSourceNonce('clone_012345',a),brushSource:a}));expect(hasValidBrushSourceContext(wire)).toBe(true);expect(wire.brushSource.clone).toEqual(a.clone);wire.brushSource.clone.offsetX+=1;expect(hasValidBrushSourceContext(wire)).toBe(false)
  }
 }finally{engine.destroy()}
})

it('uses the snapped BEGIN and leaves the previous legacy offset intact across brush switches',async()=>{
 const {engine}=createTestEngine()
 try{
  await paperReady(engine);engine.initLayer('ink');engine.setActiveLayer('ink');engine.setTool('digitalBrush');engine.setRuler({a:{x:0,y:20},b:{x:60,y:20}})
  const make=(reset:boolean)=>{const b=filter147();delete b.filter;delete b.mixer;b.id=reset?'imported-213213213213213213213214':'imported-054054054054054054054055';b.version=reset?213:54;b.model='stamp';b.clone={version:1,moveSourcePoint:true,...(reset?{resetSourcePoint:true as const}:{})};installBrushLibrary({schemaVersion:1,assets:[],skipped:[],brushes:[{name:'Clone',source:'own',warnings:[],descriptor:b}]});return `brush:${b.id}@${b.version}`}
  const old=make(false),reset=make(true),start=vi.spyOn(engine as any,'_executeAuthorStart').mockImplementation(()=>{});engine['_cloneSource']={x:3,y:4};engine.setPencil(old)
  engine['_onStart'](pointerSample(10,11));expect(start.mock.calls[0][1].brushSource.clone).toEqual({x:3,y:4,offsetX:-7,offsetY:-16})
  engine.setPencil(reset);engine['_onStart'](pointerSample(30,12));const [input,snapshot]=start.mock.calls[1];expect(input.x).toBe(30);expect(input.y).toBe(20);expect(snapshot.brushSource.clone).toEqual({x:3,y:4,offsetX:-27,offsetY:-16});expect(input.x+snapshot.brushSource.clone.offsetX).toBe(3);expect(input.y+snapshot.brushSource.clone.offsetY).toBe(4)
  engine.setPencil(old);engine['_onStart'](pointerSample(40,13));expect(start.mock.calls[2][1].brushSource.clone).toEqual({x:3,y:4,offsetX:-7,offsetY:-16})
 }finally{engine.destroy()}
})
it('captures a fresh offset on each textured Reset220 gesture',async()=>{
 const {engine}=createTestEngine()
 try{
  await paperReady(engine);engine.initLayer('ink');engine.setActiveLayer('ink');engine.setTool('digitalBrush')
  const b=filter147(),id=`asset:${'e'.repeat(64)}` as const;delete b.filter;delete b.mixer;b.id='imported-220220220220220220220220';b.version=220;b.model='stamp';b.clone={version:1,moveSourcePoint:true,resetSourcePoint:true};b.texture={id,strength:.7,periodPx:8,patternSize:{width:8,height:8},application:{mode:'multiply',soft:false}}
  const library={schemaVersion:1 as const,assets:[{id,size:8,file:`${'e'.repeat(64)}.bin`}],skipped:[],brushes:[{name:'Textured reset',source:'own',warnings:[],descriptor:b}]};expect(isBrushLibrary(library)).toBe(true);installBrushLibrary(library);engine.setPencil(`brush:${b.id}@220`);engine['_cloneSource']={x:3,y:4};engine['_cloneOffset']=undefined
  const a=engine['_captureAuthorStart'](pointerSample(10,20),0)!.brushSource!,z=engine['_captureAuthorStart'](pointerSample(20,30),1)!.brushSource!
  expect(a.clone).toEqual({x:3,y:4,offsetX:-7,offsetY:-16});expect(z.clone).toEqual({x:3,y:4,offsetX:-17,offsetY:-26});expect(hasValidBrushSourceContext({tool:'digitalBrush',strokeId:createBrushSourceNonce('clone_012345',a),brushSource:a})).toBe(true)
 }finally{engine.destroy()}
})

it('uses the saved preset offset before picking, then keeps the selected offset for later gestures',async()=>{
 const {engine}=createTestEngine()
 try{
  await paperReady(engine);engine.initLayer('ink');engine.setActiveLayer('ink');engine.setTool('digitalBrush')
  const b=filter147();delete b.filter;delete b.mixer
  b.id='imported-054054054054054054054056';b.version=54;b.model='stamp'
  b.clone={version:1,moveSourcePoint:true};b.cloneSourceOrigin={offsetX:1.75,offsetY:-.25}
  installBrushLibrary({schemaVersion:1,assets:[],skipped:[],brushes:[{name:'Clone',source:'own',warnings:[],descriptor:b}]})
  engine.setPencil(`brush:${b.id}@54`)
  const capture=(x:number,y:number)=>engine['_captureAuthorStart'](pointerSample(x,y),0)!.brushSource!.clone
  expect(capture(10,20)).toEqual({x:0,y:0,offsetX:-1.75,offsetY:.25})
  engine.requestCloneSourcePick();engine['_onStart'](pointerSample(3,4))
  expect(capture(10,20)).toEqual({x:3,y:4,offsetX:-7,offsetY:-16})
  expect(capture(20,30)).toEqual({x:3,y:4,offsetX:-7,offsetY:-16})
 }finally{engine.destroy()}
})

it('records the picked Clone layer across layer changes and keeps it when repicking with the modifier',async()=>{
 const {engine}=createTestEngine()
 try{
  await paperReady(engine)
  engine.initLayer('source');engine.initLayer('destination')
  engine.setActiveLayer('source');engine.setTool('digitalBrush')
  const brush=filter147();delete brush.filter;delete brush.mixer
  brush.id='imported-054054054054054054054057';brush.version=54;brush.model='stamp'
  brush.clone={version:1,moveSourcePoint:true}
  brush.cloneSourceOrigin={offsetX:0,offsetY:0,sourceLayerPolicy:'picked-layer-v1'}
  installBrushLibrary({schemaVersion:1,assets:[],skipped:[],brushes:[{name:'Clone layer',source:'own',warnings:[],descriptor:brush}]})
  engine.setPencil(`brush:${brush.id}@54`)
  engine.requestCloneSourcePick();engine['_onStart'](pointerSample(3,4))
  engine.setActiveLayer('destination')
  const original=engine['_captureAuthorStart'](pointerSample(10,20),0)!.brushSource!
  expect(original.projection).toEqual([{id:'source',opacity:1}])
  expect(hasValidBrushSourceContext({tool:'digitalBrush',strokeId:createBrushSourceNonce('clone_012345',original),brushSource:original})).toBe(true)
  engine.requestCloneSourcePick(true);engine['_onStart'](pointerSample(6,7))
  const repicked=engine['_captureAuthorStart'](pointerSample(10,20),1)!.brushSource!
  expect(repicked.projection).toEqual(original.projection)
  expect(repicked.clone).toEqual({x:6,y:7,offsetX:-4,offsetY:-13})
  engine.requestCloneSourcePick();engine['_onStart'](pointerSample(8,9))
  expect(engine['_captureAuthorStart'](pointerSample(10,20),2)!.brushSource!.projection).toBeUndefined()
 }finally{engine.destroy()}
})
