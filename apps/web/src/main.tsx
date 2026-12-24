// (#177) Must stay the first import in the file — see the module's own
// comment for why the order is the whole point of it existing.
import './lib/observability/initSentry'
import { StrictMode } from 'react'
import { setServerReachable } from './lib/browser/useOnlineStatus'
import { rememberAuthor } from './lib/browser/localAuthor'
import { createRoot } from 'react-dom/client'
import * as Sentry from '@sentry/react'
import './styles/global.css'
import type { Me } from '@grafetto/shared'

import { subscribeBrushLibrary } from './lib/api/brushLibrary'
import { useRoomStore } from './stores/roomStore'
import { fetchMe } from './lib/api/api'
import { reportEnvironment } from './lib/api/environment'
import { ME_QUERY_KEY } from './lib/api/authState'
import { queryClient } from './lib/api/queryClient'
import { setSentryDeviceType, setSentryUser } from './lib/observability/sentry'
// Side-effecting import: registers its popstate listener before
// <BrowserRouter> (inside App) ever mounts and adds its own — see the
// module's own comment for why registration order matters here.
import './lib/browser/backNavigationGuard'
import { exposeAppVersion } from './lib/browser/appVersion'
import { registerServiceWorker } from './lib/browser/registerServiceWorker'
import { translate } from './i18n/core/translate'
import { syncDebugToolsFromUrl } from './lib/observability/debugTools'
import { pushNotice, updateNotice } from './stores/noticeStore'
import {
  syncDeviceTypeAttribute,
  syncDocumentLanguage,
  syncThemeAttribute,
  useSettingsStore,
} from './stores/settingsStore'
import { App } from './App'

// (#515) Before anything else that could throw: the first question asked of a
// broken device is which build it is running, and an exception during boot is
// exactly when that answer is hardest to get and most worth having.
exposeAppVersion()
subscribeBrushLibrary(() => useRoomStore.setState(s => ({ brushLibraryRevision: s.brushLibraryRevision + 1 })))

// (#536) Dev builds only: remote eval + console for devices we cannot attach
// a debugger to (an iPad without a Mac). See src/dev/devBridge.ts. A dynamic
// import behind a compile-time constant, so a production bundle has no trace.
if (import.meta.env.DEV) void import('./dev/devBridge').then(m => m.startDevBridge())

// (#208) index.html can only carry a static `lang`; the real one is the
// stored/detected locale, and assistive tech reads this attribute.
syncDocumentLanguage()

// (#331, ADR #318) Same idea for the tablet/desktop control scheme — set
// before the first paint so nothing renders one layout and then swaps.
syncDeviceTypeAttribute()
setSentryDeviceType(useSettingsStore.getState().deviceType)

// (#426) And the palette, for the same before-the-first-paint reason — an app
// that flashes dark and then turns light is worse for the person this theme
// was added for than one that was simply dark.
syncThemeAttribute()

// (#321) `?debug=1` / `?debug=0` toggles the settings panel's developer tab
// for this browser. Read before the tree mounts so the first render of the
// panel already agrees with the address bar.
syncDebugToolsFromUrl(window.location.search)

// (#186) A stale chunk reference — this tab was left open across a deploy,
// and lazy-loaded route chunks (App.tsx's lazy() calls) are content-hashed,
// so an old filename simply stops existing on the server once superseded —
// makes Vite's dynamic import() reject with this event instead of a plain
// unhandled rejection. A silent reload recovers automatically instead of
// leaving the user stuck on a permanently broken lazy-loaded route (the
// suspected cause of a "Could not fetch Room.js" report). Guarded against a
// reload loop — a genuinely offline/broken network would otherwise reload
// forever — via a one-shot sessionStorage flag; a real fix (a newer deploy,
// or the network coming back) clears on the next fresh tab/session anyway.
//
// (#48) The service worker does not replace this and does not fight it. It
// makes the case rarer — every lazy chunk is precached, so a tab open across
// a deploy keeps loading routes out of its own cache instead of asking a
// server that no longer has them — but not impossible: a chunk requested for
// the first time after the precache was evicted under storage pressure still
// misses.
//
// (#400) Since the worker started applying updates by itself, this is no
// longer the only thing here that can reload the page — but the two still
// cannot chase each other. Each fires at most once with nothing to hand back:
// this one is one-shot per session, and applying an update leaves no pending
// update to find. The worst case is two reloads in a row, which is also the
// case where they were both right.
window.addEventListener('vite:preloadError', () => {
  const key = 'al_chunk_reload_once'
  if (sessionStorage.getItem(key)) return
  sessionStorage.setItem(key, '1')
  window.location.reload()
})

