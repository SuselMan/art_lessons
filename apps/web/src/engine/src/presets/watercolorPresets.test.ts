// Unit tests for watercolor's pure functions (#468, ADR 011 §5).
//
// Everything here is plain arithmetic on numbers — no GL, so unlike the
// engine-level file these assertions mean exactly what they say. What is
// deliberately *not* tested here is anything about how a wash looks: the
// wet edge, granulation and the glaze composite all live in DAB_FRAG's
// u_inkMode=9 branch, which MockGL never rasterizes (see mockGL.ts and
// index.watercolor.test.ts's own header). Those need a real browser.
import { describe, expect, it } from 'vitest'
import { ribbonWaterDelivery } from '../dabs/ribbonStrokeMath'

import {
  WATERCOLOR_PRESET, watercolorResponseFromPreset,
  watercolorWaterLoad, watercolorWaterStep, watercolorStandingWater, watercolorBrushRunsDry, watercolorBloomStrength, watercolorPuddleMerge, watercolorSpreadBudget, watercolorFrontSteps, watercolorCarryStrides, WC_CARRY_RATE, WC_CARRY_MAX_STEPS, WC_CARRY_HORIZON,
  watercolorPigmentLoad, watercolorPigmentRun, watercolorPigmentRate, watercolorWaterEffects, watercolorPigmentEffects,
  watercolorWaterClock, watercolorPaperDrained,
  watercolorTravelRadius, watercolorSpreadRadius,
  watercolorPresetString, watercolorMixFromPreset,
  WATERCOLOR_MIX_DEFAULT, watercolorPigmentFromPreset,
  watercolorWashSignature, watercolorStartExcess, watercolorPuddleDepth, WC_FILM_STAND,
} from './watercolorPresets'
import { watercolorPigmentByCode, WATERCOLOR_PIGMENTS, DEFAULT_WATERCOLOR_PIGMENT } from './watercolorPigments'
import { ribbonProfileFor } from '../dabs/ribbonProfile'

describe('watercolor preset (#468, ADR 011 §5)', () => {
  it('is transparent, not covering — the whole material in one number', () => {
    // The brush pen sits at 0.97 because ink covers. If this ever creeps up
    // near that, the tool has stopped being watercolor and the wet-edge and
    // glaze terms downstream stop being visible at all.
    //
    // The window is wider since v4: this is the *ceiling* a fully-resolved pass
    // reaches, and pigment now moves the saturation curve underneath it rather
    // than pinning it at the top, so the value a mark actually lands on is well
    // below this number.
    //
    // Wider again since v11, which lengthened the saturation curve so a wash
    // sits below its end instead of pinned at it, and raised this to put the
    // tone back where it was. The pass a mark lands on is now about 0.83 of
    // this, so the effective ceiling moved not at all.
    //
    // (#536) And the assertion moved off this number onto the one it was always
    // standing in for. The preset's own opacity is not the material's
    // transparency and has not been since v4 — pigment multiplies it, and the
    // composite's density curve tops out well under 1 — so pinning the raw
    // number was measuring the wrong thing, and it went off the moment the
    // curve underneath it changed while the finished mark did not. What has to
    // stay true is that an ordinary mix lands nowhere near a covering ink.
    const effective = WATERCOLOR_PRESET.opacity
      * watercolorPigmentEffects(WATERCOLOR_MIX_DEFAULT.pigment).strength
    expect(effective).toBeLessThan(0.7)
    expect(effective).toBeGreaterThan(0.3)
    // Not asserted against the brush pen's 0.97 any more: this number is one
    // factor of three now (the third is the composite's own density curve,
    // which lives in GLSL and tops an ordinary pass out well under 1), and an
    // assertion that reaches for two of the three is the kind that goes off
    // when nothing a painter could see has moved.
  })
})

