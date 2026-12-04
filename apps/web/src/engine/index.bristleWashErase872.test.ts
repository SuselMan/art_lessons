import {expect,it,vi} from 'vitest'
import {isBrushLibrary,type BrushDescriptor} from '@grafetto/shared'
import {installBrushLibrary} from './brushLibrary'
import {createTestEngine,dab,fillStroke,makeLayerAdd,makeStroke,paperReady} from './testing/engineTestUtils'

// #872: Bristle Wash EraserMode as imported from synthetic KPP
// (scripts/brush-import/test_bristle_wash_erase872.py checks the same descriptors).
const D:Record<'wash'|'timer',BrushDescriptor>={"wash":{"id":"imported-000000000000000000872e10","version":281,"model":"stamp","category":"paint","tip":{"kind":"round","hardness":1,"aspect":1,"rotation":"fixed","angle":0},"paperInteraction":0,"spacing":0.2,"flow":1,"flowPer":"stamp","sizeByPressure":[[0,1],[1,1]],"flowByPressure":[[0,1],[1,1]],"opacityByPressure":[[0,1],[1,1]],"pressureSmoothingPx":0,"opacity":1,"behavior":{"version":2,"speedInput":{"version":1,"space":"view","maximum":30,"estimator":"grafettoEMA30ms"},"rendering":{"mode":"buildUp","blendMode":"normal","accumulation":"alphaDarken","wetEdges":0,"burntEdges":0,"burntEdgesMode":"multiply"},"erase":true},"bristle":{"version":1,"hairs":[[0.0,0.0,1.0]],"scale":2.0,"shear":0,"random":2.0,"mousePressure":false,"threshold":false,"connected":false,"antialias":true,"compositing":false,"geometryPolicy":"native-jitter-v1"}},"timer":{"id":"imported-000000000000000000872e11","version":195,"model":"stamp","category":"paint","tip":{"kind":"round","hardness":1,"aspect":1,"rotation":"fixed","angle":0},"paperInteraction":0,"spacing":0.2,"flow":1,"flowPer":"stamp","sizeByPressure":[[0,1],[1,1]],"flowByPressure":[[0,1],[1,1]],"opacityByPressure":[[0,1],[1,1]],"pressureSmoothingPx":0,"opacity":1,"behavior":{"version":2,"speedInput":{"version":1,"space":"view","maximum":30,"estimator":"grafettoEMA30ms"},"rendering":{"mode":"buildUp","blendMode":"normal","accumulation":"alphaDarken","wetEdges":0,"burntEdges":0,"burntEdgesMode":"multiply"},"erase":true,"timing":{"version":2,"rate":30.0,"hostRate":30.0,"ignoreDistanceSpacing":false,"updateSpacingBetweenDabs":false}},"bristle":{"version":1,"hairs":[[0.0,0.0,1.0]],"scale":2.0,"shear":0,"random":2.0,"mousePressure":false,"threshold":false,"connected":false,"antialias":true,"compositing":false,"geometryPolicy":"native-jitter-v1"}}}
const lib=(name:string,descriptor:BrushDescriptor)=>({schemaVersion:1 as const,brushes:[{name,source:'qa',warnings:[],descriptor}],assets:[],skipped:[]})

it('legacy Wash135/203 records cannot carry erase; extended records require erase true',()=>{
 for(const version of [135,203]){const d=structuredClone(D.wash);d.version=version;expect(isBrushLibrary(lib('legacy',d))).toBe(false)}
 const d=structuredClone(D.wash);d.behavior!.erase=false;expect(isBrushLibrary(lib('false',d))).toBe(false)
})

it.each(Object.keys(D) as (keyof typeof D)[])('Bristle %s eraser accumulates the request and merges with the eraser op',async name=>{
 const b=D[name],library=lib(name,b)
 expect(isBrushLibrary(library)).toBe(true);installBrushLibrary(library)
 const {engine}=createTestEngine({userId:'peer'},{width:64,height:64})
 try{
  await paperReady(engine);engine.appendOperation(makeLayerAdd('peer','ink'),'remote');engine.appendOperation(fillStroke('peer','ink',32,32,30),'remote')
  const behavior=engine['_brush']['behavior'] as unknown as {ctx:{gl:WebGL2RenderingContext};presentStrokeTile:(...a:unknown[])=>void;paintBristleWash:(...a:unknown[])=>void}
  const wash=vi.spyOn(behavior,'paintBristleWash'),tile=vi.spyOn(behavior,'presentStrokeTile'),uniform=vi.spyOn(behavior.ctx.gl,'uniform1f')
  const dabs=[14,20,26,32,38,44,50].map((x,i)=>dab(x,32,{size:10,sourceSize:10,sourceScale:1,sourceAngle:0,sourceTwist:180,sourceTangentialPressure:.5,sourceTime:i*33,generatorDiameter:10,generatorSourceScale:1,t:i}))
  engine.appendOperation(makeStroke('peer','ink',dabs,{tool:'digitalBrush',preset:`brush:${b.id}@${b.version}`,color:[1,0,0],strokeId:'bristleWashErase872',strokeEnd:true}),'remote')
  expect(wash).toHaveBeenCalled();expect(tile).toHaveBeenCalled()
  expect(uniform.mock.calls.some(([l,v])=>(l as {name?:string}|null)?.name==='u_erase'&&v===1)).toBe(true)
 }finally{engine.destroy()}
})
