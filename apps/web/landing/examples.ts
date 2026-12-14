const brushGrid = document.querySelector('.brushgrid')

if (brushGrid && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(([entry]) => {
    brushGrid.classList.toggle('is-fully-visible', entry.intersectionRatio === 1)
  }, { threshold: 1 })

  observer.observe(brushGrid)
}
