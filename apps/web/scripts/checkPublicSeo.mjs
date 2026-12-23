// Run after vite build. Serve only build artifacts via Playwright routing.
import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const dist = new URL('../dist/', import.meta.url)
const origin = 'https://grafetto.com'
const urls = [...readFileSync(new URL('sitemap.xml', dist), 'utf8').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1])
function helpAsset(name) {
  const path = 'help/' + name
  const version = createHash('sha256').update(readFileSync(new URL(path, dist))).digest('hex').slice(0, 12)
  return '/' + path + '?v=' + version
}
const browser = await chromium.launch({ args: ['--no-sandbox'] })
try {
  for (const javaScriptEnabled of [false, true]) {
    const page = await browser.newPage({ javaScriptEnabled, viewport: { width: javaScriptEnabled ? 390 : 1280, height: 850 } })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== origin || url.pathname.startsWith('/api/')) return route.fulfill({ json: {} })
      const path = url.pathname === '/' ? 'landing/index.html' : url.pathname.slice(1).replace(/\/$/, '/index.html')
      return route.fulfill({ path: fileURLToPath(new URL(path, dist)) }).catch(() => route.abort())
    })
    for (const url of urls) {
      const ru = url.startsWith(origin + '/ru/')
      const enUrl = url.replace(origin + '/ru/', origin + '/')
      await page.goto(url, { waitUntil: 'domcontentloaded' })
      assert.equal(page.url(), url)
      assert.equal(await page.locator('html').getAttribute('lang'), ru ? 'ru' : 'en')
      assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), url)
      for (const lang of ['en', 'ru', 'x-default']) {
        const href = await page.locator('link[hreflang="'+lang+'"]').getAttribute('href')
        assert.equal(href, lang === 'ru' ? enUrl.replace(origin, origin+'/ru') : enUrl)
        assert(urls.includes(href))
      }
      const schema = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent())
      assert.equal(schema.url, url)
      assert.equal(schema.inLanguage, ru ? 'ru' : 'en')
      assert((await page.locator('meta[name=description]').getAttribute('content')).length > 40)
      assert.equal(/[а-яё]/i.test(await page.locator('h1').innerText()), ru)
      if (enUrl.startsWith(origin + '/help/')) {
        // An older installed worker may still serve the unversioned assets.
        const script = enUrl === origin + '/help/' ? 'search.js' : 'screenshots.js'
        const assets = await page.locator('link[rel=stylesheet],script[src^="/help/"]').evaluateAll(
          nodes => nodes.map(node => node.getAttribute('href') ?? node.getAttribute('src'))
        )
        assert.deepEqual(assets.sort(), ['style.css', 'reader.js', script].map(helpAsset).sort(), url)
      }
      if (enUrl === origin + '/') {
        assert.equal(await page.locator('[data-copy=help]').getAttribute('href'), new URL(url).pathname+'help/')
        if (!javaScriptEnabled) assert(await page.locator('[data-language-link]').isVisible())
        else {
          await page.locator('.language').waitFor({ state: 'visible', timeout: 5000 })
          await page.selectOption('.language', ru ? 'en' : 'ru')
          assert.equal(page.url(), ru ? origin+'/' : origin+'/ru/')
          assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), page.url())
        }
      }
    }
    if (javaScriptEnabled) {
      await page.route(origin + '/my-lessons', route => route.fulfill({ body: 'My projects' }))
      for (const path of ['/', '/ru/']) {
        // Hold the session response until the rest of the landing has loaded.
        let session
        await page.route(origin + '/api/auth/session', route => { session = route }, { times: 1 })
        await page.goto(origin + path)
        assert.equal(await page.locator('h1').isVisible(), false, path)
        await session.fulfill({ json: { signedIn: true } })
        await page.waitForURL(origin + '/my-lessons', { timeout: 5000 })
      }
      await page.goto(origin + '/ru/#brushes')
      assert(await page.locator('h1').isVisible())
      await page.route(origin + '/api/auth/session', route => route.abort(), { times: 1 })
      await page.goto(origin + '/')
      await page.locator('h1').waitFor({ state: 'visible', timeout: 5000 })
    }
    assert.deepEqual(errors, [])
    console.log(urls.length, 'pages OK, JS:', javaScriptEnabled)
    await page.close()
  }
} finally { await browser.close() }