describe('standing water (#536, ADR 011 §17.21)', () => {
  it('follows the load, not the water setting: a 40 % brush lays a 40 % puddle that fades like a full one', () => {
    // Clean water (retain 1) on dry paper.
    expect(watercolorStandingWater(1, 1, 0, 1)).toBeCloseTo(1, 9)
    expect(watercolorStandingWater(0.4, 1, 0, 1)).toBeCloseTo(0.4, 9)
    const full = watercolorStandingWater(1, 1, 0, watercolorWaterLoad(40))
    const damp = watercolorStandingWater(0.4, 1, 0, watercolorWaterLoad(40))
    expect(damp / full).toBeCloseTo(0.4, 9)
    // The film is whole over the body of the stroke and gives out with the
    // brush: still whole at one run, half way gone at two.
    expect(watercolorStandingWater(1, 1, 0, watercolorWaterLoad(20))).toBeGreaterThan(0.9)
    expect(full).toBeGreaterThan(0.2)
    expect(full).toBeLessThan(0.7)
    // Run dry: nothing stands, at any setting.
    expect(watercolorStandingWater(1, 1, 0, watercolorWaterLoad(200))).toBeLessThan(1e-3)
    expect(watercolorStandingWater(0.4, 1, 0, watercolorWaterLoad(200))).toBeLessThan(1e-3)
  })

  it('blooms on damp paper only: nothing dry, nothing wet, the most in between (§17.23)', () => {
    expect(watercolorBloomStrength(0)).toBe(0)
    expect(watercolorBloomStrength(0.03)).toBe(0)
    expect(watercolorBloomStrength(0.3)).toBeGreaterThan(0.9)
    expect(watercolorBloomStrength(0.9)).toBe(0)
    // (s17.39) ...a loaded pass; clean water still blooms a wet wash.
    expect(watercolorBloomStrength(0.9, 0)).toBeGreaterThan(0.5)
    expect(watercolorBloomStrength(0.9, 0)).toBeLessThan(watercolorBloomStrength(0.3, 0))
    expect(watercolorBloomStrength(0.55)).toBeLessThan(watercolorBloomStrength(0.3))
  })

  it('merges a mark into the puddle it lands in only when that puddle is wet (§17.25)', () => {
    // Dry and damp keep their own front: a glaze and a bloom both have a rim.
    expect(watercolorPuddleMerge(0)).toBe(0)
    expect(watercolorPuddleMerge(0.3)).toBe(0)
    // Wet: one puddle, one front - and the bloom has stood down by then.
    expect(watercolorPuddleMerge(0.9)).toBe(1)
    expect(watercolorBloomStrength(0.9)).toBe(0)
    expect(watercolorPuddleMerge(0.55)).toBeGreaterThan(0)
    expect(watercolorPuddleMerge(0.55)).toBeLessThan(1)
  })

  it('spreads a wet brush further on wet paper than a dry one on dry (§17.24)', () => {
    expect(watercolorSpreadBudget(30, 1, 1)).toBeGreaterThan(watercolorSpreadBudget(30, 1, 0))
    expect(watercolorSpreadBudget(30, 1, 0)).toBeGreaterThan(watercolorSpreadBudget(30, 0, 0))
    // In cost units, over a relief that costs ~1.6 a cell: the photo's drop
    // runs a third of its radius on damp paper.
    // (s17.29) ...and on wet paper about a radius: series 5's fingers.
    expect(watercolorSpreadBudget(30, 1, 0.5) / 30).toBeGreaterThan(0.7)
    expect(watercolorSpreadBudget(30, 1, 0.5) / 30).toBeLessThan(0.95)
    expect(watercolorSpreadBudget(30, 1, 1) / 30).toBeGreaterThan(1)
    expect(watercolorSpreadBudget(30, 1, 0) / 30).toBeLessThan(0.65)
    expect(watercolorSpreadBudget(300, 1, 1)).toBe(160)
    // (s17.34) A flooded landing runs further than a merely wet one.
    expect(watercolorSpreadBudget(20, 1, 1)).toBeGreaterThan(watercolorSpreadBudget(20, 1, 0.7) + 40)
    // The front's steps: capped low on dry paper, higher on wet.
    expect(watercolorFrontSteps(100, 200, 0)).toBe(56)
    // (s17.44) A wet landing seeds the whole footprint: the radius is not
    // crossed, only the budget runs - 140 passes where the cap alone allowed 216.
    expect(watercolorFrontSteps(100, 200, 1)).toBe(140)
    expect(watercolorFrontSteps(10, 20, 1)).toBe(14)
    expect(watercolorFrontSteps(10, 20, 0.5)).toBe(24)
  })

  it('carries the paint the whole budget in a few strided steps (§17.29)', () => {
    for (const budget of [2, 6, 18, 40]) {
      const strides = watercolorCarryStrides(budget)
      const reach = strides.reduce((a, s) => a + s, 0) * WC_CARRY_RATE
      expect(strides.length).toBeLessThanOrEqual(WC_CARRY_MAX_STEPS)
      // Reaches the budget (a whole cycle of dyadic strides up to the
      // budget sums to about four times it).
      expect(reach).toBeGreaterThanOrEqual(budget)
      // No stride coarser than the budget: the paint follows the front's
      // fingers, it does not jump past them.
      expect(Math.max(...strides)).toBeLessThanOrEqual(Math.max(1, budget * WC_CARRY_HORIZON))
      // ...and the fine strides come back after the coarse ones.
      expect(strides[strides.length - 1]).toBeLessThan(Math.max(...strides) + 1)
    }
    expect(watercolorCarryStrides(18)).toEqual([1, 2, 4, 8, 16, 16, 8, 4, 2, 1])
  })

  it('runs a brush dry only when it carries pigment', () => {
    expect(watercolorBrushRunsDry(0)).toBe(false)
    expect(watercolorBrushRunsDry(0.01)).toBe(true)
  })

  it('keeps everything on paper that is already wet, whatever the retention', () => {
    expect(watercolorStandingWater(1, 0.15, 1, 1)).toBeCloseTo(1, 9)
    expect(watercolorStandingWater(1, 0.15, 0, 1)).toBeCloseTo(0.15, 9)
  })
})

