const linearSrgb = Float64Array.from({length: 256}, (_, byte) => {
  const value = byte / 255
  return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
})

function labAxis(value: number) {
  return value > 216 / 24389 ? Math.cbrt(value) : (841 / 108) * value + 4 / 29
}

function rgbToLab(red: number, green: number, blue: number, lab: Float64Array) {
  const r = linearSrgb[red], g = linearSrgb[green], b = linearSrgb[blue]
  const x = labAxis((.4360747*r + .3850649*g + .1430804*b) / .96422)
  const y = labAxis(.2225045*r + .7168786*g + .0606169*b)
  const z = labAxis((.0139322*r + .0971045*g + .7141733*b) / .82521)
  lab[0] = 116*y - 16
  lab[1] = 500*(x-y)
  lab[2] = 200*(y-z)
}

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
