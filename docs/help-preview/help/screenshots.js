// A cached failure may precede the deferred script.
for (const link of document.querySelectorAll('figure a[data-en]')) {
  const img = link.querySelector('img')
  if (!img || !link.dataset.en) continue
  const toggle = link.closest('figure').querySelector('button[data-play]')
  const animation = link.href
  const still = link.dataset.still
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches

  function useEnglish() {
    const fallback = toggle && !playing ? link.dataset.stillEn : link.dataset.en
    if (!fallback || img.src === fallback) return
    link.href = fallback
    img.src = fallback
  }

  function render() {
    link.href = playing ? animation : still
    if (img.src !== link.href) img.src = link.href
    toggle.textContent = playing ? toggle.dataset.stop : toggle.dataset.play
  }

  img.addEventListener('error', useEnglish)
  if (toggle && still) {
    toggle.hidden = false
    toggle.addEventListener('click', () => {
      playing = !playing
      render()
    })
    render()
  }
  if (!img.getAttribute('src') || (img.complete && !img.naturalWidth)) useEnglish()
}
