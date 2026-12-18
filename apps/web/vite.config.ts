import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { defineConfig, type Plugin, type ProxyOptions } from 'vite'
import { parseHTML } from 'linkedom'
import { localize } from './landing/localize.ts'
import react from '@vitejs/plugin-react'
import mkcert from 'vite-plugin-mkcert'
import { VitePWA } from 'vite-plugin-pwa'
import { sentryVitePlugin } from '@sentry/vite-plugin'

// Explicit extension: this file is typechecked under the node16 resolution of
// tsconfig.node.json, unlike src/ — same reason scripts/bakeIconFont.ts spells
// its imports out. `npm run typecheck` covers only the app project, so this
// one is caught by `tsc -b` in the build.
import { precacheConfig } from './src/pwa/swConfig.ts'
import { devBridge } from './scripts/devBridgePlugin.ts'
import { createE2eEnvironmentAddress } from './scripts/e2eEnvironmentProxy.ts'

// Dev-server HTTPS (mkcert-signed, LAN-trusted once its CA is installed on a
// tablet — see apps/web's README/CLAUDE.md) — needed for AudioWorklet (pencil
// sound Variant 3, #153), which browsers refuse to load on a plain-http LAN
// origin (only "potentially trustworthy" origins — https or literal
// localhost — qualify). The API/Socket.io backend (apps/server, plain http)
// is reverse-proxied through this same origin below rather than given its
// own cert, so an https page never makes a direct http:// request (that's
// "mixed content" and gets blocked regardless of CORS) — see lib/api/api.ts and
// Room/index.tsx's socket connection, both same-origin/relative regardless
// of which mode is active here.
//
// On by default; run `npm run dev:http` (`vite --host --mode http`) for
// plain http instead — e.g. quick localhost work where the AudioWorklet
// path isn't needed and you'd rather skip mkcert's cert prompts.
// Where `/api` and `/socket.io` are proxied. Overridable for the same reason
// the server's own PORT is: two checkouts running side by side (a worktree
// under review next to the live dev server) need two ports, not a queue.
const SERVER_PORT = Number(process.env.SERVER_PORT ?? 4000)

// (#177) Source-map upload. Without it a production stack trace is a column
// number inside a minified chunk, which is the same as having no stack trace
// — the whole reason for wiring Sentry up is to read the frame that broke.
//
// Only runs where the auth token exists, i.e. in CI (deploy.yml); a local
// `npm run build` neither uploads nor emits maps. `sourcemap: 'hidden'` plus
// `filesToDeleteAfterUpload` is what keeps the maps out of the deployed
// bundle: they are generated, uploaded to Sentry, and deleted before the
// dist/ directory is rsynced to the VPS — no `//# sourceMappingURL` comment
// pointing at a file we would rather not publish, and nothing left on disk
// for anyone to fetch. Matching of maps to code is by debug ID injected into
// both, not by release name, so this works regardless of what the release is
// called.
const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN

