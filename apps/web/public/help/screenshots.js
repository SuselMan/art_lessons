// The link to the original remains usable without scripts or dialog support.
const viewer = document.createElement('dialog')
const close = document.createElement('button')
close.type = 'button'
close.textContent = '×'
close.setAttribute('aria-label', document.documentElement.lang === 'ru' ? 'Закрыть' : 'Close')
close.addEventListener('click', () => viewer.close())
viewer.addEventListener('click', event => { if (event.target === viewer) viewer.close() })
viewer.addEventListener('close', () => viewer.replaceChildren())
document.body.append(viewer)

for (const figure of document.querySelectorAll('figure')) {
  const link = figure.querySelector('a')
  const img = link.querySelector('img')
  const toggle = figure.querySelector('[data-animation]')
  if (toggle) {
    const still = img.src
    const play = active => {
      img.src = active ? toggle.dataset.animation : still
      toggle.textContent = active ? toggle.dataset.stop : toggle.dataset.play
      toggle.setAttribute('aria-pressed', String(active))
    }
    toggle.hidden = false
    play(false)
    toggle.addEventListener('click', () => play(img.src === still))
    img.addEventListener('error', () => { if (img.src !== still) play(false) })
  }
  link.addEventListener('click', event => {
    if (!viewer.showModal || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !img.naturalWidth) return
    event.preventDefault()
    const content = document.createElement('div')
    content.className = 'zoom'
    content.style.width = img.naturalWidth + 'px'
    const enlarged = img.cloneNode()
    enlarged.loading = 'eager'
    content.append(enlarged)
    const overlay = link.querySelector('svg')
    if (overlay) content.append(overlay.cloneNode(true))
    viewer.setAttribute('aria-label', img.alt)
    viewer.replaceChildren(close, content)
    viewer.showModal()
  })
}
