const feedback = document.querySelector<HTMLButtonElement>('#feedback')
const preview = document.querySelector('#collabpaper')

feedback?.addEventListener('click', () => {
  const hidden = preview?.classList.toggle('hide')
  feedback.setAttribute('aria-pressed', String(!hidden))
  feedback.textContent = hidden ? 'Show feedback' : 'Hide feedback'
})

const brushGrid = document.querySelector('.brushgrid')

if (brushGrid && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(([entry]) => {
    brushGrid.classList.toggle('is-fully-visible', entry.intersectionRatio === 1)
  }, { threshold: 1 })

  observer.observe(brushGrid)
}