// (#48, #502) Service worker. The whole point is the cold start with no network
// — inside an already-loaded app offline was handled in #201/#313, but opening
// the URL or launching from the home screen without a connection still hit the
// browser's own "no internet" page, because nothing of ours ever ran.
//
// The worker is written by hand in src/pwa/sw.ts rather than generated, and
// #502 is why: `generateSW` answers navigations out of its own precache, so a
// tab opened after a deploy boots the *previous* build for as long as any older
// tab is still holding the old worker active. That cannot be configured away —
// a network-first navigation with a precache fallback is not expressible in
// `generateSW` (a NetworkFirst route that fails throws instead of falling
// through to the navigation fallback, which would cost the offline cold start
// above). See sw.ts's header for the full mechanism.
//
// What it caches lives in src/pwa/swConfig.ts, next to the test that asserts
// it — the precache-size trap is silent on a developer's wifi, so it needs a
// check that runs without a build. The settings kept here are the ones about
// registration rather than caching.
const pwa = VitePWA({
  strategies: 'injectManifest',
  srcDir: 'src/pwa',
  // A `.ts` source; the plugin builds it and writes dist/sw.js, so the
  // registered URL is unchanged.
  filename: 'sw.ts',
  injectManifest: precacheConfig,
  // Not `autoUpdate`, which is skipWaiting + an unconditional reload. This app
  // must not reload itself *out of a room*: operations can be in flight there,
  // and #313 treats losing them as serious enough for a beforeunload prompt.
  //
  // `prompt` does not mean the user is always asked — since #400 they usually
  // are not. It means the decision is ours rather than the plugin's, and it is
  // made per situation in lib/browser/registerServiceWorker.ts + pwa/updatePolicy.ts:
  // applied silently where nothing is at risk, offered only to an installed
  // app that is holding a room, never offered in a browser tab. Note this is
  // about a build found *while a tab is open*; a newly opened tab gets the new
  // build outright since #502, without asking anyone.
  registerType: 'prompt',
  // The manifest already exists as a static file (#47) and is linked from
  // index.html; generating one here would produce a second, competing one.
  manifest: false,
  // Registration is ours (lib/browser/registerServiceWorker.ts): the update offer has
  // to go through the app's own notification strip (#343), and the periodic
  // re-check added by #400 has nowhere else to live — the plugin's own
  // registration only ever checks once, at boot.
  injectRegister: null,
  // The dev loop stays exactly as it was: no service worker under `npm run
  // dev`. A worker in dev caches modules Vite is trying to hot-swap, and the
  // resulting "why is my edit not showing" is expensive to recognise. Test it
  // against a real build instead — `npm run build && npm run preview`, where
  // localhost counts as a trustworthy origin and workers are allowed.
  devOptions: { enabled: false },
})

/** Shared by the dev server and `preview`: both have to reach the same local
 *  backend, and a copy would be one more thing to keep in step. */
function apiProxy(e2e = false) {
  const address = createE2eEnvironmentAddress(e2e)
  return {
    '/api': {
      target: `http://localhost:${SERVER_PORT}`,
      configure(proxy) {
        proxy.on('proxyReq', (proxyReq, req) => {
          const ip = address(req.method, req.url, req.headers.cookie)
          if (ip) proxyReq.setHeader('x-forwarded-for', ip)
        })
      },
    } satisfies ProxyOptions,
    '/socket.io': { target: `http://localhost:${SERVER_PORT}`, ws: true },
  }
}

