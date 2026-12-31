import { useBoardThumbnail } from '../../lib/browser/useBoardThumbnail'
import { api } from '../../lib/api/api'
import { useOnlineStatus } from '../../lib/browser/useOnlineStatus'
import { useAuth } from '../../lib/api/authState'
import { localAuthor } from '../../lib/browser/localAuthor'
import { useConfirmDialog } from '../../components/ConfirmDialog/useConfirmDialog'
import { importBoardFile, localBoards, saveDraft } from '../Room/net/localBoard'
import type { CreatorNavState } from '../Room/net/joinFlow'
import { LegalFooter } from '../../components/LegalFooter'
import { Button } from '../../components/Button'
import { Notice } from '../../components/Notice'
import { BrushSetPicker } from '../../components/BrushGallery/BrushSetPicker'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { nanoid } from 'nanoid'
import {
  DEFAULT_BRUSH_SELECTION, DEFAULT_PAPER_COLORS, PAPER_COARSENESS,
  type ClassVisibility, type PaperCoarseness, type PaperType, type ToggleableTool,
} from '@grafetto/shared'
import { hexToRgb, rgbToHex } from '../../lib/browser/color'
import { preloadRoomPage } from '../Room/roomChunk'
import { useDismissOnOutside } from '../../lib/input/useDismissOnOutside'
import { probeWebGL } from '../../lib/browser/webgl'
import { useT, type TFunction, type TranslationKey } from '../../i18n'
import { PaperPreview } from '../../components/PaperPreview'
import { AppHeader } from '../../components/AppHeader'
import { OptionGroup } from '../../components/OptionGroup'
import { readPaperColors, rememberPaperColor } from '../../lib/browser/paperColors'
import { ColorPicker } from '../../components/ColorPicker'
import {
  EMPTY_ROOM_ACCESS_DRAFT, RoomAccessControl, type RoomAccessDraft,
} from '../../components/RoomAccessControl'
import { ToolSetPicker } from '../../components/ToolSetPicker'
import { Switch } from '../../components/Switch'
import { ClassVisibilityField } from '../../components/ClassVisibilityField'
import { Icon } from '../../components/Icon'
import { TextInput } from '../../components/TextInput'
import styles from './CreateRoom.module.css'

// (#211 epic, #215) MyLessons hands this off via `<Link state={{ folderId }}>`
// when "New room" is clicked while a folder is open — carried through to
// Room/index.tsx's create_room ack so the freshly created room gets filed
// into that folder immediately (see CreatorNavState.folderId there).
interface CreateRoomNavState {
  folderId?: string
}

// (#548) Three decisions, three tabs. They used to be one column, which grew
// past what a page can hold as access control (#232) and then the toolset
// landed on it — and they are genuinely separate: what the paper is, who gets
// in, and what is on the desk.
type CreateTab = 'general' | 'access' | 'tools'

type SizePreset = 'a4' | 'a3' | 'a2' | 'square' | '16:9' | 'custom' | 'infinite'

type Orientation = 'portrait' | 'landscape'

interface SizeOption {
  id: SizePreset
  /** Paper format names (A4, 16:9) are international notation and stay as
   *  they are; the two options that are ordinary words carry a translation
   *  key instead (#208). */
  label?: string
  labelKey?: TranslationKey
  width: number
  height: number
  // Clicking an already-selected rotatable card flips the orientation
  // (see handleSizeClick). Only the paper formats rotate: Square is a no-op
  // at 1:1, "16:9" would have to relabel itself to stay honest, and Custom
  // takes explicit width/height from the creator anyway.
  rotatable?: boolean
}

const SIZE_OPTIONS: SizeOption[] = [
  { id: 'a4',     label: 'A4',                    width: 1240, height: 1754, rotatable: true },
  { id: 'a3',     label: 'A3',                    width: 1754, height: 2480, rotatable: true },
  { id: 'a2',     label: 'A2',                    width: 2480, height: 3508, rotatable: true },
  { id: 'square', labelKey: 'create.size.square', width: 1500, height: 1500 },
  { id: '16:9',   label: '16:9',                  width: 1920, height: 1080 },
  { id: 'custom', labelKey: 'create.size.custom', width: 0,    height: 0    },
]

