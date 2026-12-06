import type {KritaSpatialFilter} from '@grafetto/shared'

const ORTHOGONAL = 256
const INFINITY = 0xffffff

export function propagateColors(config: Extract<KritaSpatialFilter, {kind: 'propagateColors'}>,
  pixels: Uint8Array, width: number, height: number, side: number, topLeft: number) {
  // Preserve mode changes only RGB behind zero alpha. The target stores premultiplied bytes.
  if (!config.expandAlpha) return
  const diagonal = config.metric === 'chessboard' ? 256 : config.metric === 'cityBlock' ? 512 : 362
  const limit = config.bounded ? Math.round(config.amount*256) : INFINITY
  const distance = new Uint32Array(width*height).fill(INFINITY)
  const offset = (x: number, y: number) => topLeft + 4*(x-y*side)
  let bestDistance = INFINITY
  let bestOffset = 0

  function consider(x: number, y: number, step: number) {
    const candidate = distance[y*width+x] + step
    if (candidate > bestDistance || candidate > limit) return
    bestDistance = candidate
    bestOffset = offset(x,y)
  }

  for (const direction of [1,-1]) {
    const firstX = direction === 1 ? 0 : width-1, firstY = direction === 1 ? 0 : height-1
    for (let row = 0; row < height; row++) {
      const y = firstY + direction*row, previousY = y-direction
      for (let col = 0; col < width; col++) {
        const x = firstX + direction*col, previousX = x-direction
        const index = y*width+x, dst = offset(x,y)
        if (direction === 1 && pixels[dst+3]) {
          distance[index] = 0
          const scale = 255/pixels[dst+3]
          for (let c = 0; c < 3; c++) pixels[dst+c] = Math.round(pixels[dst+c]*scale)
          pixels[dst+3] = 255
        }
        if (distance[index] === 0) continue
        bestDistance = INFINITY
        // Krita resolves equal candidate distances in favor of the last neighbor.
        if (row && col) consider(previousX,previousY,diagonal)
        if (direction === 1 && col === width-1 && col) consider(previousX,y,ORTHOGONAL)
        if (row) consider(x,previousY,ORTHOGONAL)
        if (row && col+1 < width) consider(x+direction,previousY,diagonal)
        if (col && (direction === -1 || col !== width-1)) consider(previousX,y,ORTHOGONAL)
        if (bestDistance >= distance[index]) continue
        distance[index] = bestDistance
        pixels.copyWithin(dst,bestOffset,bestOffset+4)
      }
    }
  }
}
