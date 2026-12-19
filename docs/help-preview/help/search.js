const field = document.querySelector('input[type="search"]')
const normalize = text => text.toLowerCase().replaceAll('ё', 'е')
const articles = [...document.querySelectorAll('article')].map(article => {
  const section = article.closest('section')?.querySelector('h2')?.textContent || ''
  return [article, normalize([section, article.textContent, article.dataset.keywords].join(' '))]
})
function filterArticles() {
  const words = normalize(field.value.trim()).split(/\s+/)
  for (const [article, text] of articles) article.hidden = !words.every(word => text.includes(word))
  for (const section of document.querySelectorAll('main section')) {
    if (section.querySelector('article')) section.hidden = !section.querySelector('article:not([hidden])')
  }
  document.querySelector('output').hidden = articles.some(([article]) => !article.hidden)
}
field.hidden = false
field.addEventListener('input', filterArticles)
window.addEventListener('pageshow', filterArticles)
