const field = document.querySelector('input')
field.hidden = false
field.addEventListener('input', () => {
  const words = field.value.trim().toLowerCase().split(/\s+/)
  for (const article of document.querySelectorAll('article')) {
    article.hidden = !words.every(word => article.textContent.toLowerCase().includes(word))
  }
  document.querySelector('output').hidden = !!document.querySelector('article:not([hidden])')
})
