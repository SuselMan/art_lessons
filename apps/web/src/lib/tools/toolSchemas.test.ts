import { describe, expect, it } from 'vitest'

import { en } from '../../i18n/core/en'
import { ru } from '../../i18n/core/ru'

import {
  loadToolSettings, saveToolSettings, defaultToolSettings,
  LINER_SIZE_LABELS, linerSizeToPx, stepLinerSize, stepEnumOption,
  TOOL_SCHEMAS, COLOR_CAPABLE_TOOLS, isColorCapableTool, getToolColor,
  MAX_TOOL_SIZE_PX, toolSizeRange, toolGradeOptions, degreesMinutesParse, formatDegreesMinutes,
  type UiToolId, type SettingValueType,
} from './toolSchemas'
import { PENCIL_GRADES } from '../../engine'
import { TRANSFORM_MODES } from '../transform/transformMath'
import { expScale } from './sliderScale'
import type { KeyValueStorage } from '../browser/roomStorage'

function memoryStorage(): KeyValueStorage {
  const map = new Map<string, string>()
  return {
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, value) },
  }
}

describe('toolSchemas load/save', () => {
  it('starts every tool with restrained tilt response where available', () => {
    const defaults = defaultToolSettings()
    for (const [tool, schema] of Object.entries(TOOL_SCHEMAS)) {
      if ('tiltResponse' in schema) {
        expect(defaults[tool as UiToolId].tiltResponse).toBe('restrained')
      }
    }
  })

  it('starts the native pencil at 6 px', () => {
    expect(loadToolSettings(memoryStorage(), 'room1').pencil.size).toBe(6)
  })

  it('falls back to schema defaults when nothing is stored', () => {
    expect(loadToolSettings(memoryStorage(), 'room1')).toEqual(defaultToolSettings())
  })

  it('round-trips a saved value', () => {
    const storage = memoryStorage()
    const settings = defaultToolSettings()
    settings.pencil = { ...settings.pencil, size: 40, opacity: 0.5, grade: '2B' }
    settings.eraser = { ...settings.eraser, size: 60, opacity: 0.8 }
    saveToolSettings(storage, 'room1', settings)
    expect(loadToolSettings(storage, 'room1')).toEqual(settings)
  })

  it('keeps settings scoped per room', () => {
    const storage = memoryStorage()
    const settings = defaultToolSettings()
    settings.pencil = { ...settings.pencil, size: 40 }
    saveToolSettings(storage, 'room1', settings)
    expect(loadToolSettings(storage, 'room2')).toEqual(defaultToolSettings())
  })

  it('clamps an out-of-range numberRange value instead of trusting it', () => {
    const storage = memoryStorage()
    const settings = defaultToolSettings()
    settings.pencil = { ...settings.pencil, size: 99999, opacity: 5 }
    settings.eraser = { ...settings.eraser, size: -10, opacity: -1 }
    saveToolSettings(storage, 'room1', settings)
    const loaded = loadToolSettings(storage, 'room1')
    expect(loaded.pencil.size).toBe(MAX_TOOL_SIZE_PX)
    expect(loaded.pencil.opacity).toBe(1)
    expect(loaded.eraser.size).toBe(1)
    expect(loaded.eraser.opacity).toBe(0)
  })

  it('falls back to the default for a non-numeric field rather than throwing', () => {
    const storage = memoryStorage()
    storage.setItem('al_room_settings:room1', JSON.stringify({
      v: 1, data: { toolSettings: { pencil: { size: 'huge' } } },
    }))
    expect(loadToolSettings(storage, 'room1')).toEqual(defaultToolSettings())
  })

  it('moves the legacy wand override into the selection group and saves the next choice', () => {
    const storage = memoryStorage()
    storage.setItem('al_room_settings:room1', JSON.stringify({
      v: 1, data: { toolSettings: { selection: { shape: 'polygon', wand: true, tolerance: 0.3 } } },
    }))
    const settings = loadToolSettings(storage, 'room1')
    expect(settings.selection).toMatchObject({ shape: 'wand', tolerance: 0.3 })
    expect(settings.selection).not.toHaveProperty('wand')
    settings.selection.shape = 'freehand'
    saveToolSettings(storage, 'room1', settings)
    expect(loadToolSettings(storage, 'room1').selection.shape).toBe('freehand')
  })

  it('falls back to the default for an unknown enum option', () => {
    const storage = memoryStorage()
    storage.setItem('al_room_settings:room1', JSON.stringify({
      v: 1, data: { toolSettings: { pencil: { grade: '9000B' } } },
    }))
    expect(loadToolSettings(storage, 'room1').pencil.grade).toBe(defaultToolSettings().pencil.grade)
  })

  it('ignores malformed JSON', () => {
    const storage = memoryStorage()
    storage.setItem('al_room_settings:room1', '{not json')
    expect(loadToolSettings(storage, 'room1')).toEqual(defaultToolSettings())
  })

  it('falls back to the default for an unrecognized liner size label', () => {
    const storage = memoryStorage()
    storage.setItem('al_room_settings:room1', JSON.stringify({
      v: 1, data: { toolSettings: { liner: { size: '999' } } },
    }))
    expect(loadToolSettings(storage, 'room1').liner.size).toBe(defaultToolSettings().liner.size)
  })
})

