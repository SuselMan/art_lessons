// A cached failure may precede the deferred script.
for (const link of document.querySelectorAll('figure a[data-en]')) {
  const img = link.querySelector('img')
  const fallback = link.dataset.en
  if (!img || !fallback) continue
  function showEnglishScreenshot() {
    link.href = fallback
    if (img.src !== link.href) img.src = link.href
  }
  if (!img.getAttribute('src') || (img.complete && !img.naturalWidth)) showEnglishScreenshot()
  else img.addEventListener('error', showEnglishScreenshot, { once: true })
}
