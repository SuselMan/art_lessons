// (#300) How far the paper's height map pushes its base colour, as an
// absolute amount — deliberately NOT scaled by the colour itself.
//
// Two earlier shapes both failed, in opposite directions:
//
//   colour * (1 - r + r*h)   — proportional to brightness. Fine on white,
//                              weak on dark, exactly zero on black.
//   colour + r*signed*headroom — scaled by the room left in the direction
//                              it's heading. Better, but the height
//                              distribution leans to one side, so the
//                              dominant direction got the big headroom on
//                              light paper (too strong) and the crushed one
//                              on dark paper (invisible). Same number,
//                              opposite failure at each end.
//
// A fixed absolute swing is the only shape that reads the same on any paper
// colour, which is the actual requirement. The midpoint is clamped away from
// the ends so the full swing always fits: on near-black paper the texture
// sits just above black rather than half-clipped into it.
//
// Also what the paper picker paints its miniatures with (PaperPreview), so a
// card cannot drift from the canvas — which is why it lives here, reachable
// through engine/paper.ts, rather than in shaders.ts (#663). Its own file and
// not paperConstants.ts: that one keys the CI paper-bake cache, and the tone
// is a render-time choice the bake never sees.
export const PAPER_TONE_AMPLITUDE = 0.035

// Average only height, never graphite catch. Bilinear REPEAT sampling of
// these block centres estimates the scan's local brightness without moving
// any grain. Reuse the paper uploader's LA layout (32 KiB at 2048²).
export function paperMeanBytes(bytes: Uint8Array): Uint8Array {
  const size = Math.sqrt(bytes.length / 2)
  const block = 16
  if (size < block) return new Uint8Array([128, 255]) // placeholder or flat
  const side = size / block
  const mean = new Uint8Array(side * side * 2)
  for (let y = 0; y < size; y += block) {
    for (let x = 0; x < size; x += block) {
      let sum = 0, squares = 0
      for (let row = y; row < y + block; row++) {
        const start = (row * size + x) * 2
        for (let i = start; i < start + block * 2; i += 2) {
          const height = bytes[i]
          sum += height
          squares += height * height
        }
      }
      const index = 2 * ((y / block) * side + x / block)
      const average = sum / (block * block)
      const deviation = Math.sqrt(squares / (block * block) - average * average)
      // The scan edges also have much stronger contrast. Cap it at the
      // typical block deviation (44–46 across the three bakes), never
      // amplify a quiet block. Store the gain in the spare alpha channel.
      mean[index] = Math.round(average)
      mean[index + 1] = Math.round(255 * 45 / Math.max(45, deviation))
    }
  }
  return mean
}
