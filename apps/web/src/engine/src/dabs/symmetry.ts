import type { Dab } from '@grafetto/shared'

export type Symmetry = { axis: 'off' | 'vertical' | 'horizontal'; percent: number }
export type Mirror = { vertical: boolean; position: number }

export function mirrorDabs(dabs: Dab[], mirror?: Mirror): Dab[] {
  if (!mirror) return dabs
  const { vertical, position } = mirror
  const result: Dab[] = []
  for (const dab of dabs) {
    result.push(dab)
    const distance = (vertical ? dab.x : dab.y) - position
    if (Math.abs(distance) < 0.25) continue
    result.push({ ...dab, angle: vertical ? Math.PI - dab.angle : -dab.angle,
      ...(vertical ? { x: position - distance, tiltX: -dab.tiltX } : { y: position - distance, tiltY: -dab.tiltY }) })
  }
  return result
}
