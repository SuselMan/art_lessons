import { describe, expect, it } from 'vitest'
import { validLayerText, type LayerText } from '@grafetto/shared'
import { faceName, fontFaces } from './textFonts'

const legacy = { value: 'مرحبا 123!\nПривет', color: '#202020', size: 20, x: 10, y: 30 }

describe('layer typography', () => {
  it('accepts old documents and styled paragraphs', () => {
    expect(validLayerText(legacy)).toBe(true)
    expect(validLayerText({ ...legacy, direction: 'auto', align: 'right', lineHeight: 140,
      tracking: -0.5, underline: true, strike: false, kerning: false, face: '700i' })).toBe(true)
  })
  it.each([{ direction: 'bad' }, { align: 'justify' }, { lineHeight: 0 }, { tracking: NaN },
    { tracking: Infinity }, { face: 'url(file)' }, { strike: 'false' }, { kerning: 0 }])('rejects %o', invalid => {
    expect(validLayerText({ ...legacy, ...invalid } as LayerText)).toBe(false)
  })
  it('limits styles to real faces', () => {
    expect(fontFaces('Caveat')).not.toContain('400i')
    expect(fontFaces('google:Noto Sans Arabic')).toContain('700')
    expect(fontFaces('PT Serif')).toContain('700i')
    expect(faceName('700i')).toBe('Bold Italic')
  })
})
