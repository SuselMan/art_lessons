import { LOCALES, LOCALE_NAMES, isLocale, type Locale } from '../src/i18n/core/locale'
import { initialLocale, LOCALE_STORAGE_KEY, saveLocale } from '../src/lib/browser/locale'
import { en } from './en'
import { ru } from './ru'

// Keep the landing independent of React, the editor dictionaries and the engine.
const dictionaries: Record<Locale, typeof en> = { en, ru }
const helpPaths: Partial<Record<Locale, string>> = { ru: '/ru/help/' }
const picker = document.querySelector<HTMLSelectElement>('.language')!
for (const locale of LOCALES) {
  const option = new Option(locale.toUpperCase(), locale)
  option.lang = locale
  option.title = LOCALE_NAMES[locale]
  option.setAttribute('aria-label', LOCALE_NAMES[locale])
  picker.add(option)
}

function render(locale: Locale) {
  const copy = dictionaries[locale]
  document.documentElement.lang = locale
  picker.value = locale
  picker.hidden = false
  document.title = copy.title
  for (const [selector, value] of [
    ['[name="description"]', copy.description],
    ['[property="og:title"]', copy.ogTitle],
    ['[property="og:description"]', copy.ogDescription],
  ]) {
    document.querySelector<HTMLMetaElement>('meta' + selector)!.content = value
  }
  const schema = document.querySelector('script[type="application/ld+json"]')!
  schema.textContent = JSON.stringify({ ...JSON.parse(schema.textContent!), description: copy.schema })

  // Replace only the label, preserving links, emphasis, icons and line breaks.
  document.querySelectorAll<HTMLElement>('[data-copy]').forEach(element => {
    const text = Array.from(element.childNodes).find(n => n.nodeType === Node.TEXT_NODE && n.textContent?.trim())
    const label = copy[element.dataset.copy as keyof typeof en]
    if (text && label) text.textContent = text.textContent!.replace(/\S[\s\S]*\S|\S/, label)
  })
  for (const [key, attr] of [['alt', 'alt'], ['aria', 'aria-label']] as const) {
    document.querySelectorAll<HTMLElement>('[data-' + key + ']').forEach(element => {
      element.setAttribute(attr, copy[element.dataset[key] as keyof typeof en])
    })
  }
  document.querySelector<HTMLAnchorElement>('[data-copy="help"]')!.href = helpPaths[locale] ?? '/help/'
  const socials = document.querySelector<HTMLElement>('.socials')!
  socials.querySelectorAll<HTMLAnchorElement>('a[hreflang]').forEach(link => {
    link.hidden = link.hreflang !== locale
  })
  socials.hidden = !socials.querySelector('a:not([hidden])')
}

picker.addEventListener('change', () => {
  if (!isLocale(picker.value)) return
  saveLocale(picker.value)
  render(picker.value)
})
window.addEventListener('storage', event => {
  if (event.key === LOCALE_STORAGE_KEY || event.key === null) render(initialLocale())
})
window.addEventListener('pageshow', event => {
  if (event.persisted) render(initialLocale())
})
render(initialLocale())