describe('toolSizeRange (#336)', () => {
  it('reports the schema range for every tool with a continuous px size', () => {
    for (const toolId of ['pencil', 'colorPencil', 'charcoal', 'marker', 'eraser', 'smudge'] as const) {
      expect(toolSizeRange(toolId)).toEqual({
        min: expect.any(Number) as number,
        max: MAX_TOOL_SIZE_PX,
      })
    }
  })

  it('returns null where there is no numeric size to step — the size hotkeys must not invent one', () => {
    expect(toolSizeRange('liner')).toBeNull() // fixed mm ladder (ADR 003)
    expect(toolSizeRange('ruler')).toBeNull() // no settings at all
    expect(toolSizeRange('eyedropper')).toBeNull()
  })
})

// (#405) Everything selectable draws its settings panel straight from
// TOOL_SCHEMAS (Room's `settingsToolId` is now just the selected tool), so the
// schema has to hold up its end for the four tools that used to be modes.
describe('the selectable tools all have a panel to show (#405)', () => {
  // Every selectable tool having an entry at all is checked from the store's
  // side, in toolSlice.test.ts: the tool lists are the store's (#650).

  it('keeps ruler toggles and grid visibility and color within quick access', () => {
    const quickFields = (toolId: 'ruler' | 'grid') =>
      Object.entries(TOOL_SCHEMAS[toolId]).filter(([, field]) => field.quickAccess).map(([name]) => name)
    const guides = (perspective: boolean) => quickFields('ruler').filter(key =>
      TOOL_SCHEMAS.ruler[key].visibleWhen?.({ perspective }) !== false)
    expect(guides(false)).toEqual(['lock', 'snap'])
    expect(guides(true)).toEqual(['showPerspective', 'perspectiveSnap'])
    expect(quickFields('grid')).toEqual(['show', 'color'])
  })

  // (#445) `lock` is off by default, which is the whole behaviour change: the
  // ruler is a straight edge laid on the paper while it is in hand and taken
  // off again with the next tool, rather than a line left lying across the
  // drawing until someone reselects the ruler to switch it off. Snapping stays
  // on — guiding strokes is still what a locked ruler is for. The grid's
  // `show` governs the overlay under every tool, not only its own, so it
  // starts off too: a room that never asks for a construction grid should not
  // open with one drawn across the paper. (#405 had it on so the grid tool's
  // first press did something visible; that is now just the quick toggle
  // lighting up, until #406 gives the tool a gesture of its own.)
  it('defaults the ruler to unlocked and snapping, and the grid to hidden', () => {
    const defaults = defaultToolSettings()
    expect(defaults.ruler).toEqual({ lock: false, perspective: false, showPerspective: true, perspectiveSnap: true, snap: true })
    expect(defaults.grid).toEqual({ show: false, cellWidth: 0, cellHeight: 0, color: [105 / 255, 112 / 255, 127 / 255] })
  })

  // (#443) The hand is the one selectable tool with nothing to configure, and
  // that is a decision rather than a to-do: panning has no settings. Asserted
  // so that a field arriving here is a deliberate edit — the quick column and
  // the settings tab both key off emptiness (`room.noToolSettings`), so one
  // stray descriptor changes what the panel does, not just what it shows.
  it('gives the hand no settings at all, on purpose', () => {
    expect(TOOL_SCHEMAS.hand).toEqual({})
  })
})

