const field = document.querySelector('input[type="search"]')
const normalize = text => text.toLowerCase().replaceAll('ё', 'е')
const sections = Array.from(document.querySelectorAll('section'), section => ({
  section,
  jump: document.querySelector('.jump a[href="#' + section.id + '"]'),
  rows: Array.from(section.querySelectorAll('article'), element => ({
    element, text: normalize(element.textContent + ' ' + element.dataset.keywords)
  }))
}))
function search() {
  const words = normalize(field.value).trim().split(/\s+/)
  let found = false
  for (const {section, jump, rows} of sections) {
    for (const {element, text} of rows) element.hidden = !words.every(word => text.includes(word))
    section.hidden = jump.parentElement.hidden = rows.every(row => row.element.hidden)
    if (!section.hidden) found = true
  }
  document.querySelector('output').hidden = found
  document.querySelector('.directory').hidden = !found
}
field.parentElement.hidden = false
field.addEventListener('input', search)
window.addEventListener('pageshow', search)
search()
