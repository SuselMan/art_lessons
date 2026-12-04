const roundFloat = Math.fround

function waveletPass(values: Float32Array, scratch: Float32Array, side: number, half: number, inverse: boolean) {
  const scale = inverse ? .25*Math.SQRT2 : Math.SQRT1_2
  for (let y = 0; y < half; y++) {
    for (let x = 0; x < half; x++) {
      const firstBand = y*side+x, secondBand = firstBand+half*side
      const firstPixel = 2*(y*side+x), secondPixel = firstPixel+side
      const a = values[inverse ? firstBand : firstPixel]
      const b = values[inverse ? firstBand+half : firstPixel+1]
      const c = values[inverse ? secondBand : secondPixel]
      const d = values[inverse ? secondBand+half : secondPixel+1]
      scratch[inverse ? firstPixel : firstBand] = roundFloat(roundFloat(roundFloat(a+b)+c)+d)*scale
      scratch[inverse ? firstPixel+1 : firstBand+half] = roundFloat(roundFloat(roundFloat(a-b)+c)-d)*scale
      scratch[inverse ? secondPixel : secondBand] = roundFloat(roundFloat(roundFloat(a+b)-c)-d)*scale
      scratch[inverse ? secondPixel+1 : secondBand+half] = roundFloat(roundFloat(roundFloat(a-b)-c)+d)*scale
    }
  }
  for (let y = 0; y < 2*half; y++) {
    const row = y*side
    values.set(scratch.subarray(row,row+2*half),row)
  }
}

export function reduceWaveletNoise(threshold: number, source: Uint8Array, output: Uint8Array,
  width: number, height: number, side: number, originY: number) {
  // Krita's float-representation loops begin at rect.y() and stop at
  // rect.height(). Clip negative origins to the allocated input and output.
  const rows = Math.max(0, height-Math.max(0, originY))
  if (!rows) return
  const values = new Float32Array(side*side), scratch = new Float32Array(side*side)
  const cutoff = roundFloat(threshold)
  for (let channel = 0; channel < 3; channel++) {
    values.fill(0)
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < width; x++) {
        const offset = 4*((side-1-y)*side+x), alpha = source[offset+3]
        values[y*side+x] = alpha ? Math.round(source[offset+channel]*255/alpha) : 0
      }
    }
    for (let half = side/2; half >= 1; half /= 2) waveletPass(values,scratch,side,half,false)
    for (let i = 1; i < values.length; i++) {
      const value = values[i]
      values[i] = value > cutoff ? value-cutoff : value < -cutoff ? value+cutoff : 0
    }
    for (let half = 1; half < side; half *= 2) waveletPass(values,scratch,side,half,true)
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < width; x++) {
        const value = values[y*side+x]
        const byte = (value < 0 ? -Math.round(-value) : Math.round(value)) & 255
        const offset = 4*((side-1-y)*side+x)
        output[offset+channel] = Math.round(byte*source[offset+3]/255)
      }
    }
  }
}
