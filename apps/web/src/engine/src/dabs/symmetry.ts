import type { Dab } from '@grafetto/shared'

export type Symmetry = { axis: 'off' | 'vertical' | 'horizontal'; percent: number }
export type Mirror = { vertical: boolean; position: number }

export function pageMirror(symmetry: Symmetry | undefined, width: number, height: number): Mirror | undefined {
  if (!symmetry || symmetry.axis === 'off') return
  const vertical = symmetry.axis === 'vertical'
  return { vertical, position: (vertical ? width : height) * symmetry.percent / 100 }
}

export function reflectDab<T extends Dab>(dab: T, { vertical, position }: Mirror): T {
  const turn = (angle: number) => vertical ? Math.PI - angle : -angle
  return { ...dab, angle: turn(dab.angle),
    ...(dab.sourceAngle === undefined ? {} : { sourceAngle: turn(dab.sourceAngle) }),
    ...(vertical ? { x: 2 * position - dab.x, tiltX: -dab.tiltX } : { y: 2 * position - dab.y, tiltY: -dab.tiltY }) }
}

export function mirrorDabs(dabs: Dab[], mirror?: Mirror): Dab[] {
  if (!mirror) return dabs
  const { vertical, position } = mirror
  const result: Dab[] = []
  for (const dab of dabs) {
    result.push(dab)
    const distance = (vertical ? dab.x : dab.y) - position
    if (Math.abs(distance) < 0.25) continue
    result.push(reflectDab(dab, mirror))
  }
  return result
}