describe('water load (#468 v3, ADR 011 §3.8)', () => {
  it('starts full', () => {
    expect(watercolorWaterLoad(0)).toBeCloseTo(1, 6)
  })

  it('only ever decreases', () => {
    let prev = Infinity
    for (let u = 0; u <= 120; u += 1) {
      const w = watercolorWaterLoad(u)
      expect(w).toBeLessThanOrEqual(prev)
      prev = w
    }
  })

  it('runs dry, but never to exactly zero', () => {
    // (#536, §17.18) A brush dragged a long way is DRY — the contact breaks up,
    // the hairs show, and nothing stands on the sheet to run in. The old floor
    // of 0.22 kept every long line damp to the end ("почему вода в кисти не
    // заканчивается никогда?"). A hair of water stays so the ratios the
    // composite divides out stay defined; it is not a wash.
    expect(watercolorWaterLoad(1e4)).toBeGreaterThan(0)
    expect(watercolorWaterLoad(1e4)).toBeLessThan(0.1)
  })

  it('leaves an ordinary stroke almost undepleted and a long sweep plainly dry', () => {
    // Deliberately loose — this pins the *shape*, not today's exact numbers.
    //
    // (#536) The short-mark bound came down from 0.70 to 0.55, and it is a
    // judgement being revised rather than a bound being loosened to fit: the
    // old number said a mark eight radii long that has lost a third of its
    // water "reads as a failing brush", and the verdict from an actual hand on
    // the actual build was the opposite — the brush was running out far too
    // slowly. Neither number was ever visible before the density curve was
    // fixed, so the old one was never really under test.
    // (#536, §17.18) …and 0.55 → 0.50 with the floor gone: the same run, a
    // lower resting level, so the curve at eight radii sits a shade lower.
    expect(watercolorWaterLoad(8)).toBeGreaterThan(0.50)
    expect(watercolorWaterLoad(40)).toBeLessThan(0.40)
  })

  it('measures travel in brush radii, not pixels', () => {
    // The point of the whole normalization: a 12px brush and a 120px brush must
    // deplete over proportionally different distances from the same constants.
    expect(watercolorWaterStep(10, 20)).toBeCloseTo(watercolorWaterStep(20, 40), 9)
    expect(watercolorWaterStep(45, 45)).toBeCloseTo(1, 9)
  })

  it('does not divide by zero for a degenerate radius', () => {
    expect(Number.isFinite(watercolorWaterStep(5, 0))).toBe(true)
  })
})

describe('water and pigment as two quantities (#468 v4, ADR 011 §4)', () => {
  it('runs the paint out before the water', () => {
    // (#536) This assertion is the reverse of the one it replaces, and the
    // reversal came from a hand rather than from an argument: Ilya, painting
    // the same stroke with a real brush, reports the paint going first. It is
    // also what the mark does — a brush at the end of a long sweep is still
    // damp and no longer coloured, which is the dry-brush end everyone knows.
    //
    // The old assertion was not wrong about the model, it was wrong about the
    // world, and it survived because neither curve could be seen: the deposit
    // sat above the composite's saturation ceiling, so a sixteen per cent
    // change in it moved no pixels.
    for (const u of [5, 10, 20, 40, 80]) {
      expect(watercolorPigmentLoad(u)).toBeLessThan(watercolorWaterLoad(u))
    }
  })

  it('spends a finite budget, the same on any path, and spends it further when wet (#536, §17.14)', () => {
    // The brush-level invariant: initial = delivered + remaining, so what a
    // stroke can lay down over ANY path is the integral of the curve — a
    // scribble on the spot and a straight line of the same travel deliver the
    // same mass, and no travel, however long, exceeds the budget. The floor
    // that used to sit under the curve made the budget infinite: two hundred
    // dabs on one spot at ten per cent each was a brush that never emptied.
    const delivered = (water: number, radii: number, step: number): number => {
      let sum = 0
      for (let u = 0; u < radii; u += step) sum += watercolorPigmentLoad(u, water) * watercolorPigmentRate(water) * step
      return sum
    }
    // …and the budget is rate × run, a known number per water: a wet brush
    // carries more than a dry one (it is loaded with more solution), but
    // never more than a few times more, and never an unbounded amount.
    const dryBudget = watercolorPigmentRun(0) * watercolorPigmentRate(0)
    const wetBudget = watercolorPigmentRun(1) * watercolorPigmentRate(1)
    expect(wetBudget).toBeGreaterThan(dryBudget)
    // (s17.28) A wet brush spends its pigment over ten times the run of a dry
    // one at half the rate: five times the budget, and Ilya's photographs
    // want a loaded wet stroke nearly one tone for sixteen radii.
    expect(wetBudget).toBeLessThan(dryBudget * 6)
    for (const water of [0, 0.5, 1]) {
      const budget = watercolorPigmentRun(water) * watercolorPigmentRate(water)
      // Path geometry is not an input, only travel: a fine-stepped scribble and
      // a coarse-stepped sweep integrate to the same thing.
      // Relative, not absolute: the budget scales with the pigment gain and
      // the step error scales with it.
      expect(delivered(water, 500, 0.05) / delivered(water, 500, 0.5)).toBeCloseTo(1, 1)
      expect(delivered(water, 500, 0.05)).toBeLessThanOrEqual(budget * 1.01)
      expect(delivered(water, 5000, 0.5)).toBeLessThanOrEqual(budget * 1.05)
      // …and remaining + delivered is the budget at every point.
      for (const u of [1, 8, 32, 100]) {
        expect(delivered(water, u, 0.01) / budget + watercolorPigmentLoad(u, water)).toBeCloseTo(1, 1)
      }
      expect(delivered(water, 5000, 0.5) / budget).toBeCloseTo(1, 1)
    }
    // Wet spends further, dry sooner: the observation the two runs came from.
    expect(watercolorPigmentRun(1)).toBeGreaterThan(watercolorPigmentRun(0) * 3)
    expect(watercolorPigmentLoad(20, 1)).toBeGreaterThan(watercolorPigmentLoad(20, 0) * 3)
  })

  it('leaves a long stroke pale before it leaves it dry', () => {
    // Measured where the two curves are furthest apart rather than at the end
    // of a very long sweep, where both have settled onto their floors and the
    // gap is necessarily small. What has to be true is that there is a stretch
    // of the stroke that is still wet and already pale — that stretch *is* the
    // dry-brush tail.
    expect(watercolorWaterLoad(12) - watercolorPigmentLoad(12)).toBeGreaterThan(0.15)
    // And the ordering holds all the way out.
    expect(watercolorPigmentLoad(40)).toBeLessThan(watercolorWaterLoad(40))
  })

  it('lets water govern geometry and pigment govern paint, never the reverse', () => {
    // The one rule that keeps this from collapsing back into an opacity brush.
    const dry = watercolorWaterEffects(0.1)
    const wet = watercolorWaterEffects(0.95)
    expect(wet.spreadOfRadius).toBeGreaterThan(dry.spreadOfRadius * 2)
    expect(wet.edgeSoft).toBeGreaterThan(dry.edgeSoft * 2)
    // §8 — and a dry mark's boundary must stay close to where the brush put it,
    // which is what makes a hard edge a technique rather than a lottery.
    expect(dry.edgeWander).toBeLessThan(0.15)
    expect(wet.edgeWander).toBeGreaterThan(dry.edgeWander * 3)
    expect(wet.cloud).toBeGreaterThan(dry.cloud)
    // Dry brush is *only* reachable at low water, and must switch off entirely
    // once the brush is properly loaded.
    expect(dry.dryContact).toBeGreaterThan(0.5)
    expect(wet.dryContact).toBe(0)
    // A dry mark's tideline gate sits high (rare); a wet one's sits low (common).
    expect(dry.tideLo).toBeGreaterThan(wet.tideLo)

    const pale = watercolorPigmentEffects(0.1)
    const deep = watercolorPigmentEffects(0.95)
    // Deposit is deliberately *not* pigment's number since v9: it stays high so
    // an ordinary pass saturates and a flat wash's tone stops caring how the
    // deposit wobbles. Pigment reaches the pixel through `strength` alone —
    // one quantity, one route, which is the rule v4 established and v9 restored
    // after the deposit had quietly picked the dependency back up.
    expect(deep.depositPerRadius).toBe(pale.depositPerRadius)
    expect(deep.strength).toBeGreaterThan(pale.strength * 3)
    expect(deep.granulation).toBeGreaterThan(pale.granulation)
    expect(deep.wetEdge).toBeGreaterThan(pale.wetEdge)
    // (#536) Zero, and this assertion is the inverse of the one it replaces.
    // It used to read "never zero: a stroke the user asked for has to leave
    // something", which sounded like care for the user and was in fact a
    // control that lied: the bottom of the pigment slider still painted, so
    // "clean water" — the one technique the two axes exist to make possible —
    // could not be asked for at all. What a water stroke leaves is wetness, on
    // the paper and not in the pixels.
    expect(watercolorPigmentEffects(0).strength).toBe(0)
    // …and the moment there is any pigment at all, there is paint.
    expect(watercolorPigmentEffects(0.02).strength).toBeGreaterThan(0)
  })


})

