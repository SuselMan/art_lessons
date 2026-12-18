import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, it, vi } from 'vitest'

const script = readFileSync(new URL('../../../web/public/growth.js', import.meta.url), 'utf8')
function storage() {
  const values = new Map<string, string>()
  return {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
    removeItem: (k: string) => values.delete(k),
  }
}
function page(
  localStorage = storage(),
  navigator = {},
  search = '?utm_source=vk&utm_campaign=beta_class&utm_content=2026-12-18_vk_class_a',
) {
  const events: Record<string, () => void> = {}
  const fetch = vi.fn(async (_url: string, _options: RequestInit) => ({ ok: true }))
  const listen = (key: string, f: () => void) => {
    events[key] = f
  }
  const checkbox = { checked: false, addEventListener: listen }
  runInNewContext(script, {
    localStorage,
    sessionStorage: storage(),
    navigator,
    URLSearchParams,
    crypto: globalThis.crypto,
    location: { search, reload: vi.fn() },
    document: { getElementById: () => checkbox, currentScript: { dataset: { stage: 'landing' } } },
    window: { addEventListener: listen },
    fetch,
  })
  return { events, checkbox, fetch, localStorage, body: () => JSON.parse(String(fetch.mock.calls[0][1].body)) }
}
it('sends only anonymous counters by default, shares opted-in identity across tabs and forgets it on withdrawal', () => {
  const first = page()
  expect(first.body()).toEqual({ source: 'vk', campaign: 'beta_class', event: 'landing' })
  expect(first.fetch.mock.calls[0][1].credentials).toBe('omit')
  first.checkbox.checked = true
  first.events.change()
  const second = page(first.localStorage)
  expect(second.body().visitor).toMatch(/^[a-f0-9]{32}$/)
  expect(second.body().post).toBe('2026-12-18_vk_class_a')
  expect(page(first.localStorage).body().visitor).toBe(second.body().visitor)
  second.events['grafetto:draw']()
  second.events['grafetto:draw']()
  expect(second.fetch).toHaveBeenCalledTimes(2)
  second.checkbox.checked = false
  second.events.change()
  expect(first.localStorage.getItem('grafetto.visitor')).toBeNull()
  expect(page(first.localStorage).fetch).not.toHaveBeenCalled()
  first.events['grafetto:editor']()
  expect(first.fetch).toHaveBeenCalledTimes(1)
})
it('honours browser privacy settings, automation and the QA override', () => {
  const local = storage()
  local.setItem('grafetto.measure', '1')
  for (const flags of [{ globalPrivacyControl: true }, { doNotTrack: '1' }, { webdriver: true }])
    expect(page(local, flags).fetch).not.toHaveBeenCalled()
  expect(page(local, {}, '?utm_source=vk&utm_campaign=beta_class&utm_content=private').body().post).toBe('')
  local.setItem('grafetto.noStats', '1')
  expect(page(local).fetch).not.toHaveBeenCalled()
})
