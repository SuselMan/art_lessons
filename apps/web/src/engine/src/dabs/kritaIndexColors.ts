import type {KritaSpatialFilter} from '@grafetto/shared'
import {labToPremultipliedRgb, rgbToLab} from './kritaLabColor'

type IndexColors = Extract<KritaSpatialFilter, {kind: 'indexColors'}>

export function indexColors(filter: IndexColors, source: Uint8Array, output: Uint8Array, width: number, height: number, side: number) {
  if (!filter.palette.length) return
  const lab = new Float64Array(3)
  const [lightnessWeight, aWeight, bWeight] = filter.weights.map(Math.fround)
  const step = filter.alphaSteps ? Math.floor(65535 / filter.alphaSteps) : 0
  const halfStep = Math.floor(step / 2)
  const nearest = new Map<number, IndexColors['palette'][number]>()
  const straight = (channel: number, alpha: number) => alpha ? Math.min(255, Math.round(255*channel/alpha)) : 0
  for (let y = side-height; y < side; y++) {
    for (let x = 0; x < width; x++) {
      const offset = 4*(y*side+x)
      const alpha = source[offset+3]
      if (!alpha) continue
      const r = straight(source[offset],alpha)
      const g = straight(source[offset+1],alpha)
      const b = straight(source[offset+2],alpha)
      const key = r*65536 + g*256 + b
      let color = nearest.get(key)
      if (!color) {
        rgbToLab(r,g,b,lab)
        const L = Math.round(lab[0]*65535/100)
        const A = Math.round((lab[1]+128)*257)
        const B = Math.round((lab[2]+128)*257)
        let best = 0
        color = filter.palette[0]
        for (const candidate of filter.palette) {
          const dl = Math.fround(Math.abs(candidate[0]-L)/65535*lightnessWeight)
          const da = Math.fround(Math.abs(candidate[1]-A)/65535*aWeight)
          const db = Math.fround(Math.abs(candidate[2]-B)/65535*bWeight)
          const dist = Math.fround(Math.fround(Math.fround(dl*dl)+Math.fround(da*da))+Math.fround(db*db))
          const similarity = Math.fround(1-Math.sqrt(dist))
          if (similarity > best) {
            color = candidate
            best = similarity
            if (best === 1) break
          }
        }
        if (nearest.size < 4096) nearest.set(key,color)
      }
      const alpha16 = alpha*257
      const remainder = step ? alpha16 % step : 0
      const quantized = (alpha16 + (remainder > halfStep ? step-remainder : -remainder)) & 65535
      const coverage = Math.round(quantized/257)
      output[offset+3] = coverage
      labToPremultipliedRgb(color[0]*100/65535,color[1]/257-128,color[2]/257-128,coverage,output,offset)
    }
  }
}
