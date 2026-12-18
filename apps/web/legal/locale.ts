import { detectLocale, isLocale } from '../src/i18n/core/locale'

const requested = new URLSearchParams(location.search).get('lang')
const locale = isLocale(requested) ? requested : detectLocale(navigator.languages)
document.documentElement.lang = locale
document.querySelector('nav')?.setAttribute('aria-label', locale === 'ru' ? 'Язык' : 'Language')

for (const article of document.querySelectorAll('article')) {
  article.hidden = article.lang !== locale
  const heading = article.querySelector('h1')
  if (!article.hidden && heading) document.title = `${heading.textContent} · Grafetto`
}

for (const link of document.querySelectorAll<HTMLAnchorElement>('nav a[hreflang]')) {
  link.setAttribute('aria-current', String(link.hreflang === locale))
}

for (const link of document.querySelectorAll<HTMLAnchorElement>('a[data-en][data-ru]')) {
  const url = new URL(link.href)
  url.searchParams.set('lang', locale)
  link.href = url.href
  link.textContent = link.dataset[locale] ?? link.textContent
}

// A direct link can target a section of the translated article, initially hidden.
const section = document.getElementById(location.hash.slice(1))
section?.scrollIntoView()

const measurement = document.querySelector<HTMLButtonElement>('article:not([hidden]) [data-measurement]')
if (measurement) {
  const ru = locale === 'ru'
  const locked = () => {
    measurement.disabled = true
    measurement.textContent = ru ? 'Учёт визитов отключён браузером' : 'Visit measurement disabled by your browser'
  }
  function refresh(button: HTMLButtonElement) {
    try {
      if (navigator.doNotTrack === '1' || ('globalPrivacyControl' in navigator && navigator.globalPrivacyControl))
        return locked()
      const off = localStorage.getItem('grafetto.noStats') === '1' || localStorage.getItem('grafetto.measure') === '0'
      button.textContent = off
        ? ru
          ? 'Включить учёт визитов'
          : 'Enable visit measurement'
        : ru
          ? 'Отключить учёт визитов'
          : 'Disable visit measurement'
      button.onclick = () => {
        try {
          if (off) {
            localStorage.removeItem('grafetto.noStats')
            localStorage.removeItem('grafetto.measure')
          } else localStorage.setItem('grafetto.noStats', '1')
          localStorage.removeItem('grafetto.visitor')
          refresh(button)
        } catch {
          locked()
        }
      }
    } catch {
      locked()
    }
  }
  measurement.hidden = false
  refresh(measurement)
  window.addEventListener('storage', () => refresh(measurement))
}
