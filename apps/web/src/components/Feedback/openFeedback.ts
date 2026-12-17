export function openFeedback(connected?: boolean) {
  window.dispatchEvent(new CustomEvent('grafetto:feedback', { detail: connected }))
}
