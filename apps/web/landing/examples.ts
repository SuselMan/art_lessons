const feedback = document.querySelector<HTMLButtonElement>('#feedback')
const preview = document.querySelector('#collabpaper')

feedback?.addEventListener('click', () => {
  const hidden = preview?.classList.toggle('hide')
  feedback.setAttribute('aria-pressed', String(!hidden))
  feedback.textContent = hidden ? 'Show feedback' : 'Hide feedback'
})
