let context: AudioContext | undefined

function activateChime() {
  if (typeof AudioContext === 'undefined') return
  context ??= new AudioContext()
  if (context.state !== 'running') void context.resume().catch(() => undefined)
}

/** The teacher's first gesture unlocks lesson notifications, even with voice off. */
export function listenForChimeActivation() {
  function unlock() {
    if (context?.state !== 'running') activateChime()
  }
  window.addEventListener('pointerup', unlock, true)
  window.addEventListener('keydown', unlock, true)
  if (navigator.userActivation?.hasBeenActive) unlock()
  return () => {
    window.removeEventListener('pointerup', unlock, true)
    window.removeEventListener('keydown', unlock, true)
    void context?.close().catch(() => undefined)
    context = undefined
  }
}

/** Three ascending, softly decaying notes, like a small wooden bell. */
export function playRaisedHandChime() {
  const audio = context
  if (audio?.state !== 'running') return
  const now = audio.currentTime

  for (const [index, frequency] of [587.33, 783.99, 1174.66].entries()) {
    const start = now + index * 0.075
    const oscillator = audio.createOscillator()
    const envelope = audio.createGain()
    oscillator.type = 'triangle'
    oscillator.frequency.value = frequency
    envelope.gain.setValueAtTime(0, start)
    envelope.gain.linearRampToValueAtTime(0.13 - index * 0.025, start + 0.008)
    envelope.gain.exponentialRampToValueAtTime(0.001, start + 0.19)
    oscillator.connect(envelope).connect(audio.destination)
    oscillator.onended = () => {
      oscillator.disconnect()
      envelope.disconnect()
    }
    oscillator.start(start)
    oscillator.stop(start + 0.2)
  }
}