function sizeOptionLabel(opt: SizeOption, t: TFunction): string {
  return opt.labelKey ? t(opt.labelKey) : opt.label ?? ''
}

// Presets above are stored portrait (width < height); landscape swaps them.
// Orientation is one global value rather than per-card state, so a creator who
// picked landscape A4 and then switches to A3 gets landscape A3 — the choice
// follows them across formats instead of resetting on every click.
function resolveSize(opt: SizeOption, orientation: Orientation): { width: number; height: number } {
  if (!opt.rotatable || orientation === 'portrait') return { width: opt.width, height: opt.height }
  return { width: opt.height, height: opt.width }
}

// (#333) One row, one axis: how much tooth. There was briefly a second
// axis — fibre character — with its own modal, back when the grain was
// procedural and another axis cost nothing; all nine of those came from the
// same synthetic noise and none read as paper. A future paper is a new
// stock, which belongs in this row, not behind a second choice.
// (#208) The picker's own vocabulary lives in the web dictionary rather than
// in `PAPER_*_LABELS` from @grafetto/shared: these are UI copy, and shared
// is the frontend/backend contract, not a home for one client's
// translations. `.grain` is the lowercase noun phrase used mid-sentence in
// the modal title — Russian can't derive it by lowercasing the standalone
// label the way English can.
const COARSENESS_KEYS: Record<PaperCoarseness | 'flat', {
  label: TranslationKey
  desc: TranslationKey
}> = {
  coarse: { label: 'paper.coarseness.coarse', desc: 'paper.coarseness.coarse.desc' },
  medium: { label: 'paper.coarseness.medium', desc: 'paper.coarseness.medium.desc' },
  fine:   { label: 'paper.coarseness.fine',   desc: 'paper.coarseness.fine.desc' },
  flat:   { label: 'paper.coarseness.flat',   desc: 'paper.coarseness.flat.desc' },
}

/** Flat sits in the row rather than off on its own: it has no grain to be
 *  coarse or fine about, but perceptually it *is* that axis's end stop, so
 *  the row reads as "how much tooth — strong / moderate / barely / none". */
const COARSENESS_ROW: readonly (PaperCoarseness | 'flat')[] = [...PAPER_COARSENESS, 'flat']


/** One card in either row. Deliberately a <button> rather than the bare div
 *  this used to be — the picker is a real choice and has to be reachable
 *  from the keyboard. */
function PaperCard({ type, label, desc, selected, bgColorHex, onSelect }: {
  type: PaperType
  label: string
  desc: string
  selected: boolean
  bgColorHex: string
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      className={clsx(styles.paperCard, selected && styles.selected)}
      aria-pressed={selected}
      onClick={onSelect}
    >
      <div className={styles.paperPreviewWrap}>
        <PaperPreview type={type} bgColorHex={bgColorHex} />
      </div>
      <div className={styles.paperInfo}>
        <div className={styles.paperName}>{label}</div>
        <div className={styles.paperDesc}>{desc}</div>
      </div>
    </button>
  )
}

function SizeIcon({ width, height }: { width: number; height: number }) {
  const BOX = 38
  const aspect = width / height
  let rw: number, rh: number
  if (aspect >= 1) { rw = BOX; rh = Math.round(BOX / aspect) }
  else             { rh = BOX; rw = Math.round(BOX * aspect) }
  return (
    <div className={styles.sizeIconWrap}>
      <div className={styles.sizeRect} style={{ width: rw, height: rh }} />
    </div>
  )
}

