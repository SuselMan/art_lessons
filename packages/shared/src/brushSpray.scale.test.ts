import { describe, expect, it } from 'vitest'
import { isBrushSpray } from './brushSpray.js'
import { spray133 } from './sprayWash133.testFixture.js'

describe('Krita Spray scale', () => {
  it('accepts both supported geometry revisions and rejects unknown revisions', () => {
    const spray = structuredClone(spray133().spray!)
    expect(isBrushSpray(spray)).toBe(true)
    spray.version = 2
    expect(isBrushSpray(spray)).toBe(true)
    expect(isBrushSpray({ ...spray, version: 3 })).toBe(false)
    expect(isBrushSpray({ ...spray, version: true })).toBe(false)
  })
  it('admits the native range and rejects larger values', () => {
    const spray = structuredClone(spray133().spray!)
    for (const scale of [4, 4.1, 10]) {
      spray.scale = scale
      expect(isBrushSpray(spray)).toBe(true)
    }
    spray.scale = 10.01
    expect(isBrushSpray(spray)).toBe(false)
  })
})