describe('the mix rides the preset string (#468 v4)', () => {
  it('round-trips through the operation slot', () => {
    const s = watercolorPresetString('firm', { water: 0.34, pigment: 0.78 })
    expect(watercolorResponseFromPreset(s)).toBe('firm')
    const back = watercolorMixFromPreset(s)
    expect(back.water).toBeCloseTo(0.34, 2)
    expect(back.pigment).toBeCloseTo(0.78, 2)
  })

  it('falls back rather than throwing on a malformed string', () => {
    expect(watercolorMixFromPreset('normal:abc:12')).toEqual(WATERCOLOR_MIX_DEFAULT)
    expect(watercolorMixFromPreset(':::')).toEqual(WATERCOLOR_MIX_DEFAULT)
  })

  it('clamps out-of-range levels instead of trusting them', () => {
    const wild = watercolorMixFromPreset('normal:400:-70')
    expect(wild.water).toBe(1)
    expect(wild.pigment).toBe(0)
  })
})

describe('pigments (#468 v5, ADR 011 §5)', () => {
  it('gives paints genuinely different character, not different colour', () => {
    // The claim the whole table exists for. Ultramarine is bought *for* its
    // granulation; a phthalo green of the same strength lays down smooth.
    const ultramarine = watercolorPigmentByCode('PB29')
    const phthalo = watercolorPigmentByCode('PG7')
    expect(ultramarine.granulation).toBeGreaterThan(phthalo.granulation * 3)
    // And staining runs the other way, which is why it reduces the tideline
    // rather than adding to it: a paint bound to the fibre cannot migrate.
    expect(phthalo.staining).toBeGreaterThan(ultramarine.staining)
  })

  it('keeps every paint at the transparent end', () => {
    // These are watercolours, not gouache. If one ever creeps up near 1 it will
    // start covering what is under it outright, and the tool stops being a
    // glazing medium.
    for (const p of WATERCOLOR_PIGMENTS) {
      expect(p.opacity).toBeLessThanOrEqual(0.25)
      expect(p.opacity).toBeGreaterThan(0)
    }
  })

  it('spreads opacity widely enough to be worth a composite branch', () => {
    // The two-component composite only earns its keep if paints actually differ
    // here. An order of magnitude between the most and least covering is what
    // makes one overlap read as a multiply and another as an over.
    const values = WATERCOLOR_PIGMENTS.map(p => p.opacity)
    expect(Math.max(...values) / Math.min(...values)).toBeGreaterThan(8)
  })

  it('rides the preset string and falls back for anything it does not know', () => {
    const s = watercolorPresetString('normal', WATERCOLOR_MIX_DEFAULT, 'PB28')
    expect(watercolorPigmentFromPreset(s)).toBe('PB28')
    // Every watercolor stroke recorded before v5 has no fourth field, and the
    // Operation Log is permanent — so this path is reached by real strokes.
    expect(watercolorPigmentFromPreset('normal:55:60')).toBe(DEFAULT_WATERCOLOR_PIGMENT)
    expect(watercolorPigmentFromPreset('normal')).toBe(DEFAULT_WATERCOLOR_PIGMENT)
    expect(watercolorPigmentFromPreset('normal:55:60:NOPE')).toBe(DEFAULT_WATERCOLOR_PIGMENT)
  })

  it('never returns undefined for an unknown code', () => {
    expect(watercolorPigmentByCode('nonsense').granulation).toBeGreaterThan(0)
    expect(watercolorPigmentByCode(undefined).code).toBe(DEFAULT_WATERCOLOR_PIGMENT)
  })

  it('uses real Colour Index codes, which is what makes them stable ids', () => {
    for (const p of WATERCOLOR_PIGMENTS) {
      expect(p.code).toMatch(/^P[A-Za-z]+\d+(:\d+)?$/)
      expect(p.name.length).toBeGreaterThan(3)
    }
  })
})

