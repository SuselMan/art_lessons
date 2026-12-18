import { DEFAULT_LOCALE, detectLocale, isLocale, type Locale } from '../../i18n/core/locale'

export const LOCALE_STORAGE_KEY = 'al_locale'

export function initialLocale(): Locale {
  if (typeof window === 'undefined') return DEFAULT_LOCALE
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY)
    if (isLocale(saved)) return saved
  } catch {
    // Browsers can deny storage in private contexts.
  }
  return detectLocale(navigator.languages ?? [navigator.language])
}

export function saveLocale(locale: Locale): void {
  document.documentElement.lang = locale
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    // The selection still applies to this page.
  }
}