describe('color-capable tools', () => {
  // The guard against COLOR_CAPABLE_TOOLS (a hand-written list, so it can
  // carry a union type) drifting from the schemas it claims to describe —
  // add a tool with a `color` field and forget the list, and this fails.
  it('lists exactly the tools whose schema declares a color field', () => {
    const fromSchemas = (Object.keys(TOOL_SCHEMAS) as UiToolId[])
      .filter(id => Object.values(TOOL_SCHEMAS[id]).some(d => d.valueType.kind === 'color'))
    expect([...COLOR_CAPABLE_TOOLS].sort()).toEqual(fromSchemas.sort())
  })

  it('rejects tools that only modify existing pixels or have no settings', () => {
    expect(isColorCapableTool('eraser')).toBe(false)
    expect(isColorCapableTool('smudge')).toBe(false)
    expect(isColorCapableTool('eyedropper')).toBe(false)
    expect(isColorCapableTool('ruler')).toBe(false)
  })

  it('reads each color tool\'s own slot, not a shared one', () => {
    const settings = defaultToolSettings()
    settings.liner = { ...settings.liner, color: [0.1, 0.2, 0.3] }
    expect(getToolColor(settings, 'liner')).toEqual([0.1, 0.2, 0.3])
    expect(getToolColor(settings, 'pencil')).toEqual(TOOL_SCHEMAS.pencil.color.default)
    expect(getToolColor(settings, 'marker')).toEqual(TOOL_SCHEMAS.marker.color.default)
  })

  it('falls back to the schema default when the stored value is not an RGB triple', () => {
    const settings = defaultToolSettings()
    settings.marker = { ...settings.marker, color: 0.5 }
    expect(getToolColor(settings, 'marker')).toEqual(TOOL_SCHEMAS.marker.color.default)
  })
})

describe('liner size helpers (#243, ADR 003)', () => {
  it('LINER_SIZE_LABELS matches the engine\'s own fixed mm ladder', () => {
    expect(LINER_SIZE_LABELS).toEqual(['0.1', '0.2', '0.3', '0.5', '0.8'])
  })

  describe('linerSizeToPx', () => {
    it('maps every known label to a positive, ascending px diameter', () => {
      const pxValues = LINER_SIZE_LABELS.map(linerSizeToPx)
      expect(pxValues.every(px => px > 0)).toBe(true)
      for (let i = 1; i < pxValues.length; i++) expect(pxValues[i]).toBeGreaterThan(pxValues[i - 1])
    })

    it('falls back to the smallest size for an unrecognized label', () => {
      expect(linerSizeToPx('nonsense')).toBe(linerSizeToPx(LINER_SIZE_LABELS[0]))
    })
  })

  describe('stepLinerSize', () => {
    it('moves one notch up/down the ladder', () => {
      expect(stepLinerSize('0.3', 1)).toBe('0.5')
      expect(stepLinerSize('0.3', -1)).toBe('0.2')
    })

    it('clamps at either end instead of wrapping', () => {
      expect(stepLinerSize(LINER_SIZE_LABELS[0], -1)).toBe(LINER_SIZE_LABELS[0])
      expect(stepLinerSize(LINER_SIZE_LABELS.at(-1)!, 1)).toBe(LINER_SIZE_LABELS.at(-1))
    })

    it('starts from the bottom of the ladder for an unrecognized current value', () => {
      expect(stepLinerSize('nonsense', 1)).toBe(LINER_SIZE_LABELS[1])
    })
  })
})