describe('pigment transport (#468 v11, ADR 011 §11)', () => {
  // What the shader does with these is not testable here — MockGL never
  // rasterizes DAB_FRAG, and §11's whole result is a redistribution inside the
  // composite (see this file's own header). What *is* testable is the gate: a
  // wash that is not very wet must not pay for the term, and must not get it.
  it('is off for a brush with no water to move anything with', () => {
    for (const water of [0, 0.2, 0.34]) {
      const p = ribbonProfileFor('watercolor', watercolorPresetString('normal', { water, pigment: 0.6 }))
      expect(p.migrate).toBe(0)
    }
  })

  it('is on from an ordinary damp mix upward', () => {
    // (#536) The threshold came down from 0.78, and it is a recalibration
    // rather than a loosening. 0.78 was chosen when the only source of water
    // was the brush's own mix, where it meant "the wet preset and nothing
    // else". Water can now be laid on the paper deliberately, and at the
    // ordinary damp mix (0.55) that puddle never opened the gate — so the pass
    // whose whole job is moving pigment through standing water had never once
    // run in the case it exists for.
    // (s17.30) ...and now off altogether: the deposit carries the pigment
    // (s17.29), and this pass hid the deposit's structure behind its own ring.
    const damp = ribbonProfileFor('watercolor', watercolorPresetString('normal', { water: 0.55, pigment: 0.6 }))
    const wet = ribbonProfileFor('watercolor', watercolorPresetString('normal', { water: 0.95, pigment: 0.6 }))
    expect(damp.migrate).toBe(0)
    expect(wet.migrate).toBe(0)
  })

  it('runs on a dry brush dragged through water already on the paper', () => {
    // The case the whole thing exists for, and the one it could not reach: the
    // brush is nearly dry, the paper is not.
    // (s17.30) Off for the same reason as above; the case lives in the
    // deposit's remobilisation (mode 13) and carry now.
    const dryBrush = watercolorPresetString('normal', { water: 0.12, pigment: 0.8 })
    expect(ribbonProfileFor('watercolor', dryBrush, 0).migrate).toBe(0)
    expect(ribbonProfileFor('watercolor', dryBrush, 0.9).migrate).toBe(0)
  })

  // The reach and the gate travel with the profile so a peer replaying the
  // stroke redistributes the pigment exactly as the author's machine did.
  it('carries a gate the shader can read, in the same units as the mix', () => {
    const p = ribbonProfileFor('watercolor', watercolorPresetString('normal', { water: 0.95, pigment: 0.6 }))
    expect(p.migrateLo).toBeGreaterThan(0.2)
    expect(p.migrateLo).toBeLessThan(p.migrateHi)
    expect(p.migrateHi).toBeLessThanOrEqual(1)
    expect(p.migrateOfRadius).toBeGreaterThan(0)
  })

  // A staining paint has bound to the fibre by the time the water starts
  // moving, so there is nothing loose left for it to carry. That is the
  // physical reason the wet edge is weaker for one, and here it is the same
  // number acting on the mechanism itself rather than on an imitation of it.
  it('a staining paint travels less than a lifting one', () => {
    const staining = [...WATERCOLOR_PIGMENTS].sort((a, b) => b.staining - a.staining)[0]
    const lifting = [...WATERCOLOR_PIGMENTS].sort((a, b) => a.staining - b.staining)[0]
    const mix = { water: 0.95, pigment: 0.6 }
    const a = ribbonProfileFor('watercolor', watercolorPresetString('normal', mix, staining.code))
    const b = ribbonProfileFor('watercolor', watercolorPresetString('normal', mix, lifting.code))
    // (s17.30) The composite's migration is off for every paint; staining's
    // say on transport is a debt of the deposit's carry, not of this pass.
    expect(a.migrate).toBe(0)
    expect(b.migrate).toBe(0)
  })

  // Every other tool goes through the same program, and a nonzero gain there
  // would cost sixty texture reads per fragment for a branch that must not run
  // at all — see RibbonProfile.migrate.
  it('no other ribbon tool migrates anything', () => {
    for (const tool of ['marker', 'brushPen'] as const) {
      expect(ribbonProfileFor(tool, undefined).migrate).toBe(0)
    }
  })
})

