import { afterEach, expect, it, vi } from 'vitest'
import type { PencilEngineAPI } from '../../../engine'
import { useGlContextLost as mount } from './GlLostOverlay'

const qa = vi.hoisted(() => ({
  cleanup: undefined as (() => void) | undefined,
  setLost: vi.fn(),
  report: vi.fn(),
}))
vi.mock('react', () => ({
  useEffect: (effect: () => (() => void) | undefined) => { qa.cleanup = effect() },
  useState: () => [false, qa.setLost],
}))
vi.mock('@sentry/react', () => ({ captureMessage: qa.report }))
vi.mock('./RoomFailureOverlay', () => ({ RoomFailureOverlay: vi.fn() }))

afterEach(() => {
  qa.cleanup?.()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.clearAllMocks()
})

it('reports one outcome per loss using the renderer cached before the reset', () => {
  vi.useFakeTimers()
  vi.stubGlobal('window', globalThis)
  const canvas = Object.assign(new EventTarget(), { width: 1400, height: 900 }) as HTMLCanvasElement
  const gpuInfo = vi.fn(() => ({ renderer: 'test GPU' }))
  mount({ current: canvas }, 1, { current: { gpuInfo } as unknown as PencilEngineAPI })
  const lose = () => canvas.dispatchEvent(new Event('webglcontextlost'))
  const restore = () => canvas.dispatchEvent(new Event('webglcontextrestored'))
  lose()
  vi.advanceTimersByTime(200)
  restore()
  expect(qa.report).toHaveBeenCalledWith('WebGL context lost', expect.objectContaining({
    tags: { webgl_recovery: 'restored', gpu_renderer: 'test GPU' },
  }))
  lose()
  vi.advanceTimersByTime(3000)
  expect(qa.setLost).toHaveBeenLastCalledWith(true)
  expect(qa.report).toHaveBeenLastCalledWith('WebGL context lost', expect.objectContaining({
    tags: { webgl_recovery: 'stalled', gpu_renderer: 'test GPU' },
  }))
  restore()
  expect(qa.setLost).toHaveBeenLastCalledWith(false)
  lose()
  qa.cleanup?.()
  vi.advanceTimersByTime(3000)
  expect(qa.report).toHaveBeenCalledTimes(2)
  expect(gpuInfo).toHaveBeenCalledOnce()
})
