import { describe, expect, it } from 'vitest'
import { nativePaperPreset } from './nativePaper'
import { presetForTool } from './resolvePreset'
import { graphitePresetToken, PENCIL_GRADES, PENCIL_PRESETS } from './pencilPresets'
import { charcoalNibFromPreset, charcoalPresetFor } from './charcoalPresets'

describe('native Flat deposit profile (#857)', () => {
  it('leaves old recorded strokes unchanged and marks only new native Flat presets', () => {
    expect(presetForTool('pencil', '6B').nativeFinePaper).toBeUndefined()
    expect(presetForTool('pencil', nativePaperPreset('pencil', 'flat', '6B')))
      .toEqual({ ...presetForTool('pencil', '6B'), nativeFinePaper: true })
    expect(nativePaperPreset('digitalBrush', 'flat', 'brush:imported-example@1')).toBe('brush:imported-example@1')
    expect(nativePaperPreset('pencil', 'fine', '6B')).toBe('6B')
  })
  it('preserves charcoal material and nib through the profile prefix', () => {
    const preset = nativePaperPreset('charcoal', 'flat', 'compressed:chisel')
    expect(charcoalPresetFor(preset)).toEqual(charcoalPresetFor('compressed:chisel'))
    expect(charcoalNibFromPreset(preset)).toBe('chisel')
    expect(nativePaperPreset('charcoal', 'flat', preset)).toBe(preset)
  })
})

describe('Graphite grade revision (#982)', () => {
  it('resolves tuned grades in order and preserves both old paper profiles', () => {
    const grades = PENCIL_GRADES.map(grade => {
      const token = graphitePresetToken(grade)
      const tuned = presetForTool('pencil', token)
      const legacy = presetForTool('pencil', grade)
      expect(legacy).toEqual(PENCIL_PRESETS[grade])
      expect(presetForTool('pencil', nativePaperPreset('pencil', 'flat', grade)))
        .toEqual({ ...legacy, nativeFinePaper: true })
      expect(presetForTool('pencil', nativePaperPreset('pencil', 'flat', token)))
        .toEqual({ ...tuned, nativeFinePaper: true })
      return tuned
    })
    for (let index = 1; index < grades.length; index++) {
      expect(grades[index].hardness).toBeLessThan(grades[index - 1].hardness)
      expect(grades[index].opacity).toBeGreaterThan(grades[index - 1].opacity)
      expect(grades[index].sizeMultiplier).toBeGreaterThan(grades[index - 1].sizeMultiplier)
    }
    expect(grades.at(-1)?.sizeMultiplier).toBeGreaterThan(1.18 * PENCIL_PRESETS['6B'].sizeMultiplier)
    expect(presetForTool('pencil', graphitePresetToken('HB')).sizeMultiplier).toBe(1)
  })
})
