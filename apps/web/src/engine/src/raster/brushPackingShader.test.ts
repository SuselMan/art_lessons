// Compiler fingerprints refreshed after shared procedural/texture shader integration.
import { createHash } from 'node:crypto'
import { expect, it } from 'vitest'
import { WET_TRANSFER_FRAG } from './wetMixShaders'
import { BRUSH_STAMP_FRAG } from './brushBehaviorShaders'

const hash=(source:string)=>createHash('sha256').update(source).digest('hex')

it('keeps the unsupported-material wet program pinned after native grayscale interpolation',()=>{
  // The assembled fragment includes the integer image interpolation from 3178dceab.
  expect(hash(WET_TRANSFER_FRAG)).toBe('ed49a20769986c6339b0023f4c81a9512c524990d7512dd223d7732fb74f3fcc')
  expect(WET_TRANSFER_FRAG).not.toContain('u_tipPacking')
})
it('pins the opt-in Gaussian stamp source independently of the wet source',()=>{
  // New source legitimately adds Gaussian dispatch; GPU equivalence is a separate gate.
  expect(hash(BRUSH_STAMP_FRAG)).toBe('fe227f9db7f68ec22f3adb01ac54bd7dc0bbf1efe6f440e15683d5a15e61c0cc')
})
