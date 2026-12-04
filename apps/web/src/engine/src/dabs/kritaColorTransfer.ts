import type {KritaSpatialFilter} from '@grafetto/shared'
import {labToPremultipliedRgb, rgbToLab} from './kritaLabColor'

function labWord(value: number) {
  return Math.round(Math.max(0, Math.min(65535, value)))
}

export function transferColors(config: Extract<KritaSpatialFilter, {kind: 'colorTransfer'}>,
  source: Uint8Array, output: Uint8Array, width: number, height: number, side: number) {
  const sums = [0,0,0], squares = [0,0,0]
  const lab = new Float64Array(3)
  const firstRow = side-height
  function readWords(offset: number, alpha: number) {
    const scale = alpha ? 255/alpha : 0
    rgbToLab(Math.round(source[offset]*scale), Math.round(source[offset+1]*scale),
      Math.round(source[offset+2]*scale), lab)
    lab[0] = labWord(lab[0]*655.35)
    lab[1] = labWord((lab[1]+128)*257)
    lab[2] = labWord((lab[2]+128)*257)
  }

  for (let y = firstRow; y < side; y++) {
    for (let x = 0; x < width; x++) {
      const offset = 4*(y*side+x)
      readWords(offset, source[offset+3])
      for (let c = 0; c < 3; c++) {
        sums[c] += lab[c]
        squares[c] += lab[c]*lab[c]
      }
    }
  }

  const count = width*height
  const means = sums.map(sum => sum/count)
  const factors = means.map((mean,c) => {
    const variance = squares[c]/count - mean*mean
    const reference = Math.max(0, config.secondMoment[c]-config.mean[c]**2)
    return variance > 0 ? Math.sqrt(reference/variance) : 0
  })
  for (let y = firstRow; y < side; y++) {
    for (let x = 0; x < width; x++) {
      const offset = 4*(y*side+x), alpha = source[offset+3]
      if (!alpha) continue
      readWords(offset, alpha)
      for (let c = 0; c < 3; c++) {
        lab[c] = Math.trunc(Math.max(0, Math.min(65535,(lab[c]-means[c])*factors[c]+config.mean[c])))
      }
      labToPremultipliedRgb(lab[0]/655.35, lab[1]/257-128, lab[2]/257-128, alpha, output, offset)
    }
  }
}