// (#440) The harder/softer grade hotkeys walk this list, having replaced five
// keys that jumped to five of the fourteen grades.
describe('toolGradeOptions', () => {
  it('reports the full hardness ladder for the tools that have one', () => {
    for (const toolId of ['pencil', 'colorPencil'] as const) {
      expect(toolGradeOptions(toolId)).toEqual([...PENCIL_GRADES])
    }
  })

  it('runs hardest to softest, so -1 is harder', () => {
    expect(PENCIL_GRADES[0]).toBe('6H')
    expect(PENCIL_GRADES.at(-1)).toBe('6B')
  })

  it('returns null where "one notch harder" has nothing to mean', () => {
    expect(toolGradeOptions('charcoal')).toBeNull() // picks a stick, not a grade
    expect(toolGradeOptions('liner')).toBeNull()
    expect(toolGradeOptions('eraser')).toBeNull()
    expect(toolGradeOptions('ruler')).toBeNull()
  })

  it('steps the real ladder end to end without wrapping', () => {
    const grades = toolGradeOptions('pencil')!
    expect(stepEnumOption(grades, 'HB', -1)).toBe('F')
    expect(stepEnumOption(grades, 'HB', 1)).toBe('B')
    expect(stepEnumOption(grades, '6H', -1)).toBe('6H')
    expect(stepEnumOption(grades, '6B', 1)).toBe('6B')
  })
})

