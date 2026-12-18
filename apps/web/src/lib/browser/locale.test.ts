import { afterEach, expect, it, vi } from 'vitest'
import { initialLocale, saveLocale } from './locale'

afterEach(() => vi.unstubAllGlobals())

it('shares the editor preference with public pages and ignores invalid values', () => {
  const values = new Map([['al_locale', 'unknown']])
  vi.stubGlobal('navigator', { languages: ['ru-RU'] })
  vi.stubGlobal('window', { localStorage: {
    getItem: (key: string) => values.get(key),
    setItem: (key: string, value: string) => values.set(key, value),
  } })
  vi.stubGlobal('document', { documentElement: { lang: '' } })
  expect(initialLocale()).toBe('ru')
  saveLocale('en')
  expect(values.get('al_locale')).toBe('en')
  expect(document.documentElement.lang).toBe('en')
  expect(initialLocale()).toBe('en')
})

it('keeps working if the browser blocks storage', () => {
  vi.stubGlobal('navigator', { languages: ['fr-FR'] })
  vi.stubGlobal('window', { get localStorage() { throw new Error('blocked') } })
  vi.stubGlobal('document', { documentElement: { lang: '' } })
  expect(initialLocale()).toBe('en')
  saveLocale('ru')
  expect(document.documentElement.lang).toBe('ru')
})
