import { applyTheme, initialTheme, SYSTEM_THEME_QUERY, THEME_STORAGE_KEY } from './theme'

const backgroundToken = document.documentElement.hasAttribute('data-landing') ? '--paper' : '--color-bg'

function syncTheme(): void {
  applyTheme(initialTheme(), backgroundToken)
}

syncTheme()
window.matchMedia(SYSTEM_THEME_QUERY).addEventListener('change', syncTheme)
window.addEventListener('storage', (event) => {
  if (event.key === THEME_STORAGE_KEY || event.key === null) syncTheme()
})
window.addEventListener('pageshow', syncTheme)