// Warms up the identity cookie (#41) before the app tree ever mounts — has
// to happen here, not in a top-level App useEffect, because a direct
// /room/:id visit renders Room (and fires its socket-connecting effect) in
// the very same commit as App's own effect, and React runs child effects
// before parent effects: an effect in App would already have lost that race.
// Renders regardless of outcome — a failed warm-up (server down) still
// falls back to the pre-existing offline-ish local behavior, same as before
// this cookie existed at all. Prefetches into the same queryClient every
// useAuth() reads from, so this is the only /api/me call on load — not one
// here plus another from the first component that calls useAuth().
// (#177) Follows identity for the lifetime of the tab rather than reading it
// once: the id changes on register/login/logout (#41 mints a guest first),
// and a stale guest id on an error from a logged-in teacher answers the wrong
// question — "one person's device or everyone's deploy" is the only thing we
// ask this tag.
queryClient.getQueryCache().subscribe(event => {
  if (event.query.queryKey[0] !== ME_QUERY_KEY[0]) return
  const id = queryClient.getQueryData<Me>(ME_QUERY_KEY)?.userId
  if (event.type === 'updated') {
    if (event.action.type === 'success') {
      if (id) rememberAuthor(id)
      setServerReachable(true)
    } else if (event.action.type === 'error') {
      setServerReachable(!(event.action.error instanceof TypeError))
    }
  }
  setSentryUser(id ?? null)
})

// (#48) After the identity warm-up is queued, not before: registration opens
// its own request for the worker script, and the cookie warm-up is the one
// thing on this path that races (see the comment above it).
if (import.meta.env.BASE_URL === '/' || import.meta.env.VITE_SCOPED_PREVIEW === '1') registerServiceWorker(apply => {
  // Not inside the provider tree, so the locale is read from the store rather
  // than through useT() — and read here, when the offer is shown, rather than
  // at registration: the worker can find an update long after boot, by which
  // point the user may have changed language.
  const locale = useSettingsStore.getState().locale
  const action = { label: translate(locale, 'update.reload'), onClick: runUpdate }
  const id = pushNotice({
    variant: 'neutral',
    message: translate(locale, 'update.available'),
    icon: 'cloud_sync',
    // Stays until acted on. An update offer that times out is worse than
    // none: it trains the user to ignore the strip, and the tab keeps
    // running the old build either way.
    durationMs: null,
    // Collapses repeats — an installed app left open across two deploys
    // would otherwise stack two identical offers.
    key: 'sw-update',
    action,
  })

  async function runUpdate() {
    updateNotice(id, { message: translate(locale, 'update.applying'), action: undefined })
    if (!await apply()) {
      updateNotice(id, { variant: 'error', message: translate(locale, 'update.failed'), action })
    }
  }
})

// A paused React Query promise never settles during a cold offline launch.
queryClient.prefetchQuery({ queryKey: ME_QUERY_KEY, queryFn: fetchMe, networkMode: 'always', retry: false })
  .catch(err => console.error('failed to warm up identity', err))
  .finally(() => {
    // The room socket loads its authorized brush catalog after room_state.
    // Loading the personal catalog here blocked even mounting the app, then
    // downloaded the catalog again with room scope. Selection and replay
    // already wait for their resources in useToolSync and the ordered gate.
    // (#589) Only once the identity (and device) cookies exist — the report
    // is stored against them. A failed or refused warm-up (e.g. a ban) sends
    // nothing.
    if (queryClient.getQueryData(ME_QUERY_KEY)) {
      reportEnvironment(() => useSettingsStore.getState().deviceType)
    }
    // (#177) React 19 routes render-time errors through these two hooks
    // instead of letting them reach window.onerror, so without them every
    // component crash — the blank-screen class of bug — would be invisible
    // to Sentry. `onCaughtError` covers what an error boundary swallows;
    // there is none in the tree yet, and when one arrives (#326) this keeps
    // reporting what it hides. Neither changes behaviour: reactErrorHandler
    // reports and then defers to React's own default.
    createRoot(document.getElementById('root')!, {
      onUncaughtError: Sentry.reactErrorHandler(),
      onCaughtError: Sentry.reactErrorHandler(),
    }).render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
  })
