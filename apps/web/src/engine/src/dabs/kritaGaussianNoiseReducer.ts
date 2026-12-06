import {rgbToLab} from './kritaLabColor'

export function noiseReducer(window: number, threshold: number, side: number, source: Uint8Array, output: Uint8Array) {
  const kernel: {offset: number; weight: number}[] = []
  let total = 0
  if (window === 0 || threshold === 255) return (_dst: number) => {}
  const scale = 2 / (2*window + 1), fade = scale / window
  for (let y = -window; y <= window; y++) {
    for (let x = -window; x <= window; x++) {
      const radius = (x*scale)**2 + (y*scale)**2
      if (radius > 1) continue
      const edge = ((Math.abs(x)+1)*fade)**2 + ((Math.abs(y)+1)*fade)**2
      const weight = edge < 1 ? 255 : 255 - Math.trunc(255*radius*(edge-1)/(edge-radius))
      if (weight === 0) continue
      kernel.push({offset: 4*(x-y*side), weight})
      total += weight
    }
  }

  const original = new Float64Array(3), blurred = new Float64Array(3)
  return (dst: number) => {
    let red = 0, green = 0, blue = 0, alpha = 0
    for (const {offset, weight} of kernel) {
      const index = dst + offset
      red += weight*source[index]
      green += weight*source[index+1]
      blue += weight*source[index+2]
      alpha += weight*source[index+3]
    }
    const a = Math.round(alpha/total), oldA = source[dst+3]
    if (!a && !oldA) return
    const r = alpha ? Math.round(red*255/alpha) : 0
    const g = alpha ? Math.round(green*255/alpha) : 0
    const b = alpha ? Math.round(blue*255/alpha) : 0
    if (a && oldA) {
      rgbToLab(r, g, b, blurred)
      rgbToLab(Math.round(source[dst]*255/oldA), Math.round(source[dst+1]*255/oldA),
        Math.round(source[dst+2]*255/oldA), original)
      // Krita truncates the Euclidean Lab difference to a byte before comparing.
      const distance = Math.hypot(original[0]-blurred[0], original[1]-blurred[1], original[2]-blurred[2])
      if (distance < threshold + 1) return
    }
    output[dst] = Math.round(r*a/255)
    output[dst+1] = Math.round(g*a/255)
    output[dst+2] = Math.round(b*a/255)
    output[dst+3] = a
  }
}