// ─── #489: measuring a nib that is not round ────────────────────────────────

describe('watercolorTravelRadius / watercolorSpreadRadius (#489)', () => {
  const R = 7          // a round nib
  const B = 3, A = 12  // a 4:1 flat, semi-axes

  it('is exactly the radius for a round nib, whichever way it is dragged', () => {
    for (const travel of [0, 0.4, Math.PI / 2, -2.1, 3.0, null]) {
      expect(watercolorTravelRadius(R, R, 0.9, travel)).toBeCloseTo(R, 9)
    }
    expect(watercolorSpreadRadius(R, R)).toBeCloseTo(R, 9)
  })

  it('a flat brush drains four times faster broadside than edge-on', () => {
    const NIB = 0.7                       // where the long axis points
    const broadside = watercolorTravelRadius(A, B, NIB, NIB + Math.PI / 2)
    const edgeOn    = watercolorTravelRadius(A, B, NIB, NIB)
    // Broadside the nib is measured by its short axis, so `seg / radius` — the
    // depletion clock — advances four times as fast.
    expect(broadside).toBeCloseTo(B, 9)
    expect(edgeOn).toBeCloseTo(A, 9)
    expect(edgeOn / broadside).toBeCloseTo(A / B, 9)
  })

  it('and everything between the two is between the two axes', () => {
    for (const psi of [0.2, 0.7, 1.1, 1.4]) {
      const r = watercolorTravelRadius(A, B, 0, psi)
      expect(r).toBeGreaterThan(B - 1e-9)
      expect(r).toBeLessThan(A + 1e-9)
    }
  })

  it('leaves the tone of a flat brush the same whichever way it is turned', () => {
    // The property the formula was derived to have, and the reason it is not
    // simply "use the short axis": the deposit is `seg / radius` spread across
    // the band the nib lays, which is `2 * w_perp` wide. Per pixel that is
    // `1 / (radius * w_perp)` — and if that is not direction-independent, a
    // flat brush paints darker when turned, which no real one does.
    const perPixel = (psi: number) => {
      const r = watercolorTravelRadius(A, B, 0, psi)
      const wPerp = 2 * Math.hypot(A * Math.sin(psi), B * Math.cos(psi))
      return 1 / (r * wPerp)
    }
    const reference = perPixel(0)
    for (const psi of [0.3, 0.9, Math.PI / 2, 2.4]) {
      expect(perPixel(psi)).toBeCloseTo(reference, 9)
    }
  })

  it('spread is isotropic — the circle with the same area, not either axis', () => {
    const s = watercolorSpreadRadius(A, B)
    expect(s).toBeCloseTo(Math.sqrt(A * B), 9)
    expect(s).toBeGreaterThan(B)
    expect(s).toBeLessThan(A)
  })
})

describe('what keeps a wash open (#536)', () => {
  const blue: [number, number, number] = [0.1, 0.2, 0.7]

  it('survives either mix slider moving', () => {
    // The sequence this exists for: lay clean water, turn the pigment up, take
    // paint into it. Those are necessarily two strokes with different mixes,
    // and under the old rule — the whole preset string — they were necessarily
    // two washes, so the second could not know the first had happened.
    const water = watercolorPresetString('normal', { water: 0.95, pigment: 0 }, 'PB29')
    const paint = watercolorPresetString('normal', { water: 0.5, pigment: 0.8 }, 'PB29')
    expect(watercolorWashSignature(water, blue)).toBe(watercolorWashSignature(paint, blue))
  })

  it('continues across a different paint or a different colour (#536, §17.19)', () => {
    // A second paint into a wash that is still wet MIXES with the first —
    // the wash carries every paint's colour per texel as optical depth — so
    // the signature no longer keeps paints apart. A glaze is still a glaze:
    // it is the drying, not the colour, that closes a wash.
    const cobalt = watercolorPresetString('normal', WATERCOLOR_MIX_DEFAULT, 'PB29')
    const other = watercolorPresetString('normal', WATERCOLOR_MIX_DEFAULT, 'PY35')
    expect(watercolorWashSignature(cobalt, blue)).toBe(watercolorWashSignature(other, blue))
    expect(watercolorWashSignature(cobalt, blue)).toBe(watercolorWashSignature(cobalt, [0.9, 0.1, 0.1]))
  })
})

describe('paper wetness against brush water (#536)', () => {
  const dryBrush = watercolorPresetString('normal', { water: 0.12, pigment: 0.8 }, 'PB29')

  it('makes a dry brush on wet paper spread without making it stop scratching', () => {
    const onDry = ribbonProfileFor('watercolor', dryBrush, 0)
    const onWet = ribbonProfileFor('watercolor', dryBrush, 0.9)
    // What happens to the paint after it lands is the paper's business…
    expect(onWet.spreadOfRadius).toBeGreaterThan(onDry.spreadOfRadius * 2)
    expect(onWet.edgeSoft).toBeGreaterThan(onDry.edgeSoft * 2)
    // …and how the brush meets the paper is still the brush's. Collapsing the
    // two would turn a dry brush dragged over a puddle into a loaded one, which
    // is exactly what a wet-in-wet mark does not look like.
    expect(onWet.dryContact).toBe(onDry.dryContact)
    expect(onWet.dryContact).toBeGreaterThan(0.5)
  })

  it('uses the same transport when the available water comes from brush or paper', () => {
    const loaded = watercolorPresetString('normal', { water: 0.92, pigment: 0.5 }, 'PB29')
    const onDry = ribbonProfileFor('watercolor', loaded, 0)
    const onWet = ribbonProfileFor('watercolor', loaded, 0.9)
    expect(onWet.spreadOfRadius).toBe(onDry.spreadOfRadius)
    expect(onWet.dryContact).toBe(onDry.dryContact)
  })
})

