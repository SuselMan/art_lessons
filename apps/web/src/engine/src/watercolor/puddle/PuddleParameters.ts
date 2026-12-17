/** Immutable parameters of a puddle solver revision. Brush colour and dose are
 * recorded on strokes; they are deliberately not solver parameters. */
export interface PuddleParameters {
  readonly massThreshold: number
  readonly compositionThreshold: number
  readonly hueThreshold: number
  readonly hueStrength: number
  readonly backgroundStrength: number
  readonly minimumRegionArea: number
  readonly backgroundDistortion: number
}

/** Ilya's approved Mini M70 / R2, 2026-10-16. Not enabled for room replay yet. */
export const APPROVED_M70_PARAMETERS: Readonly<PuddleParameters> = Object.freeze({
  massThreshold: 0.298116,
  compositionThreshold: 0.474721,
  hueThreshold: 0.505521,
  hueStrength: 1,
  backgroundStrength: 0.877969,
  minimumRegionArea: 2994.2784,
  backgroundDistortion: 0.597529,
})

export type ReadPuddleParameters = () => Readonly<Partial<PuddleParameters>>

// IDs and bounds are part of the v5 stroke format. An omitted value retains
// the approved preset at full precision.
export const M70_TUNING_FIELDS = [
  { key: 'massThreshold', id: 'm', min: 0, max: 1, scale: 1000 },
  { key: 'compositionThreshold', id: 'c', min: 0, max: 1, scale: 1000 },
  { key: 'hueThreshold', id: 'h', min: 0, max: 1, scale: 1000 },
  { key: 'hueStrength', id: 's', min: 0, max: 1, scale: 1000 },
  { key: 'backgroundStrength', id: 'b', min: 0, max: 1, scale: 1000 },
  { key: 'minimumRegionArea', id: 'a', min: 0, max: 12000, scale: 1 },
  { key: 'backgroundDistortion', id: 'd', min: 0, max: 1, scale: 1000 },
] as const

export function encodePuddleTuning(tuning: Partial<PuddleParameters>): string {
  return M70_TUNING_FIELDS.map(({ key, id, min, max, scale }) => {
    const value = tuning[key]
    return value !== undefined && Number.isFinite(value) && value >= min && value <= max
      ? `:m70-${id}-${Math.round(value * scale)}`
      : ''
  }).join('')
}

export function readPuddleTuning(modifiers: readonly string[]): Partial<PuddleParameters> | undefined {
  const values: { -readonly [K in keyof PuddleParameters]?: number } = {}
  for (const modifier of modifiers) {
    const match = /^m70-([a-z])-(\d{1,5})$/.exec(modifier)
    const field = match && M70_TUNING_FIELDS.find(({ id }) => id === match[1])
    if (!field) continue
    const value = Number(match[2]) / field.scale
    if (value >= field.min && value <= field.max) values[field.key] = value
  }
  return Object.keys(values).length ? values : undefined
}
