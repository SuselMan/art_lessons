import type { BrushBehavior } from '@grafetto/shared'

/** Capture the scalar once, before geometry. Historical profiles deliberately
 * return undefined: replay must keep their original distance/time semantics.
 * Recorded values take precedence over the live pointer estimator. */
export function normalizedBrushSpeed(input:{viewSpeed?:number;kritaViewSpeed?:number;normalizedSpeed?:number},profile:BrushBehavior['speedInput']):number|undefined {
  if(!profile)return undefined
  const value=input.normalizedSpeed ?? (input.kritaViewSpeed ?? input.viewSpeed ?? 0)/profile.maximum
  if(!Number.isFinite(value))throw new Error('Non-finite brush speed input')
  return Math.fround(Math.max(0,Math.min(1,value)))
}
