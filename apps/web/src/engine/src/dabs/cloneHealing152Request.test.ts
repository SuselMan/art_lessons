import{expect,it}from'vitest'
import{cloneSourceRound152,cloneSourceOffset152,nativeCloneSourceOffset,preciseCloneSourceOffset}from'./cloneHealing152Request'
it('accepts fractional source metadata and applies pinnedQt5 rounding to actual source point',()=>{expect([-.5,-1.5,.5,1.5].map(cloneSourceRound152)).toEqual([0,-1,1,2]);const rect={minX:-10,minY:-4,maxX:10,maxY:8},source={x:-.5,y:1.5,offsetX:.25,offsetY:-.5};expect(cloneSourceOffset152(rect,{x:0,y:0},source,true)).toEqual({x:0,y:0});expect(cloneSourceOffset152(rect,{x:2,y:3},source,false)).toEqual({x:-2,y:-1});expect(()=>cloneSourceRound152(Infinity)).toThrow()})

it('rounds the aligned source origin or the fixed source minus its hotspot before translation',()=>{
 const footprint={minX:-.5,minY:-1.75,maxX:1.7,maxY:1.25}
 const source={x:2.4,y:-.5,offsetX:-1.5,offsetY:.25}
 expect(nativeCloneSourceOffset(footprint,source,true)).toEqual({x:-1,y:0})
 expect(nativeCloneSourceOffset(footprint,source,false)).toEqual({x:2,y:0})
})

it('keeps the fixed source tied to the requested hotspot on a cache hit', () => {
 const cachedRect = { minX: 10, minY: -9 }
 const requestHotspot = { x: 8.5, y: 7 }
 const source = { x: 20, y: 5, offsetX: 2.5, offsetY: -.25 }
 expect(preciseCloneSourceOffset(cachedRect, requestHotspot, source, false)).toEqual({ x: 2, y: 7 })
 expect(preciseCloneSourceOffset(cachedRect, requestHotspot, source, true)).toEqual({ x: 3, y: 0 })
})