export function CreateRoom() {
  const t = useT()
  const navigate = useNavigate()
  const location = useLocation()
  const { folderId } = (location.state as CreateRoomNavState | undefined) ?? {}
  const [customBrushReferences, setBrushReferences] = useState<string[]>()
  const [defaults, setDefaults] = useState(DEFAULT_BRUSH_SELECTION)
  useEffect(() => {
    void api('GET /api/brush-gallery/defaults').then(({ references }) => setDefaults(references)).catch(() => {
      // Older servers only advertise the native set.
    })
  }, [])
  const brushReferences = customBrushReferences ?? defaults
  const [roomName,    setRoomName]    = useState('')
  // (#426) `fine` rather than `coarse`. Keep this in step with
  // DEFAULT_LAST_PAPER in stores/settingsStore.ts — that constant exists only
  // to guess, before anything is open, which ~4 MB texture to start
  // downloading, and it guesses by assuming it knows this value.
  const { me } = useAuth()
  const [paper,       setPaper]       = useState<PaperType>('fine')
  const offline = !useOnlineStatus() || !me
  const [saved, setSaved] = useState<Awaited<ReturnType<typeof localBoards>>>([])
  useEffect(() => {
    const author = me?.userId ?? localAuthor()
    setSaved([])
    let active = true
    if (author) void localBoards(author).then(boards => {
      if (active && author === localAuthor()) setSaved(boards.filter(b => offline || b.draft))
    }).catch(() => {})
    return () => { active = false }
  }, [offline, me?.userId])
  // null = "follow the selected texture's own default" (DEFAULT_PAPER_COLORS
  // below); becomes a concrete RGB the moment the creator touches the picker,
  // and from then on stays fixed regardless of which texture card is picked.
  const authorId = me?.userId ?? localAuthor()
  const history = useMemo(() => readPaperColors(authorId), [authorId])
  const [chosenColor, setPaperColor] = useState<[number, number, number] | null>()
  const paperColor = chosenColor !== undefined ? chosenColor
    : history.followPaper || !history.colors[0] ? null : hexToRgb(history.colors[0])
  const [colorPickerOpen, setColorPickerOpen] = useState(false)
  const colorPickerRef = useRef<HTMLDivElement>(null)
  const [sizePreset,  setSizePreset]  = useState<SizePreset>('a3')
  const [orientation, setOrientation] = useState<Orientation>('portrait')
  const [customW,     setCustomW]     = useState('1920')
  const [customH,     setCustomH]     = useState('1080')
  const [tab,         setTab]         = useState<CreateTab>('general')
  // (#232) Who may enter, decided here rather than only after the fact in the
  // access panel — inviting three students is part of setting a lesson up,
  // not a follow-up chore.
  //
  // (#548) Collected by RoomAccessControl itself, in draft mode: the same
  // panel the room's own settings use, so the two cannot drift into disagreeing
  // about what an invite list is.
  const [access,      setAccess]      = useState<RoomAccessDraft>(EMPTY_ROOM_ACCESS_DRAFT)
  const [voiceEnabled, setVoiceEnabled] = useState(true)
  // (#548) Which tools the room offers. `undefined` = all of them, and that is
  // what gets stored — never a list of all fifteen, or the next tool this app
  // ships would be excluded from every room created today.
  const [enabledTools, setEnabledTools] = useState<ToggleableTool[] | undefined>(undefined)
  // (#595) Whether students will see each other's work in class — carried on
  // the room like the toolset, and changeable later from the room's settings.
  const [classVisibility, setClassVisibility] = useState<ClassVisibility>('teacher_only')
  const [error,       setError]       = useState<string | null>(null)
  // (#351) Set once the form has handed off to `navigate` and the page is
  // waiting to be replaced. Not a network request — creating a room is purely
  // local (see handleSubmit) — but the Room chunk still has to load, and
  // react-router keeps this page on screen for the whole of it. Without this
  // the only feedback for the click is the URL, and the button reads as dead.
  const [entering,    setEntering]    = useState(false)

  // (#351) The chunk that click will need, fetched while the creator is still
  // choosing a size — see lib/api/roomChunk.ts. Nothing depends on it having
  // finished; it only decides whether the wait above is seconds or nothing.
  useEffect(preloadRoomPage, [])

  const resolvedPaperColorHex = paperColor ? rgbToHex(paperColor) : DEFAULT_PAPER_COLORS[paper]

  useDismissOnOutside(colorPickerOpen, colorPickerRef, () => setColorPickerOpen(false), { dismissOnTouch: false })

  function toggleOrientation() {
    setOrientation(o => (o === 'portrait' ? 'landscape' : 'portrait'))
  }

  // First click selects; clicking the already-selected card rotates it. The
  // rotate badge on the selected card is what makes that second click
  // discoverable — it fires this same toggle.
  function handleSizeClick(opt: SizeOption) {
    if (sizePreset === opt.id && opt.rotatable) {
      toggleOrientation()
      return
    }
    setSizePreset(opt.id)
  }

  async function enter(path: string, { state }: { state: CreatorNavState }) {
    const draft = offline || !navigator.onLine
    if (draft) {
      const author = localAuthor()
      if (!author || state.password || state.invites?.length) {
        setEntering(false)
        setError(t('create.needsNetwork'))
        return
      }
      try { await saveDraft(state, author) } catch {
        setEntering(false)
        setError(t('create.storageFailed'))
        return
      }
    }
    rememberPaperColor(authorId, paperColor ? resolvedPaperColorHex : null)
    // A stale history entry must never recreate a draft as a different user.
    navigate(path, draft ? undefined : { state })
  }

  const { confirm: confirmImport } = useConfirmDialog()
  const projectInput = useRef<HTMLInputElement>(null)
  async function openProject(file: File) {
    if (file.name.toLowerCase().endsWith('.psd') && !await confirmImport({
      title: t('create.openProject'), message: t('create.psdWarning'), confirmLabel: t('create.openCopy'),
    })) return
    setEntering(true)
    setError(null)
    try {
      if (!authorId) throw Error('Missing local profile')
      const id = await importBoardFile(file, authorId, () => confirmImport({
        title: t('create.openProject'), message: t('create.onlineProject'), confirmLabel: t('create.openCopy'),
      }))
      if (!id) { setEntering(false); return }
      navigate('/room/' + id)
    } catch {
      setError(t('create.projectError'))
      setEntering(false)
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    // A second submit would mint a second room id and navigate again, while
    // the first navigation is still resolving and this page is still on
    // screen — precisely the double-click the missing feedback invited.
    if (entering) return
    setError(null)

    // (#570) Before an id is minted, let alone navigated to: the room is only
    // sent to the server once Room has its engine up, and a browser that
    // cannot give one would leave the reader on `/room/<id>` holding a link
    // to a room that never existed — and then sending that link around.
    // Asked on submit rather than on mount so the form stays usable to read
    // and the answer is as fresh as it can be.
    const webgl = probeWebGL()
    if (!webgl.ok) {
      setError(t('create.error.noWebgl'))
      return
    }

    const name = roomName.trim() || t('create.untitled')

    const id = nanoid(8)
    // Handed to Room via navigation state (not localStorage) so it reaches
    // only this tab/browser — a joiner opening the same room link on another
    // device has no creator state and goes through the join gate instead.
    const pw = access.password ?? undefined
    // (#548) Each address was checked as it was added (see
    // useRoomAccessSource), so there is nothing left to validate here — the
    // list is either empty or already well-formed. Only the mode decides
    // whether it is worth sending; the server normalizes and dedups it (#226).
    const accessPayload = {
      accessMode: access.accessMode,
      invites: access.accessMode === 'invite_only' ? access.invites : [],
    }

    if (sizePreset === 'infinite') {
      setEntering(true)
      void enter(`/room/${id}`, {
        state: {
          room: { id, name, paper, paperColor: resolvedPaperColorHex, infinite: true, enabledTools, classVisibility, voiceEnabled },
          password: pw, folderId, ...accessPayload,
        },
      })
      return
    }

    let width: number, height: number
    if (sizePreset === 'custom') {
      width  = parseInt(customW)
      height = parseInt(customH)
      if (!width || !height || width < 100 || height < 100 || width > 4096 || height > 4096) {
        setError(t('create.error.customSize'))
        return
      }
    } else {
      const preset = SIZE_OPTIONS.find(s => s.id === sizePreset)!
      const resolved = resolveSize(preset, orientation)
      width  = resolved.width
      height = resolved.height
    }

    // After the size validation above, never before it — a rejected custom
    // size leaves the form usable rather than stuck behind a disabled button.
    setEntering(true)
    void enter(`/room/${id}`, {
      state: {
        room: {
          id, name, paper, paperColor: resolvedPaperColorHex, infinite: false,
          canvasWidth: width, canvasHeight: height, enabledTools, classVisibility, voiceEnabled,
        },
        password: pw,
        brushReferences: customBrushReferences,
        folderId,
        ...accessPayload,
      },
    })
  }

  // (#548) What the other two tabs currently hold, in one line each. Built
  // here rather than inside the rows so the sentence is one expression: mode,
  // then password, then the invite list if it is doing anything.
  const accessSummary = [
    t(access.accessMode === 'invite_only' ? 'access.mode.inviteOnly' : 'access.mode.anyoneWithLink'),
    t(access.password ? 'create.summary.password.on' : 'create.summary.password.off'),
    ...(access.accessMode === 'invite_only' && access.invites.length > 0
      ? [t('create.summary.invites', { n: access.invites.length })]
      : []),
  ].join(' · ')

  const infiniteNotice = sizePreset === 'infinite'
    ? <Notice variant="warning" role="status" message={t('create.size.infiniteBrushes')} />
    : null
  const toolsSummary = sizePreset === 'infinite'
    ? t('create.size.standardBrushes')
    : t('gallery.count', { n: brushReferences.length })

  // (#548) The first tab: what the picture itself is. Held in a variable
  // rather than inline, because OptionGroup takes each tab's content as a
  // prop — the alternative is three components that would each need the
  // whole of this page's state passed down.
  const generalTab = (
    <div className={styles.tabBody}>
      {/* Room name */}
      <div className={styles.section}>
        <TextInput
          label={t('create.roomName')}
          type="text"
          placeholder={t('create.untitled')}
          maxLength={50}
          value={roomName}
          onChange={e => setRoomName(e.target.value)}
        />
      </div>

      {/* Paper texture */}
      <div className={styles.section}>
        <div className={styles.paperSectionHeader}>
          <div className={styles.label}>{t('create.paperSection')}</div>
          <div className={styles.colorPickerAnchor} ref={colorPickerRef}>
            <button
              type="button"
              className={styles.colorSwatchTrigger}
              style={{ background: resolvedPaperColorHex }}
              aria-label={t('create.paperColor')}
              aria-haspopup="dialog"
              aria-expanded={colorPickerOpen}
              onClick={() => setColorPickerOpen(o => !o)}
            />
            {colorPickerOpen && (
              <div role="dialog" aria-label={t('create.paperColor')} className={styles.colorPopover} onClick={e => e.stopPropagation()}>
                <ColorPicker
                  value={paperColor ?? hexToRgb(DEFAULT_PAPER_COLORS[paper])}
                  onClose={() => setColorPickerOpen(false)}
                  recentColors={history.colors}
                  onChange={setPaperColor}
                />
                {paperColor && (
                  <button type="button" className={styles.colorReset} onClick={() => setPaperColor(null)}>
                    {t('create.useDefaultColor')}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        {/* How much tooth. Flat is the end stop of this axis. */}
        <div className={styles.paperCards}>
          {COARSENESS_ROW.map(row => (
            <PaperCard
              key={row}
              type={row}
              label={t(COARSENESS_KEYS[row].label)}
              desc={t(COARSENESS_KEYS[row].desc)}
              selected={paper === row}
              bgColorHex={resolvedPaperColorHex}
              onSelect={() => setPaper(row)}
            />
          ))}
        </div>

      </div>

      {/* Canvas size */}
      <div className={styles.section}>
        <div className={styles.label}>{t('create.canvasSize')}</div>
        <div className={styles.sizeCards}>
          {SIZE_OPTIONS.map(opt => {
            const { width, height } = resolveSize(opt, orientation)
            const selected = sizePreset === opt.id
            return (
            <div
              key={opt.id}
              className={clsx(styles.sizeCard, selected && styles.selected)}
              onClick={() => handleSizeClick(opt)}
            >
              {selected && opt.rotatable && (
                // Duplicates the card's own second-click toggle on purpose:
                // the gesture is the shortcut, this is the thing that tells
                // you the gesture exists (and gives it a keyboard path).
                <button
                  type="button"
                  className={styles.rotateBadge}
                  title={t(orientation === 'portrait' ? 'create.rotateToLandscape' : 'create.rotateToPortrait')}
                  aria-label={t(orientation === 'portrait' ? 'create.rotateToLandscape' : 'create.rotateToPortrait')}
                  onClick={e => { e.stopPropagation(); toggleOrientation() }}
                >
                  <Icon name="rotate_90_degrees_cw" />
                </button>
              )}
              {opt.id !== 'custom' ? (
                <SizeIcon width={width} height={height} />
              ) : (
                <div className={styles.sizeIconWrap}>
                  <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <rect x="2" y="2" width="10" height="10" rx="1" stroke="currentColor" strokeOpacity="0.5" strokeWidth="1.5" fill="none"/>
                    <rect x="16" y="2" width="10" height="10" rx="1" stroke="currentColor" strokeOpacity="0.5" strokeWidth="1.5" fill="none"/>
                    <rect x="2" y="16" width="10" height="10" rx="1" stroke="currentColor" strokeOpacity="0.5" strokeWidth="1.5" fill="none"/>
                    <rect x="16" y="16" width="10" height="10" rx="1" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" strokeDasharray="3 2" fill="none"/>
                  </svg>
                </div>
              )}
              <div className={styles.sizeName}>{sizeOptionLabel(opt, t)}</div>
              {opt.id !== 'custom' && (
                <div className={styles.sizeDims}>{width} × {height}</div>
              )}
            </div>
            )
          })}
          <button
            type="button"
            aria-pressed={sizePreset === 'infinite'}
            className={clsx(styles.sizeCard, sizePreset === 'infinite' && styles.selected)}
            onClick={() => setSizePreset('infinite')}
          >
            <div className={styles.sizeIconWrap}>
              <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path
                  d="M8 14c0-2.5 1.8-4.5 4-4.5s3 2 4 4.5s2 4.5 4 4.5s4-2 4-4.5s-1.8-4.5-4-4.5s-3 2-4 4.5s-2 4.5-4 4.5s-4-2-4-4.5Z"
                  stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.5" fill="none"
                />
              </svg>
            </div>
            <div className={styles.sizeName}>{t('create.size.infinite')}</div>
          </button>
          {infiniteNotice && <div className={styles.infiniteNotice}>{infiniteNotice}</div>}
        </div>

        {sizePreset === 'custom' && (
          <div className={styles.customRow}>
            <TextInput
              type="number"
              min={100}
              max={4096}
              aria-label={t('create.width')}
              placeholder={t('create.width')}
              value={customW}
              onChange={e => setCustomW(e.target.value)}
            />
            <span className={styles.customSep}>×</span>
            <TextInput
              type="number"
              min={100}
              max={4096}
              aria-label={t('create.height')}
              placeholder={t('create.height')}
              value={customH}
              onChange={e => setCustomH(e.target.value)}
            />
            <span className={styles.customUnit}>px</span>
          </div>
        )}
      </div>

      {/* (#548) The two tabs, said out loud on the first one. A setting behind a
          tab nobody opens is a setting nobody knows exists — these rows keep the
          choices visible, and each is the way in to change them. */}
      <div className={styles.section}>
        <button type="button" className={styles.summaryRow} disabled={offline} title={offline ? t('create.accessOffline') : undefined} onClick={() => setTab('access')}>
          <span className={styles.summaryLabel}>{t('create.tab.access')}</span>
          <span className={styles.summaryValue}>{accessSummary}</span>
          <Icon name="chevron_right" />
        </button>
        <button type="button" className={styles.summaryRow} onClick={() => setTab('tools')}>
          <span className={styles.summaryLabel}>{t('create.tab.tools')}</span>
          <span className={styles.summaryValue}>{toolsSummary}</span>
          <Icon name="chevron_right" />
        </button>
      </div>
    </div>
  )

  return (
    <div className={styles.page}>
      <AppHeader />

      <form className={styles.card} onSubmit={handleSubmit} noValidate>
        <div className={styles.projectHeader}>
          <h1 className={styles.heading}>{t('create.heading')}</h1>
          <input hidden ref={projectInput} type="file" accept=".grafetto,.psd" aria-label={t('create.openProject')}
            onChange={event => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) void openProject(file)
            }} />
          <Button type="button" variant="secondary" disabled={entering} onClick={() => projectInput.current?.click()}>
            {t('create.openProject')}
          </Button>
        </div>
        {offline && <Notice variant="neutral" role="status" message={t('create.offline')} />}
        {saved.length > 0 && <details className={styles.savedRooms}>
          <summary>{t('create.savedRooms')} ({saved.length})</summary>
          {saved.map(b => <button key={b.id} type="button" className={styles.summaryRow}
            onClick={() => navigate('/room/' + b.id)}>
            <SavedThumbnail author={b.author} boardId={b.id} />
            <span className={styles.summaryValue}>{b.room.name}</span>
          </button>)}
        </details>}

        <OptionGroup
          options={[
            { id: 'general', label: t('create.tab.general'), content: generalTab },
            {
              id: 'access', disabled: offline,
              label: t('create.tab.access'),
              // (#548) The very panel the room's own settings show, in draft
              // mode — no room exists yet, so what it collects travels with
              // the navigation instead of reaching the server. See
              // useRoomAccessSource.
              content: (
                <div className={clsx(styles.tabBody, styles.panelTab)}>
                  <RoomAccessControl draft={{ value: access, onChange: setAccess }} />
                </div>
              ),
            },
            {
              id: 'tools',
              label: t('create.tab.tools'),
              content: (
                <div className={clsx(styles.tabBody, styles.panelTab)}>
                  {infiniteNotice ?? <BrushSetPicker value={brushReferences} onChange={setBrushReferences} />}
                  <ToolSetPicker utilitiesOnly value={enabledTools} onChange={setEnabledTools} />
                  <Switch checked={voiceEnabled} onChange={setVoiceEnabled} label={t('voice.title')} />
                  <ClassVisibilityField value={classVisibility} onChange={setClassVisibility} />
                </div>
              ),
            },
          ]}
          active={offline && tab === 'access' ? 'general' : tab}
          onSelect={setTab}
          ariaLabel={t('create.heading')}
        />

        {error && <div className={styles.error}>{error}</div>}

        <Button type="submit" className={styles.submit} disabled={entering}>
          {t(entering ? 'create.submitting' : 'create.submit')}
        </Button>
      </form>
      <LegalFooter />
    </div>
  )
}

function SavedThumbnail({ author, boardId }: { author: string; boardId: string }) {
  const src = useBoardThumbnail(author, boardId, true)
  return src ? <img src={src} className={styles.savedThumbnail} alt="" draggable={false} /> : null
}
