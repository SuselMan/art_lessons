import { useLayoutEffect, useRef } from 'react'

const fullTrack = 112
const minTrack = 88
const minGap = 4

/** Fit the current tool, including optional actions and translated labels.
 * Keep the first two sliders beside the tool rail when the column splits. */
export function useQuickSettingsFit(compact: boolean) {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const bar = ref.current
    if (!bar || compact) return
    function fit() {
      if (!bar || !bar.clientHeight) return
      const items = Array.from(bar.children, child => {
        const slider = child.querySelector<HTMLElement>('[data-quick-track] > [role="slider"]')
        return {
          fixed: Math.ceil(child.getBoundingClientRect().height) - (slider?.offsetHeight ?? 0),
          slider: !!slider,
        }
      })
      const available = bar.clientHeight
      const natural = items.reduce((sum, item) => sum + item.fixed + (item.slider ? minTrack : 0), 0)
      const split = items.length > 1 && natural + (items.length + 1) * minGap > available
      // The dry button spans the final row below the two pairs of controls.
      const dry = split && bar.hasAttribute('data-dry') ? items.pop() : undefined
      const rows = split ? Math.ceil(items.length / 2) : items.length
      let fixed = dry?.fixed ?? 0
      let sliders = 0
      for (let i = 0; i < rows; i++) {
        const a = items[i]
        const b = items[i + rows]
        fixed += Math.max(a.fixed, b?.fixed ?? 0)
        if (a.slider || b?.slider) sliders++
      }
      const spaces = rows + (dry ? 2 : 1)
      const gap = Math.min(14, Math.max(minGap, Math.floor((available - fixed - sliders * fullTrack) / spaces)))
      const track = sliders ? Math.min(fullTrack, Math.floor((available - fixed - spaces * gap) / sliders)) : fullTrack
      bar.style.setProperty('--quick-gap', gap + 'px')
      bar.style.setProperty('--quick-track', track + 'px')
      bar.style.setProperty('--quick-rows', String(Math.max(1, rows + (dry ? 1 : 0))))
      bar.toggleAttribute('data-split', split)
    }
    let frame = 0
    const resize = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(fit)
    })
    function watch() {
      if (!bar) return
      resize.disconnect()
      resize.observe(bar)
      for (const child of bar.children) resize.observe(child)
      fit()
    }
    const changes = new MutationObserver(watch)
    changes.observe(bar, { childList: true })
    watch()
    return () => {
      changes.disconnect()
      resize.disconnect()
      cancelAnimationFrame(frame)
      bar.removeAttribute('data-split')
      for (const name of ['--quick-gap', '--quick-track', '--quick-rows']) bar.style.removeProperty(name)
    }
  }, [compact])
  return ref
}
