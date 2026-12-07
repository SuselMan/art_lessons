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