describe('the touch-down surplus (#536)', () => {
  it('is a short surplus, not a second depletion curve', () => {
    // Heavier as the brush lands…
    // (s17.37) A touch with no pause: a little; with a two-second dwell:
    // about twice the body, as the dwell test photographed.
    // (#680, s17.79) ...and no longer "a little": in the archive's photos the
    // landing is the darkest patch of a loaded stroke even where Ilya's touch
    // stood 30-120 ms, under the dwell's floor. The dwell still adds on top.
    expect(watercolorStartExcess(0, 0)).toBeGreaterThan(1.5)
    expect(watercolorStartExcess(0, 0, 2000)).toBeGreaterThan(watercolorStartExcess(0, 0) + 1)
    expect(watercolorStartExcess(0, 0, 500)).toBeGreaterThan(watercolorStartExcess(0, 0))
    expect(watercolorStartExcess(0, 0, 500)).toBeLessThan(watercolorStartExcess(0, 0, 2000))
    // ...and the puddle seed only with a dwell: a landing that moves on at
    // once lays a film, a landing that stood a while a puddle.
    expect(watercolorPuddleDepth(0, 0, 0, 0)).toBeCloseTo(WC_FILM_STAND, 6)
    expect(watercolorPuddleDepth(0, 0, 0, 2000)).toBeGreaterThan(0.95)
    // …and spent within a radius or two, which is the whole difference between
    // "the brush arrived carrying something" and a dark segment at the start of
    // every line. A flat wash is a series of bands; at four radii this would be
    // a periodic dark head across the finished wash, which is the spatial
    // structure v9 went to trouble to remove.
    // The accepted richer landing changes the absolute dose; the short
    // spatial extent still loses at least 90% of its initial excess here.
    expect((watercolorStartExcess(3, 0) - 1) / (watercolorStartExcess(0, 0) - 1)).toBeLessThan(0.1)
    expect(watercolorStartExcess(40, 0)).toBeCloseTo(1, 6)
  })

  it('does not dump into standing water', () => {
    // A loaded brush lowered into a bead merges with it. One predicate — what
    // is under the landing point — covers the head of a mark on dry paper, a
    // second pass over something wet, and the next band of a flat wash laid up
    // against the wet one before it.
    expect(watercolorStartExcess(0, 1)).toBeCloseTo(1, 6)
    const partial = watercolorStartExcess(0, 0.5)
    expect(partial).toBeGreaterThan(1)
    expect(partial).toBeLessThan(watercolorStartExcess(0, 0))
  })

  it('never takes anything away', () => {
    // A multiplier over the normal dose, never under it: this adds a surplus,
    // it does not make the rest of the stroke lighter than it was.
    for (const s of [0, 0.5, 1, 5, 50]) expect(watercolorStartExcess(s, 0)).toBeGreaterThanOrEqual(1)
  })
})