describe('option pickers (#335, #391)', () => {
  const selectFields = (Object.keys(TOOL_SCHEMAS) as UiToolId[]).flatMap(toolId =>
    Object.entries(TOOL_SCHEMAS[toolId])
      .filter(([, d]) => d.uiControls[0] === 'select')
      .map(([key, d]) => ({ toolId, key, descriptor: d })),
  )

  it('covers exactly the fields that are picked from a list of choices', () => {
    expect(selectFields.map(f => `${f.toolId}.${f.key}`).sort()).toEqual(
      // Tool *types* — what the tool draws (#335) …
      ['charcoal.type', 'colorPencil.grade', 'marker.nib', 'pencil.grade',
        // … and, since #501, the charcoal stick's, which is the third tool to
        // wear one and the first where the round nib is the shipped default
        // rather than the new option.
        'charcoal.nib',
        // … and the transform tool's working mode (#391), which is a mode
        // rather than a material but is chosen the same way, and the selection
        // tool's way of drawing a region (#446), which is the same again.
        'transform.mode', 'selection.combine',
        // … and the tilt response (#409), on exactly the five tools whose dab
        // geometry reads the tilt curve. Spelled out rather than derived, so
        // adding the field to a sixth tool — a liner, say, whose shape ignores
        // tilt entirely — has to be a deliberate edit here.
        'charcoal.tiltResponse', 'colorPencil.tiltResponse', 'eraser.tiltResponse',
        'pencil.tiltResponse', 'smudge.tiltResponse',
        // … and the pressure response (#454), on the tools whose width
        // actually follows pressure. Same rule as the line above: a further
        // tool getting this field is a deliberate edit here. Watercolor (#468)
        // is the second, and it is the same physical fact both times — a nib or
        // a brush whose contact patch opens under the hand.
        'brushPen.pressureResponse',
        // … and which brush is in hand (#547). Unlike every entry above it,
        // this one does not choose a property *of* a tool — it chooses the tool,
        // because a digital brush is its brush set (ADR 013 §1). It is also the
        // reason the list stops being a list of settings: expect more of these
        // as the set grows, and expect them to be the only select this tool has.
        'digitalBrush.brush',
        // … and the chisel nib's frame of reference (#482, ADR 012 §3). The
        // first select here that answers "relative to what" rather than "which
        // one": it replaced a per-tool boolean and a global app toggle that
        // between them spelled three of these four frames without naming any.
        // … on every tool that wears a chisel — the second since #489, the
        // third since #501. None of those is a second decision: it is the same
        // nib on another tool, so it gets the same question about what its
        // angle is measured against.
        'marker.anchor', 'charcoal.anchor',
        // … and the shape tool's four (#529): which shape it draws, and the
        // three geometric choices its stroke makes — where it sits against the
        // contour, how it turns a corner, how it ends. Each is picked the same
        // way a mode is, and each is drawn rather than named: they are
        // differences between two pictures of the same thing, which is exactly
        // what a word fails to convey.
        'shape.kind', 'shape.strokeAlign', 'shape.strokeJoin', 'shape.cap'].sort(),
    )
  })

  // The picker's whole point is showing what an option draws, so a missing
  // asset is a blank row rather than a visible fallback — worth a test, since
  // the images are picked up from disk by filename (toolTypeImages.ts) and
  // nothing else would notice a renamed or forgotten file. It matters just as
  // much for the mode picker, whose quick-panel button has room for the
  // preview and nothing else.
  it('gives every option of every select field an image, an icon or a curve', () => {
    for (const { toolId, key, descriptor } of selectFields) {
      const { valueType } = descriptor
      expect(valueType.kind).toBe('enumOptions')
      if (valueType.kind !== 'enumOptions') continue
      for (const option of valueType.options) {
        // #409 added the third kind: a response is a function, so its preview
        // is its own curve rather than a picture of a mark. Two samples is the
        // least that draws a line at all (curveGraphPoints returns '' below
        // that) — an option carrying one point would render an empty box, the
        // exact failure this test exists to catch.
        const curve = descriptor.optionCurves?.[option]
        const visual = descriptor.optionImages?.[option] ?? descriptor.optionIcons?.[option]
          ?? (curve && curve.length >= 2 ? 'curve' : undefined)
        expect(visual, `${toolId}.${key} option "${option}" has no image, icon or curve`).toBeTruthy()
      }
    }
  })

  // Grades and mm widths are notation and stay untranslated on purpose; a
  // word is a word in some language, and the schema has to say which key
  // holds it (see SettingField's optionLabel).
  it('translates every option whose value is a word rather than notation', () => {
    for (const option of TRANSFORM_MODES) {
      expect(TOOL_SCHEMAS.transform.mode.optionLabelKeys?.[option], option).toBeTruthy()
    }
  })

  // #501 — the contract ChiselAngleDial actually runs on. Since #489 the dial
  // orbiting the floating panel decides whether to show itself by asking the
  // *settings* of the tool in hand — `nib === 'chisel'` and a numeric `angle` —
  // rather than by matching a list of tool names. That is what let charcoal get
  // the angle ring without a line changing in the dial, and it is also what
  // makes this a real contract: a tool that offers a chisel and forgets the
  // angle field silently loses the ring, with nothing in either file to notice.
  it('gives every tool that offers a chisel an angle and a frame to hold it in', () => {
    const wearsChisel = (Object.keys(TOOL_SCHEMAS) as UiToolId[]).filter(toolId => {
      const nib = TOOL_SCHEMAS[toolId].nib
      return nib?.valueType.kind === 'enumOptions' && nib.valueType.options.includes('chisel')
    })
    expect(wearsChisel.sort()).toEqual(['charcoal', 'marker'])

    for (const toolId of wearsChisel) {
      const angle = TOOL_SCHEMAS[toolId].angle
      const anchor = TOOL_SCHEMAS[toolId].anchor
      expect(angle?.valueType.kind).toBe('numberRange')
      expect(typeof angle?.default).toBe('number')
      expect(anchor?.valueType.kind).toBe('enumOptions')
      // And both hidden for the round nib, which has no angle to show — the
      // other half of the same rule (a control that provably does nothing).
      expect(angle?.visibleWhen?.({ nib: 'chisel' })).toBe(true)
      expect(angle?.visibleWhen?.({ nib: 'bullet' })).toBe(false)
      expect(anchor?.visibleWhen?.({ nib: 'chisel' })).toBe(true)
      expect(anchor?.visibleWhen?.({ nib: 'bullet' })).toBe(false)
    }
  })

  // The same rule pointing the other way, on the setting charcoal's chisel does
  // *not* get: its geometry reads no tilt at all, so the response curve would
  // be a control with nothing behind it.
  it('offers the tilt response only to the charcoal nib that reads tilt', () => {
    const tiltResponse = TOOL_SCHEMAS.charcoal.tiltResponse
    expect(tiltResponse?.visibleWhen?.({ nib: 'bullet' })).toBe(true)
    expect(tiltResponse?.visibleWhen?.({ nib: 'chisel' })).toBe(false)
  })
})

