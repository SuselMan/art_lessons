import type { BrushDyna, BrushDescriptor } from '@grafetto/shared'

/**
 * DynaDraw210 fixtures for the GPU verification of the second circle (#872).
 *
 * The descriptor is shaped exactly like the one the Krita importer emits for a
 * DynaDraw circle brush (scripts/brush-import/krita_dyna.py keeps the paintop
 * as a paintbrush with a `dyna` block):
 *
 *   - `model: 'stamp'` with a `dyna` block, `paperInteraction: 0`, no
 *     texture/mixer/scatter/spray — the scope
 *     packages/shared/src/brushDyna.ts (`hasDyna210Scope`) admits,
 *   - `flow: 1` / `opacity: 1` and flat `*ByPressure` curves — the native
 *     DynaDraw circle lays down a full circle, not a pressure ramp,
 *   - `behavior.rendering` in the native `buildUp` / `directOver` shape, the
 *     only accumulation the DynaDraw circle path uses.
 *
 * The ids are `imported-<hex>`: the engine keys an imported brush by
 * `brush:<id>@<version>`, and the descriptor guard requires
 * /^imported-[a-f0-9]{16,64}$/.
 */

/** 24 hex characters, the shape the imported-brush guard accepts. */
const fixtureId = (tail: string): string => `imported-${'872'.padEnd(23, '0')}${tail}`

/** One circle per segment: the control of the comparison. */
export const DYNA_CONTROL_ID = fixtureId('1')
/** The native pair: the circle of the previous filtered position and the
 *  circle of the current one, same radius, same polygon. */
export const DYNA_TWO_CIRCLES_ID = fixtureId('2')
/** The historical record: `dyna.version: 1`, a single circle, no flag. */
export const DYNA_HISTORIC_ID = fixtureId('3')

export interface DynaFixtureOptions {
  /** `imported-<hex>` id of the brush in the library. */
  id: string
  /** 1 = the historical single circle, 2 = the native pair with the flag. */
  version?: 1 | 2
  /** The native `Dyna/useTwoCirles` flag; only version 2 carries it. */
  twoCircles?: boolean
  /** Filter mass, 0..1 (the native `Dyna/mass`). */
  mass?: number
  /** Filter drag, 0..1 (the native `Dyna/drag`). */
  drag?: number
  /** Circle diameter in world pixels, 3..32 (the native `Dyna/diameter`). */
  diameter?: number
}

export interface DynaFixture {
  /** The engine preset token of the fixture: `brush:<id>@210`. */
  preset: string
  descriptor: BrushDescriptor
}

export function dynaFixture(options: DynaFixtureOptions): DynaFixture {
  const version = options.version ?? 2
  const mass = options.mass ?? 0
  const drag = options.drag ?? 0.65
  const diameter = options.diameter ?? 20
  const dyna: BrushDyna = version === 1
    ? { version: 1, mass, drag, diameter }
    : { version: 2, mass, drag, diameter, twoCircles: options.twoCircles ?? false }
  const descriptor: BrushDescriptor = {
    id: options.id,
    version: 210,
    model: 'stamp',
    category: 'paint',
    tip: { kind: 'round', hardness: 1, aspect: 1, rotation: 'fixed', angle: 0 },
    paperInteraction: 0,
    spacing: 1,
    flow: 1,
    flowPer: 'pass',
    sizeByPressure: [[0, 1], [1, 1]],
    flowByPressure: [[0, 1], [1, 1]],
    opacityByPressure: [[0, 1], [1, 1]],
    pressureSmoothingPx: 0,
    opacity: 1,
    behavior: {
      version: 2,
      rendering: { mode: 'buildUp', blendMode: 'normal', accumulation: 'directOver', wetEdges: 0, burntEdges: 0, burntEdgesMode: 'multiply' },
    },
    dyna,
  }
  return { preset: `brush:${options.id}@210`, descriptor }
}
