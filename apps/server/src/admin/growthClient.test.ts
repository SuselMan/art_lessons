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
  runInNewContext(script, {
    localStorage,
    sessionStorage: storage(),
    navigator,
    URLSearchParams,
    crypto: globalThis.crypto,
    location: { search, reload: vi.fn() },
    document: { currentScript: { dataset: { stage: 'landing' } } },
    window: { addEventListener: listen },
    fetch,
  })
  return { events, fetch, localStorage, body: () => JSON.parse(String(fetch.mock.calls[0][1].body)) }
}
it('records once per page without credentials or a browser ID and honours withdrawal in other tabs', () => {
  const local = storage()
  local.setItem('grafetto.visitor', 'obsolete')
  const first = page(local)
  expect(first.body()).toEqual({
    source: 'vk',
    campaign: 'beta_class',
    event: 'landing',
    post: '2026-12-18_vk_class_a',
  })
  expect(first.fetch.mock.calls[0][1].credentials).toBe('omit')
  expect(local.getItem('grafetto.visitor')).toBeNull()
  first.events['grafetto:draw']()
  first.events['grafetto:draw']()
  expect(first.fetch).toHaveBeenCalledTimes(2)
  local.setItem('grafetto.noStats', '1')
  first.events['grafetto:editor']()
  expect(first.fetch).toHaveBeenCalledTimes(2)
  local.removeItem('grafetto.noStats')
  local.setItem('grafetto.measure', '0')
  expect(page(local).fetch).not.toHaveBeenCalled()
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
