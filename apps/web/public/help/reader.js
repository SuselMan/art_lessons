// Match the editor even when the device uses the opposite color scheme.
(() => {
  const system = matchMedia('(prefers-color-scheme: dark)')
  function theme() {
    let choice
    try { choice = localStorage.getItem('al_theme') } catch { /* private browsing */ }
    const dark = choice === 'dark' || (choice !== 'light' && system.matches)
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    for (const meta of document.querySelectorAll('meta[name=theme-color]')) {
      meta.content = dark ? '#202024' : '#f8f7f3'
    }
  }
  theme()
  system.addEventListener('change', theme)
  window.addEventListener('storage', theme)
  window.addEventListener('pageshow', theme)
  document.addEventListener('DOMContentLoaded', () => {
    const index = document.querySelector('details')
    if (!index) return
    const wide = matchMedia('(min-width: 56rem)')
    const layout = () => { index.open = wide.matches }
    layout()
    wide.addEventListener('change', layout)
    index.addEventListener('click', event => {
      if (!wide.matches && event.target.closest('a')) index.open = false
    })
  })
})()

// Keep the localized home link as the no-script and offline fallback.
// Signed-in readers go straight to their projects without a landing-page flash.
window.addEventListener('pageshow', async () => {
  const back = document.querySelector('.back')
  try {
    const response = await fetch('/api/auth/session', { cache: 'no-store' })
    if (!response.ok) return
    const session = await response.json()
    back.href = session.signedIn ? '/my-lessons' : '/create'
  } catch { /* The public home page remains available. */ }
})
