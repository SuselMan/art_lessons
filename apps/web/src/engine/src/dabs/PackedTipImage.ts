import type { BrushTip } from '@grafetto/shared'

export type PackedTipImage = NonNullable<BrushTip['packedImage']>

export function packedTipTextureSize(image: PackedTipImage) {
  const edgeX = image.width < image.height ? 1 : 0
  const edgeY = image.height < image.width ? 1 : 0
  return { width: image.width + 2 * edgeX, height: image.height + 2 * edgeY, edgeX, edgeY }
}

/** Sampling outside the shorter axis reaches its transparent edge texel. */
export function packedTipBounds(image: PackedTipImage) {
  const { width, height, edgeX, edgeY } = packedTipTextureSize(image)
  const longest = Math.max(image.width, image.height)
  return {
    x: (edgeX + (image.width - longest) / 2) / width,
    y: (edgeY + (image.height - longest) / 2) / height,
    width: longest / width,
    height: longest / height,
  }
}

export function assertPackedTipPlane(image: PackedTipImage, length: number) {
  const { width, height } = image
  const area = width * height
  const side = Math.sqrt(length)
  if (![width, height].every(value => Number.isInteger(value) && value >= 1 && value <= 10000) ||
      !Number.isInteger(Math.log2(side)) || side > 2048 || area > length || area <= (side / 2) ** 2) {
    throw new Error('Packed tip dimensions differ from its pixel asset')
  }
}

export function packedTipPixels(image: PackedTipImage, source: Uint8Array) {
  assertPackedTipPlane(image, source.length)
  const area = image.width * image.height
  const { width, height, edgeX, edgeY } = packedTipTextureSize(image)
  if (edgeX === 0 && edgeY === 0) return source.subarray(0, area)
  const pixels = new Uint8Array(width * height)
  for (let row = 0; row < image.height; row++) {
    const start = row * image.width
    pixels.set(source.subarray(start, start + image.width), (row + edgeY) * width + edgeX)
  }
  return pixels
}