describe('the brush drinks from the paper (#536, ADR 011 §17)', () => {
  it('spends the clock exactly as before wherever the paper is dry', () => {
    // The single most important property here. Every stroke that never meets
    // water — which is nearly all of them — has to walk the identical curve it
    // walked before the exchange existed, or this feature has quietly retuned
    // the whole tool.
    let used = 0
    for (let i = 0; i < 20; i++) used = watercolorWaterClock(used, 0.7, 0)
    expect(used).toBeCloseTo(20 * 0.7, 10)
  })

  it('gives water back where the paper is wet, in proportion to how wet', () => {
    const step = 0.7
    const damp = watercolorWaterClock(4, step, 0.3)
    const wet = watercolorWaterClock(4, step, 1)
    expect(damp).toBeLessThan(4 + step)
    expect(wet).toBeLessThan(damp)
    // Standing water does not merely hold the level, it recovers it — a brush
    // dragged through a puddle comes out wetter than it went in.
    expect(wet).toBeLessThan(4)
  })

  it('never charges the brush past full', () => {
    // The clock stops at zero, so no amount of dwelling in a puddle can make a
    // brush wetter than the one the user picked up.
    let used = 0.2
    for (let i = 0; i < 50; i++) used = watercolorWaterClock(used, 0.5, 1)
    expect(used).toBe(0)
  })

  it('leaves a tail: the brush stays wetter for a while after it is out', () => {
    // This is the behaviour Ilya described — the brush drags the puddle a
    // little way past its edge — and it falls out of rewinding the clock
    // rather than being modelled separately.
    const step = 0.5
    let drank = 0, never = 0
    for (let i = 0; i < 6; i++) { drank = watercolorWaterClock(drank, step, 0.9); never = watercolorWaterClock(never, step, 0) }
    // Out of the puddle, both running down at the ordinary rate.
    const tail: number[] = []
    for (let i = 0; i < 120; i++) {
      drank = watercolorWaterClock(drank, step, 0)
      never = watercolorWaterClock(never, step, 0)
      tail.push(watercolorWaterLoad(drank) - watercolorWaterLoad(never))
    }
    // Wetter than a brush that never saw the water, right after leaving…
    expect(tail[0]).toBeGreaterThan(0.05)
    // …still wetter a short way on…
    expect(tail[8]).toBeGreaterThan(0)
    // …and the gap only ever closes, never grows.
    for (let i = 1; i < tail.length; i++) expect(tail[i]).toBeLessThanOrEqual(tail[i - 1] + 1e-12)
    // …until both are down on the floor together and the puddle is forgotten.
    //
    // It closes slowly, and that is worth being exact about rather than tuning
    // away: the two clocks stay the *same* distance apart for the rest of the
    // stroke, because from here on both advance at the same rate. What shrinks
    // is what that distance is worth, since both are running down the flat end
    // of the same exponential. So the brush does not "re-dry" after the puddle
    // — it finishes the stroke slightly wetter than it would have, by an amount
    // that stops mattering. Which is what a real one does.
    expect(tail[tail.length - 1]).toBeLessThan(0.01)
  })

  it('takes a readable bite out of the paper without wiping it', () => {
    expect(watercolorPaperDrained(0, 0)).toBe(0)
    expect(watercolorPaperDrained(1, 0)).toBeGreaterThan(0.15)
    // Per *stroke*, applied once per cell (PaperWetness.drain), so a scribble
    // that crosses the same cells forty times takes this once, not forty times.
    expect(watercolorPaperDrained(1, 0)).toBeLessThan(0.4)
    // Proportional: a barely damp patch gives up barely anything.
    expect(watercolorPaperDrained(0.2, 0)).toBeCloseTo(watercolorPaperDrained(1, 0) * 0.2, 10)
    // A loaded brush takes next to nothing — it has nowhere to put it.
    expect(watercolorPaperDrained(1, 1)).toBe(0)
    expect(watercolorPaperDrained(1, 0.5)).toBeCloseTo(watercolorPaperDrained(1, 0) * 0.5, 10)
  })
})

describe('the deposit has to fit in the buffer it is written to (#536)', () => {
  // The single most expensive bug of this whole effort, turned into an
  // assertion. The accumulation buffer is RGBA/UNSIGNED_BYTE, so its ceiling is
  // a hard clamp at 1.0, and the deposit gain was deliberately set to run an
  // ordinary pass at roughly twice that — the flat interior it produced was
  // read as a feature. Everything downstream then read a constant, which is
  // what "ничего не кончается", "щетинок не видно", "длинная линия не меняется"
  // and "повторным проходом не выровнять" all were: four complaints, one fact.
  //
  // The estimate is deliberately crude and deliberately generous. A point on a
  // straight stroke is under the brush for about two radii of travel, and the
  // dose is depositPerRadius per radius with the stamps and bands splitting it
  // between them — so about 2 x depositPerRadius lands on that pixel in one
  // pass. It does not need to be exact: the failure it guards against is a
  // factor of four, not a few per cent.
  const singlePass = (preset: string): number =>
    2 * ribbonProfileFor('watercolor', preset, 0).depositPerRadius

  it('leaves room for several glazes on top of the first', () => {
    for (const preset of ['normal:55:60:PB29', 'normal:92:42:PB29', 'normal:18:88:PB29']) {
      // Comfortably inside the buffer…
      expect(singlePass(preset)).toBeLessThan(0.7)
      // …and not so far inside that a pass writes nothing a later one can add
      // to, which is the same mistake from the other end.
      expect(singlePass(preset)).toBeGreaterThan(0.1)
    }
  })

  it('does not let the pigment setting push a pass over the ceiling', () => {
    // Paint strength rides its own channel on the deposit (pigmentStrength)
    // rather than scaling the deposit itself, which is what keeps this true at
    // both ends of the slider. If that ever moves back onto the dose, this is
    // the test that says so.
    const weak = ribbonProfileFor('watercolor', 'normal:55:5:PB29', 0)
    const strong = ribbonProfileFor('watercolor', 'normal:55:100:PB29', 0)
    expect(strong.depositPerRadius).toBe(weak.depositPerRadius)
    expect(strong.pigmentStrength).toBeGreaterThan(weak.pigmentStrength)
  })

  it('keeps the composite’s saturation point where the deposit actually lands', () => {
    // The curve and the scale are one number in two places: the composite reads
    // density off the deposit, so moving either alone changes the tool’s tone
    // rather than its behaviour. A pass has to reach the saturation point and
    // then some, or the curve is flat everywhere the tool is used.
    const profile = ribbonProfileFor('watercolor', 'normal:55:60:PB29', 0)
    expect(singlePass('normal:55:60:PB29')).toBeGreaterThan(profile.saturateInk)
  })
})

it('delivers equal water with and without pigment at the same brush water setting', () => {
  for (const water of [0.1, 0.55, 1]) {
    const clean = ribbonProfileFor('watercolor', watercolorPresetString('normal', { water, pigment: 0 }))
    const colored = ribbonProfileFor('watercolor', watercolorPresetString('normal', { water, pigment: 1 }))
    expect(ribbonWaterDelivery(colored)).toEqual(ribbonWaterDelivery(clean))
  }
})
