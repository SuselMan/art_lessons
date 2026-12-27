import { useOnlineStatus } from './lib/browser/useOnlineStatus'
import { lazy, Suspense, useEffect } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Feedback } from './components/Feedback'
import { AppErrorBoundary } from './components/AppErrorBoundary'
import { ConfirmDialogProvider } from './components/ConfirmDialog'
import { NoticeStack } from './components/Notice'
import { StatusCard } from './components/StatusCard'
import { Spinner } from './components/Spinner'
import { prefetchPaper } from './engine/paper'
import { queryClient } from './lib/api/queryClient'
import { importRoomPage } from './pages/Room/roomChunk'
import { useSettingsStore } from './stores/settingsStore'
import { useT } from './i18n'
import { isLoggedIn, useAuth } from './lib/api/authState'
import { useBanned } from './lib/api/banned'

// Route-level code splitting (#130): Room alone pulls in the WebGL pencil
// engine, @dnd-kit, and socket.io-client — none of which /login, /create, or
// /my-lessons need. Each page ships as its own chunk, fetched on navigation.
const BrushPreviewRenderer = lazy(() => import('./pages/BrushPreviewRenderer').then(m => ({ default: m.BrushPreviewRenderer })))
const CreateRoom = lazy(() => import('./pages/CreateRoom').then(m => ({ default: m.CreateRoom })))
// Through `importRoomPage` rather than an inline `import()` so the pages that
// preload this chunk share one specifier with it — see lib/api/roomChunk.ts.
const Room       = lazy(() => importRoomPage().then(m => ({ default: m.Room })))
const Auth       = lazy(() => import('./pages/Auth').then(m => ({ default: m.Auth })))
const MyLessons  = lazy(() => import('./pages/MyLessons').then(m => ({ default: m.MyLessons })))
const Profile    = lazy(() => import('./pages/Settings/Profile').then(m => ({ default: m.Profile })))
const Settings   = lazy(() => import('./pages/Settings').then(m => ({ default: m.Settings })))
const NotFound   = lazy(() => import('./pages/NotFound').then(m => ({ default: m.NotFound })))
// (#588) Its own chunk like every page, which here matters for more than size:
// nobody but an admin should download the admin panel's code on the way to a
// lesson.
const Admin      = lazy(() => import('./pages/Admin').then(m => ({ default: m.Admin })))

function RouteFallback() {
  const t = useT()
  return <div className="app-loading" role="status" aria-label={t('common.loading')}><Spinner /></div>
}

/** (#345) Starts pulling the paper texture the moment the app boots, rather
 *  than when a room finally asks for it.
 *
 *  It is ~4 MB and it blocks the room's loading screen (Room awaits
 *  engine.paperReady() before it even fetches the snapshot), so on the common
 *  path — land on the lesson list, read it, pick a room — the download can be
 *  finished or nearly finished before the room is opened at all. The bytes are
 *  the same ones the room would have fetched; byteCache hands the in-flight
 *  promise straight to it.
 *
 *  Imported from `engine/paper` rather than the engine's main entry
 *  `engine/index` on purpose: Room is a lazy route precisely so the WebGL
 *  engine stays out of the initial bundle (#130), and pulling the whole engine
 *  in here to start a download would undo that. engine/paper is the light
 *  door (#663): the loader, the manifest parser and constants, nothing else.
 *
 *  Fires once for the tab. A wrong guess is cancelled by the room that
 *  disagrees, not re-guessed here — see prefetchPaper/claimSpeculative. */
function usePaperPrefetch(): void {
  useEffect(() => {
    // Read imperatively, not as a subscription: this must fire once, and
    // subscribing would restart it every time a room recorded a paper type.
    if (window.location.pathname !== '/brush-preview-renderer') prefetchPaper(useSettingsStore.getState().lastPaperType)
  }, [])
}

/** (#587) What a banned account sees instead of any page. Reload is the one
 *  useful action: it is how an unban reaches a tab that was already open. */
function Banned() {
  const t = useT()
  return (
    <StatusCard
      heading={t('banned.heading')}
      body={t('banned.body')}
      action={{ label: t('banned.reload'), onClick: () => window.location.reload() }}
    />
  )
}

function AppHome() {
  const { me, loading } = useAuth()
  if (!useOnlineStatus()) return <Navigate to="/my-lessons" replace />
  if (loading) return <RouteFallback />
  return <Navigate to={isLoggedIn(me) ? '/my-lessons' : '/create'} replace />
}

function LessonsEntry() {
  const { me } = useAuth()
  // Without a network there is no server-side list to show, but this device
  // has one of its own — so the list takes over from the create page, for a
  // guest exactly as for an account holder. Online, a guest still gets the
  // create page.
  const online = useOnlineStatus()
  return !online || isLoggedIn(me) ? <MyLessons /> : <CreateRoom />
}

export function App() {
  usePaperPrefetch()
  const banned = useBanned()

  return (
    <QueryClientProvider client={queryClient}>
      {/* Above the router (#310): a confirm can be awaited from any page, and
          its dialog must outlive a route's own render tree — the dialog itself
          portals to <body> regardless. */}
      <ConfirmDialogProvider>
        <Feedback />
        {/* (#343) Outside the router for the same reason the provider above
            is: a notice pushed by a request that failed on one page has to
            survive navigating away from that page. */}
        <NoticeStack />
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          {/* (#570) Inside the router so its fallback can link out, outside
              Suspense so a chunk that throws while loading is caught too. */}
          <AppErrorBoundary>
            <Suspense fallback={<RouteFallback />}>
              {banned ? <Banned /> : <Routes>
              <Route path="/brush-preview-renderer" element={<BrushPreviewRenderer />} />
                <Route path="/" element={<AppHome />} />
                <Route path="/create" element={<CreateRoom />} />
                <Route path="/room/:id" element={<Room />} />
                <Route path="/login" element={<Auth />} />
                <Route path="/my-lessons" element={<LessonsEntry />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/admin" element={<Admin />} />
                {/* (#572) Anything else. Without it a non-matching address
                    rendered nothing at all — see pages/NotFound. */}
                <Route path="*" element={<NotFound />} />
              </Routes>}
            </Suspense>
          </AppErrorBoundary>
        </BrowserRouter>
      </ConfirmDialogProvider>
    </QueryClientProvider>
  )
}
