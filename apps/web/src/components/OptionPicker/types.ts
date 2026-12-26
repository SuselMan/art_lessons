import type { LayerBlendMode } from '@grafetto/shared'
import type { IconName } from '../../icons/iconNames'
/** One choice in a tool-type picker (#335) — a pencil grade, a charcoal type,
 *  a marker nib. Built by the call site from a schema descriptor's
 *  `enumOptions` plus its `optionPreviews`/`optionIcons`, so this component
 *  family never imports the schema itself. */
export interface PickerOption {
  /** Optional trailing command supplied by the product. */
  action?: () => void
  favoriteReference?: string
  value: string
  /** Already translated — the schema stores a TranslationKey, the caller
   *  resolves it (see SettingField). */
  label: string
  /** URL of a sample-stroke image (`assets/tool-types/…`). */
  image?: string
  /** Author artwork shown whole, independently from rendered stroke samples. */
  thumbnail?: string
  /** (#544) URL of a photograph of the *tool itself* (`assets/tools/…`) —
   *  what the drawing-tool chooser shows, where the options are materials
   *  rather than settings of one material.
   *
   *  Its own field rather than a second use of `image` because the two are
   *  drawn by opposite rules: a stroke is shown at ~1/3 scale on paper, so
   *  its grain survives, and is allowed to run past the edge of the box; a
   *  pencil has to fit in the box whole, on nothing, or it is not a picture
   *  of a pencil. Folding both into one field would mean a boolean beside it
   *  saying which — which is the same fork with a worse name. */
  photo?: string
  /** Enlarge a full-length tool photograph and crop around its working tip. */
  photoTipScale?: number
  /** Icon name for `<Icon>`, for options a photo of a stroke doesn't suit —
   *  the marker's two nibs, which differ in tip shape, not in tone. */
  icon?: IconName
  blendMode?: LayerBlendMode
  /** (#409) A line graph, for an option that *is* a curve — the tilt response.
   *  Normalized 0..1 samples, evenly spaced left to right, 0 at the bottom.
   *  Deliberately plain numbers rather than anything tilt-shaped: this
   *  component family draws the line and knows nothing about what the axes
   *  mean (see tiltResponseCurves.ts, which owns that). */
  curve?: readonly number[]
  /** (#573) Already-translated heading this option is listed under. Options
   *  arrive in display order; a change of group between neighbours starts a
   *  new section. A list where any option has one is drawn as a grid of
   *  sections rather than one long column. */
  group?: string
}
