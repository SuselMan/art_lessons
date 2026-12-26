import type { LayerBlendMode } from '@grafetto/shared'
import type { BlendMode } from 'ag-psd'

const psd: Partial<Record<LayerBlendMode, BlendMode>> = {
  normal: 'normal', darken: 'darken', multiply: 'multiply', colorBurn: 'color burn',
  linearBurn: 'linear burn', darkerColor: 'darker color', lighten: 'lighten',
  screen: 'screen', colorDodge: 'color dodge', add: 'linear dodge', lighterColor: 'lighter color',
  overlay: 'overlay', softLightPhotoshop: 'soft light', hardLight: 'hard light',
  vividLight: 'vivid light', linearLight: 'linear light', pinLight: 'pin light',
  hardMixPhotoshop: 'hard mix', difference: 'difference', exclusion: 'exclusion',
  subtract: 'subtract', divide: 'divide', hue: 'hue', saturation: 'saturation',
  color: 'color', luminosity: 'luminosity', softLight: 'soft light', hardMix: 'hard mix',
}
export function toPsdMode(mode: LayerBlendMode = 'normal') {
  return psd[mode] ?? 'normal'
}
export function fromPsdMode(mode?: BlendMode) {
  return (Object.keys(psd) as LayerBlendMode[]).find(key => psd[key] === mode)
}

const ora: Partial<Record<BlendMode, string>> = {
  darken: 'darken', multiply: 'multiply', 'color burn': 'color-burn', lighten: 'lighten',
  screen: 'screen', 'color dodge': 'color-dodge', 'linear dodge': 'plus', overlay: 'overlay',
  'soft light': 'soft-light', 'hard light': 'hard-light', difference: 'difference',
  exclusion: 'exclusion', hue: 'hsl-hue', saturation: 'hsl-saturation', color: 'hsl-color',
  luminosity: 'hsl-luminosity',
}
export function toOraMode(mode: BlendMode = 'normal') {
  return 'svg:' + (ora[mode] ?? 'src-over')
}
