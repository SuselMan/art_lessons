import type {BrushDescriptor} from './brushes.js'

export function isBrushSequentialOpacityFlowCompatible(brush: BrushDescriptor): boolean {
  const {tip, behavior} = brush
  const procedural = tip.kind === 'procedural' &&
    (tip.profile?.kind === 'standard' || tip.profile?.kind === 'radialCurveSoftness' || tip.profile?.kind === 'curveRectangleSoftness' ||
      tip.profile?.kind === 'radialCurve' || tip.profile?.kind === 'curveRectangle')
  const gaussian = tip.kind === 'round' && tip.profile?.kind === 'gaussian' ||
    tip.kind === 'procedural' && tip.profile?.kind === 'gaussian2D'
  if (!behavior || brush.version < 33 || brush.model !== 'stamp' || brush.paperInteraction !== 0 ||
      (!procedural && !gaussian) || tip.aspect !== 1 || tip.rotation !== 'fixed') return false
  if (['mixer','wet','texture','spray','sketch','bristle','curveTrace','hatching','grid',
    'particle','experiment','dyna','deform','filter','clone','mypaint','tangentNormal','markerComposite']
    .some(key => brush[key as keyof BrushDescriptor] !== undefined)) return false
  if (['mask','animation','color','material','alphaThreshold','autoNoise','autoShape','generatorSize','imageSampling','sourceGeometry']
    .some(key => tip[key as keyof typeof tip] !== undefined)) return false
  if (Object.keys(behavior).some(key => !['version','rendering','spacing','modulations','precision','sequentialRandom','speedInput','scatter','strokeInput','rotation'].includes(key) && !(procedural && key === 'softness'))) return false
  if (behavior.rendering?.blendMode !== 'normal') return false
  const input = behavior.strokeInput
  if (input && (brush.version < 34 || input.version !== 1 || input.initialDirection !== 'cursorHistory' ||
      input.fanCorners !== undefined)) return false
  const scatter = brush.scatter
  if (scatter || behavior.scatter) {
    const placement = behavior.scatter
    if (!scatter || !placement || scatter.count !== 1 || scatter.scale !== 1 ||
        scatter.sizeJitter !== 0 || scatter.angleJitter !== 0 || scatter.flowJitter !== 0 ||
        !['xyUniform','pathUniform','normalUniform'].includes(placement.placement ?? '') ||
        placement.bothAxes !== (placement.placement === 'xyUniform') ||
        placement.placement !== 'xyUniform' && !input ||
        placement.countJitter !== 0 || (placement.roundnessJitter ?? 0) !== 0) return false
  }
  let draws = 0
  const rotation = behavior.rotation
  if (rotation) {
    const composition = rotation.composition
    if (!composition || rotation.follow !== 0 || rotation.random !== 'none' ||
        rotation.azimuth || rotation.projection || rotation.flipX || rotation.flipY ||
        composition.absolute && !input) return false
    const leaves = [...composition.additive, ...(composition.scaling ?? [])]
    if (leaves.some(leaf => leaf.combine || leaf.jitter !== 0 || leaf.control === 'random' && leaf.randomSource)) return false
    draws = leaves.filter(leaf => leaf.control === 'random').length
    if (draws > 1) return false
  }
  const options = Object.entries(behavior.modulations ?? {})
  if (options.some(([target]) => target === 'spacing')) return false
  if (behavior.spacing?.dynamics?.length) options.push(['spacing', behavior.spacing.dynamics])
  for (const [target, controls] of options) {
    if ((target !== 'spacing' && target !== 'size' && target !== 'roundness' && target !== 'opacity' && target !== 'flow' && target !== 'softness' && !(target === 'scatter' && scatter)) || !controls.length) return false
    const combine = controls[0].combine
    const trailing = controls.slice(1)
    if (combine && (controls[0].jitter !== 0 ||
        trailing.length > 0 && (target !== 'roundness' || trailing.length !== 1 || trailing[0].control !== 'off') ||
        combine.policy && !(target === 'scatter' && combine.policy === 'native-scatter-v1'))) return false
    const leaves = combine ? [...combine.scaling, ...combine.additive, ...trailing] : controls
    if (leaves.some(leaf => leaf.combine || leaf.jitter !== 0 || leaf.control === 'random' && leaf.randomSource)) return false
    const optionDraws = leaves.filter(leaf => leaf.control === 'random').length
    if (optionDraws > 1) return false
    draws += optionDraws
  }
  return draws > 0
}
