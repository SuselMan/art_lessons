import { expect, it } from 'vitest'
import { fromPsdMode, toOraMode, toPsdMode } from './fileBlend'

it('translates named blend operations between file formats', () => {
  for (const mode of ['multiply', 'linearBurn', 'hardMixPhotoshop', 'softLightPhotoshop', 'add', 'colorDodge'] as const) {
    expect(fromPsdMode(toPsdMode(mode))).toBe(mode)
  }
  expect(toOraMode(toPsdMode('add'))).toBe('svg:plus')
  expect(toOraMode(toPsdMode('colorBurn'))).toBe('svg:color-burn')
  expect(toOraMode(toPsdMode('hue'))).toBe('svg:hsl-hue')
  expect(toOraMode(toPsdMode('gammaDark'))).toBe('svg:src-over')
  expect(toPsdMode('modulo')).toBe('normal')
})
