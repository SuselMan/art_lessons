/// <reference lib="dom" />
import { en } from './en.ts'
import { ru } from './ru.ts'

import type { Locale } from '../src/i18n/core/locale.ts'
// Keep the landing independent of React, the editor dictionaries and the engine.
const dictionaries: Record<Locale, typeof en> = { en, ru }
const helpPaths: Partial<Record<Locale, string>> = { ru: '/ru/help/' }
export function localize(document: Document, locale: Locale) {
  const copy = dictionaries[locale]
  document.documentElement.lang = locale
  const url = locale === 'ru' ? 'https://grafetto.com/ru/' : 'https://grafetto.com/'
  document.querySelector('link[rel="canonical"]')!.setAttribute('href', url)
  document.querySelector('meta[property="og:url"]')!.setAttribute('content', url)
  document.querySelector('title')!.textContent = copy.title
  for (const [selector, value] of [
    ['[name="description"]', copy.description],
    ['[property="og:title"]', copy.ogTitle],
    ['[property="og:description"]', copy.ogDescription],
  ]) {
    document.querySelector('meta' + selector)!.setAttribute('content', value)
  }
  const schema = document.querySelector('script[type="application/ld+json"]')!
  schema.textContent = JSON.stringify({ ...JSON.parse(schema.textContent!), url, inLanguage: locale, description: copy.schema })

  // Replace only the label, preserving links, emphasis, icons and line breaks.
  document.querySelectorAll<HTMLElement>('[data-copy]').forEach(element => {
    const text = Array.from(element.childNodes).find(n => n.nodeType === 3 /* TEXT_NODE */ && n.textContent?.trim())
    const label = copy[element.dataset.copy as keyof typeof en]
    if (text && label) text.textContent = text.textContent!.replace(/\S[\s\S]*\S|\S/, label)
  })
  for (const [key, attr] of [['alt', 'alt'], ['aria', 'aria-label']] as const) {
    document.querySelectorAll<HTMLElement>('[data-' + key + ']').forEach(element => {
      element.setAttribute(attr, copy[element.dataset[key] as keyof typeof en])
    })
  }
  document.querySelector<HTMLAnchorElement>('[data-copy="help"]')!.setAttribute('href', helpPaths[locale] ?? '/help/')
  const socials = document.querySelector<HTMLElement>('.socials')!
  socials.querySelectorAll<HTMLAnchorElement>('a[hreflang]').forEach(link => {
    link.hidden = link.getAttribute('hreflang') !== locale
  })
  socials.hidden = !socials.querySelector('a:not([hidden])')
}
