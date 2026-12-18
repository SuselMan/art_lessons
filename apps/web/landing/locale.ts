import { LOCALES, LOCALE_NAMES, isLocale, type Locale } from '../src/i18n/core/locale'
import { initialLocale, LOCALE_STORAGE_KEY, saveLocale } from '../src/lib/browser/locale'
import { localize } from './localize'

const picker = document.querySelector<HTMLSelectElement>('.language')!
for (const locale of LOCALES) {
  const option = new Option(locale.toUpperCase(), locale)
  option.lang = locale
  option.title = LOCALE_NAMES[locale]
  option.setAttribute('aria-label', LOCALE_NAMES[locale])
  picker.add(option)
}

function render(locale: Locale) {
  const path = locale === 'ru' ? '/ru/' : '/'
  if (location.pathname !== path) history.replaceState(history.state, '', path + location.search + location.hash)
  localize(document, locale)
  picker.value = locale
  picker.hidden = false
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
  if (event.persisted) render(location.pathname === '/ru/' ? 'ru' : 'en')
})
// A shared link must open in the language selected by its author.
render(location.pathname === '/ru/' ? 'ru' : 'en')
