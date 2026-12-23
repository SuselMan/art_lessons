import { GLAZE_ID, GLAZE_VERSION, GLAZE_REF } from '@grafetto/shared'
import { DIGITAL_BRUSHES } from '../src/presets/digitalBrushPresets'
import { installBrushLibrary } from '../src/presets/importedBrushes'

/** Journal tests only need the current material metadata. Browser tests load the real bitmap. */
export function glazePreset(pigment = 100): string {
  const descriptor = {
    ...DIGITAL_BRUSHES[0], id: GLAZE_ID, version: GLAZE_VERSION,
    watercolor: { version: 5 as const, water: 0.95, pigment: 1 },
  }
  installBrushLibrary({
    schemaVersion: 1, assets: [], skipped: [],
    brushes: [{ descriptor, name: 'Glaze', source: 'fixture.kpp', warnings: [] }],
  })
  return `${GLAZE_REF}:water-95:pigment-${pigment}`
}