function publicHome(): Plugin {
  const aliases = (req: { url?: string }, _res: unknown, next: () => void) => {
    const url = req.url ?? ''
    if (/^\/(ru\/)?help\/(?:[a-z-]+\/)?(?:\?|$)/.test(url)) req.url = url.replace(/\/(?=\?|$)/, '/index.html')
    if (url === '/' || url.startsWith('/?')) req.url = '/landing/index.html' + url.slice(1)
    next()
  }
  return {
    name: 'grafetto-public-home',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const page = bundle['landing/index.html']
        if (page?.type !== 'asset' || typeof page.source !== 'string') throw Error('Missing built landing')
        const template = page.source
        for (const locale of ['en', 'ru'] as const) {
          const { document } = parseHTML(template)
          localize(document, locale)
          if (locale === 'en') page.source = document.toString()
          else {
            const link = document.querySelector('[data-language-link]')!
            link.setAttribute('href', '/')
            link.setAttribute('lang', 'en')
            link.textContent = 'English'
            this.emitFile({ type: 'asset', fileName: 'ru/index.html', source: document.toString() })
          }
        }
      },
    },
    configureServer(server) {
      // The editor harness uses the app entry to initialize its fixtures.
      if (process.env.GRAFETTO_E2E_DEVICE_IP !== '1') {
        server.middlewares.use((req, res, next) => {
          if (req.url?.startsWith('/ru/?') || req.url === '/ru/') req.url = req.url.slice(3)
          aliases(req, res, next)
        })
      }
    },
    configurePreviewServer(server) {
      server.middlewares.use(aliases)
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const useHttps = mode !== 'http'
  return {
    build: {
      ...(sentryAuthToken ? { sourcemap: 'hidden' as const } : {}),
      // (#246) The landing is its own page, not a route of the app: it must
      // not load the app's bundle (paper prefetch, Sentry, service worker).
      // Built alongside so its try-it sheet can share the
      // engine chunk instead of shipping a second copy.
      rollupOptions: {
        // Keep required notices from source-defined math and bundled libraries.
        output: { comments: { legal: true } },
        input: {
          main: fileURLToPath(new URL('./index.html', import.meta.url)),
          brushPreview: fileURLToPath(new URL('./brush-preview.html', import.meta.url)),
          landing: fileURLToPath(new URL('./landing/index.html', import.meta.url)),
          privacy: fileURLToPath(new URL('./legal/privacy.html', import.meta.url)),
          terms: fileURLToPath(new URL('./legal/terms.html', import.meta.url)),
        },
      },
    },
    // (#177) Tree-shaking flags the Sentry SDK reads at build time: we never
    // trace, and its debug logging has no business in a shipped bundle.
    // Measured worth 1.6 kB gzip on the entry chunk — less than hoped, and
    // kept anyway because it costs nothing and states the intent. The SDK's
    // real price is the ~27 kB gzip it adds to that chunk regardless, which
    // is the number to weigh against #324's load-time budget if it ever
    // comes to that.
    define: { __SENTRY_DEBUG__: false, __SENTRY_TRACING__: false },
    plugins: [
      {
        name: 'grafetto-static-pages',
        transformIndexHtml: {
          order: 'post',
          handler(html, { bundle }) {
            // Static pages use the same artwork without loading React.
            if (!html.includes('<!-- grafetto-logo -->')) return html
            const logo = readFileSync(new URL('./src/assets/logo.svg', import.meta.url), 'utf8')
            const page = html.replace('<!-- grafetto-logo -->', logo.replace('<svg ', '<svg aria-hidden="true" '))
            // Vite replaces the source module tags with bundled entries. Keep
            // those entries render-blocking so the theme is set on first paint.
            return bundle ? page.replaceAll('<script type="module" crossorigin', '<script type="module" blocking="render" crossorigin') : page
          },
        },
      },
      publicHome(),
      react(),
      pwa,
      ...(useHttps ? [mkcert()] : []),
      // (#536) Remote eval + console for devices without a debugger (an iPad
      // without a Mac). Dev server only - see the plugin's header.
      devBridge(),
      ...(sentryAuthToken
        ? [sentryVitePlugin({
          authToken: sentryAuthToken,
          org: process.env.SENTRY_ORG,
          project: process.env.SENTRY_PROJECT,
          release: { name: process.env.VITE_SENTRY_RELEASE },
          sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.js.map'] },
        })]
        : []),
    ],
    server: {
      // The service index owns `/` on shared QA origins. Keep HMR on a
      // proxied path there; direct local development keeps Vite's default.
      hmr: process.env.GRAFETTO_HMR_PATH ? { path: process.env.GRAFETTO_HMR_PATH } : undefined,
      // Our dev bridge already forwards errors. Two console wrappers can
      // repeatedly report each other's failed sends when HMR is unavailable.
      forwardConsole: false,
      // Vite 8's server.https only accepts an options object (or undefined)
      // — no more `https: true` shorthand. `{}` (defaults) is enough: the
      // mkcert plugin patches in its own cert/key onto this at config-resolve
      // time, so there's nothing to supply here beyond "on".
      https: useHttps ? {} : undefined,
      proxy: apiProxy(process.env.GRAFETTO_E2E_DEVICE_IP === '1'),
    },
    // (#400) The same proxy for `npm run preview`, which does *not* inherit
    // `server.proxy`. The PWA block above tells the next reader to test the
    // service worker against a real build here — and until this existed that
    // instruction only worked for the parts of the app that never call the
    // API, which is not the part anyone needs a real build to test.
    preview: { proxy: apiProxy() },
  }
})
