import{it,expect,vi}from'vitest'
import{PencilEngine}from'./index'
it('marks the active layer unsettled before scheduling replay after the input can be logged',async()=>{
 const target={},rebuild=vi.fn(),host={_layers:new Map([['L',target]]),_rebuildJobs:new Map(),_unsettledLayers:new Set<string>(),_curveWashRecoveryTargets:new WeakSet(),_destroyed:false,_rebuildLayerOrDefer:rebuild,_rebuildLostWash:PencilEngine.prototype['_rebuildLostWash']}
 expect(Reflect.apply(PencilEngine.prototype['_recoverCurveWash'],host,[target,'rollback'])).toBe(true)
 expect(host._unsettledLayers.has('L')).toBe(true);expect(rebuild).not.toHaveBeenCalled();await Promise.resolve();expect(rebuild).toHaveBeenCalledWith('L')
})
it('restarts a sliced replay target and ignores detached targets',async()=>{
 const target={},job={fresh:target},rebuild=vi.fn(),host={_layers:new Map(),_rebuildJobs:new Map([['L',job]]),_unsettledLayers:new Set<string>(),_curveWashRecoveryTargets:new WeakSet(),_destroyed:false,_rebuildLayerOrDefer:rebuild,_rebuildLostWash:PencilEngine.prototype['_rebuildLostWash']}
 expect(Reflect.apply(PencilEngine.prototype['_recoverCurveWash'],host,[{},'rollback'])).toBe(false)
 expect(Reflect.apply(PencilEngine.prototype['_recoverCurveWash'],host,[target,'rollback'])).toBe(true);expect(host._unsettledLayers.has('L')).toBe(true);await Promise.resolve();expect(rebuild).toHaveBeenCalledWith('L')
})

it('parks a replay job when the shared working-set budget is busy',()=>{
 const target={},job={fresh:target},host={_layers:new Map(),_rebuildJobs:new Map([['L',job]]),_unsettledLayers:new Set<string>(),_curveWashRecoveryTargets:new WeakSet(),_destroyed:false,_rebuildLayerOrDefer:vi.fn(),_rebuildLostWash:PencilEngine.prototype['_rebuildLostWash']}
 expect(()=>Reflect.apply(PencilEngine.prototype['_recoverCurveWash'],host,[target,'resource'])).toThrow()
})