describe('transient settings (#391)', () => {
  // A deliberate list, like the exponential-scale one above: opting a field
  // out of persistence is a product decision per field, so it should be
  // impossible to add one without this test noticing.
  it('exempts session visibility and transform controls', () => {
    const transient = (Object.keys(TOOL_SCHEMAS) as UiToolId[]).flatMap(toolId =>
      Object.entries(TOOL_SCHEMAS[toolId]).filter(([, d]) => d.transient).map(([key]) => `${toolId}.${key}`))
    expect(transient.sort()).toEqual(['ruler.showPerspective', 'transform.keepProportions', 'transform.mode'])
  })

  it('starts a transient field at its default however the room was left', () => {
    const storage = memoryStorage()
    const settings = defaultToolSettings()
    settings.transform = { mode: 'rotateSkew', keepProportions: false }
    settings.pencil = { ...settings.pencil, size: 40 }
    saveToolSettings(storage, 'room1', settings)

    const loaded = loadToolSettings(storage, 'room1')
    expect(loaded.transform).toEqual(defaultToolSettings().transform)
    expect(loaded.pencil.size).toBe(40) // …while its neighbours are still remembered
  })

  it('never writes a transient field to storage at all', () => {
    const storage = memoryStorage()
    const settings = defaultToolSettings()
    settings.transform = { mode: 'rotateSkew', keepProportions: false }
    saveToolSettings(storage, 'room1', settings)
    expect(storage.getItem('al_room_settings:room1')).not.toContain('rotateSkew')
  })

  // The other half of the same guarantee: a value left behind by a build that
  // predates the flag (or by a field that stops being transient later) must
  // not come back to life on load.
  it('ignores a transient value already sitting in storage', () => {
    const storage = memoryStorage()
    storage.setItem('al_room_settings:room1', JSON.stringify({
      v: 1, data: { toolSettings: { transform: { mode: 'rotateSkew' } } },
    }))
    expect(loadToolSettings(storage, 'room1').transform.mode).toBe('free')
  })

})

describe('degreesMinutesParse (#335)', () => {
  it('round-trips what formatDegreesMinutes produces', () => {
    for (const deg of [0, 45, 45.5, 180.25, 359.75]) {
      expect(degreesMinutesParse(formatDegreesMinutes(deg))).toBeCloseTo(deg, 6)
    }
  })

  it('reads a bare number as degrees', () => {
    expect(degreesMinutesParse('45')).toBe(45)
    expect(degreesMinutesParse('45.5')).toBe(45.5)
    expect(degreesMinutesParse('45,5')).toBe(45.5)
  })

  it('adds arc-minutes to the degrees when both are given', () => {
    expect(degreesMinutesParse('45°30′')).toBe(45.5)
    expect(degreesMinutesParse('45° 30')).toBe(45.5)
  })

  it('returns null when there is no number to read', () => {
    expect(degreesMinutesParse('')).toBeNull()
    expect(degreesMinutesParse('°′')).toBeNull()
  })
})

