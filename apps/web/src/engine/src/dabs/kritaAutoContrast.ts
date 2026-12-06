import {labToPremultipliedRgb, rgbToLab} from './kritaLabColor'

export function autoContrast(source: Uint8Array, output: Uint8Array, width: number, height: number, side: number) {
  const bins = new Uint32Array(256)
  const lab = new Float64Array(3)
  const firstRow = side - height
  let count = 0

  function readLab(offset: number) {
    const scale = 255/source[offset+3]
    rgbToLab(Math.round(source[offset]*scale), Math.round(source[offset+1]*scale),
      Math.round(source[offset+2]*scale), lab)
  }

  for (let y = firstRow; y < side; y++) {
    for (let x = 0; x < width; x++) {
      const offset = 4*(y*side+x)
      if (!source[offset+3]) continue
      readLab(offset)
      bins[Math.round(Math.max(0, Math.min(255, lab[0]*2.55)))]++
      count++
    }
  }
  if (!count) return

  const clippedCount = Math.trunc(.005*count)
  let min = 0, max = 255
  for (let accumulated = bins[min]; accumulated <= clippedCount; accumulated += bins[++min]) {}
  for (let accumulated = bins[max]; accumulated <= clippedCount; accumulated += bins[--max]) {}

  const transfer = Uint16Array.from({length: 256}, (_, bin) => {
    // Krita initializes a constant image's transfer to white, except for its
    // uninitialized final entry. Use the same white value for that entry.
    if (bin >= max || max === min) return 65535
    return bin <= min ? 0 : Math.trunc(65535*(bin-min)/(max-min))
  })
  for (let y = firstRow; y < side; y++) {
    for (let x = 0; x < width; x++) {
      const offset = 4*(y*side+x), alpha = source[offset+3]
      if (!alpha) continue
      readLab(offset)
      const bin = Math.max(0, Math.min(255, lab[0]*2.55))
      const low = Math.floor(bin), high = Math.min(255, low+1)
      const lightness = (transfer[low] + (bin-low)*(transfer[high]-transfer[low]))*100/65535
      labToPremultipliedRgb(lightness, lab[1], lab[2], alpha, output, offset)
    }
  }
}
