import {it,expect} from 'vitest'
import {hatchingStampFragment} from './brushHatchingShader'
import {createBrushStampFragment} from './brushBehaviorShaders'
import {brushTextureApplication} from '../dabs/brushTextureApplication'
import {installBrushPixels} from '../presets/importedBrushes'
import type {BrushDescriptor} from '@grafetto/shared'

/** Krita clips the hatch lines with the textured dab (a clip, never a pigment
 * effect), so the texture has to reach the coverage, not the colour. */
it('the Hatching texture multiplies the coverage after the dab alpha, never the pigment',()=>{
 const source=hatchingStampFragment(createBrushStampFragment(true,true,true))
 const textured=source.indexOf('shape=brushTextureAlpha(shape,')
 const hatched=source.indexOf('shape*=hatch;')
 expect(textured).toBeGreaterThan(-1)
 expect(hatched).toBeGreaterThan(-1)
 expect(textured).toBeLessThan(hatched)
 expect(source.indexOf('float amount = shape * v_opacity;')).toBeGreaterThan(hatched)
 expect(source).not.toMatch(/pigment\s*\*=\s*hatch/)
 expect(source).not.toMatch(/pigment\s*\*=\s*brushTexture/)
})

/** The texture stays anchored to the canvas: its phase is the world origin
 * reduced modulo the tile period, never the dab position. */
it('the Hatching texture samples the canvas, not the dab',()=>{
 const id='asset:'+'a'.repeat(64)
 installBrushPixels(id,new Uint8Array(64*64).fill(128))
 const texture={id,periodPx:8,strength:.5,application:{mode:'multiply' as const,soft:false},patternSize:{width:8,height:8}}
 const at=(originX:number,originY:number)=>brushTextureApplication(texture as BrushDescriptor['texture'],7,originX,originY)
 const a=at(100,200),b=at(108,208)
 expect(a.application[0]).toBe(1)
 expect(a.mapping[0]).toBe(8)
 expect(a.mapping[2]).toBeCloseTo(b.mapping[2],10)
 expect(a.mapping[3]).toBeCloseTo(b.mapping[3],10)
 expect(Math.abs(a.mapping[2])).toBeLessThanOrEqual(8)
 expect(Math.abs(a.mapping[3])).toBeLessThanOrEqual(8)
})