describe('quick-column labels (#543)', () => {
  // Every slider in the rail is captioned by its own name — a bare vertical bar
  // with a number over it says nothing, and three of them in a row (a shape's
  // stroke width, corner radius and star points) say nothing three times.
  //
  // The rail is 56px wide and the caption gets two lines of 9px, which is about
  // ten characters a line. So the constraint is real and belongs in a test:
  // what breaks is not the build but a name silently clipped mid-word on a
  // tablet, in one language only.
  const LABEL_BUDGET = 22

  const quickSliders = (Object.keys(TOOL_SCHEMAS) as UiToolId[]).flatMap(toolId =>
    Object.entries(TOOL_SCHEMAS[toolId])
      .filter(([, d]) => d.quickAccess && d.uiControls[0] === 'slider')
      .map(([key, d]) => ({ toolId, key, nameKey: d.nameKey })),
  )

  it('captions every quick-access slider', () => {
    expect(quickSliders.length).toBeGreaterThan(0)
    for (const { toolId, key, nameKey } of quickSliders) {
      expect(nameKey, `${toolId}.${key} has no name to show`).toBeTruthy()
    }
  })

  it('keeps every caption short enough to read in the rail, in both languages', () => {
    const tooLong: string[] = []
    for (const { toolId, key, nameKey } of quickSliders) {
      for (const [locale, dict] of [['en', en], ['ru', ru]] as const) {
        // Field names are plain strings; the plural forms in the dictionary
        // belong to counted messages, none of which label a control.
        const text = dict[nameKey]
        if (typeof text !== 'string') throw new Error(`${nameKey} is not a plain string`)
        if (text.length > LABEL_BUDGET) tooLong.push(`${toolId}.${key} (${locale}): "${text}"`)
      }
    }
    expect(tooLong).toEqual([])
  })
})

describe('slider scales (#390)', () => {
  const numberFields = (Object.keys(TOOL_SCHEMAS) as UiToolId[]).flatMap(toolId =>
    Object.entries(TOOL_SCHEMAS[toolId])
      .filter(([, d]) => d.valueType.kind === 'numberRange')
      .map(([key, d]) => ({ toolId, key, valueType: d.valueType as Extract<SettingValueType, { kind: 'numberRange' }> })),
  )

  // expScale takes a logarithm of min, so a field that picks it with min <= 0
  // silently falls back to linear rather than failing — which would be a
  // scale quietly not applying, the kind of thing nothing else notices.
  it('only puts an exponential scale on a range a logarithm can take', () => {
    for (const { toolId, key, valueType } of numberFields) {
      if (valueType.scale !== expScale) continue
      expect(valueType.min, `${toolId}.${key} is exponential but starts at ${valueType.min}`).toBeGreaterThan(0)
      expect(valueType.max).toBeGreaterThan(valueType.min)
    }
  })

  // Which fields are exponential is a deliberate list, not a property of the
  // numbers: every continuous px size, and nothing else. Opacity's min is 0
  // (no logarithm) and percentages/degrees are linear by meaning.
  it('makes exactly the continuous px size fields exponential', () => {
    const exponential = numberFields.filter(f => f.valueType.scale === expScale).map(f => `${f.toolId}.${f.key}`)
    expect(exponential.sort()).toEqual([
      // (#510) The annotation pen's width is a canvas-unit size like the brush
      // widths above, and gets the scale for the same reason: the useful part
      // of the range is bunched at the bottom.
      //
      // (#509 v2) Its text counterpart deliberately is *not* here. A note's
      // size is in screen pixels — the bubble is interface, not a mark — so the
      // range is 11..28, the range of readable body copy. A logarithm over a
      // range that narrow is indistinguishable from a straight line, and the
      // scale is claimed by this list to mean something.
      'annotatePen.size',
      // (#529) A shape's stroke width is a continuous px size like the brush
      // widths here and belongs to this list for the same reason: it runs
      // 0.5..200 and everything anyone reaches for is in the first tenth of
      // that. (The list is in sorted order, which is why it is interleaved
      // rather than appended.)
      'brushPen.size', 'charcoal.size', 'colorPencil.size', 'digitalBrush.size', 'eraser.size',
      'marker.size', 'pencil.size', 'shape.strokeWidth', 'smudge.size',
    ])
  })

  it('leaves every other numeric field on the default linear scale', () => {
    for (const { toolId, key, valueType } of numberFields) {
      // The two field names that mean "a continuous size in canvas pixels" —
      // see the list above, which is where *which* tools have them is pinned
      // down. Everything else (percent, degrees, counts) is linear by meaning.
      if (key === 'size' || key === 'strokeWidth') continue
      expect(valueType.scale, `${toolId}.${key} should be linear`).toBeUndefined()
    }
  })
})
