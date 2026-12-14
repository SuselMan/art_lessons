import { afterEach, expect, it, vi } from 'vitest'

import { useAssignmentCanvases as mountAssignmentCanvases } from './useAssignmentCanvases'

const qa = vi.hoisted(() => ({
  cleanup: undefined as (() => void) | undefined,
  prepare: vi.fn(),
  setShown: vi.fn(),
  state: {
    boards: [{ id: 'alice', name: 'Alice', canvasFolder: true }],
    layerState: { activeId: 'ink' },
  },
}))

vi.mock('react', () => ({
  useEffect: (mount: () => (() => void) | undefined) => { qa.cleanup = mount() },
  useRef: <T>(current: T) => ({ current }),
}))
vi.mock('../../lib/api/brushLibrary', () => ({ prepareBrushPresets: vi.fn() }))
vi.mock('../../stores/roomStore', () => ({
  useRoomStore: {
    getState: () => qa.state,
    setState: vi.fn(),
    subscribe: () => vi.fn(),
  },
}))
vi.mock('./net/assignmentCanvasStream', () => ({
  subscribeToAssignmentCanvases: () => ({ prepare: qa.prepare, discard: vi.fn(), close: vi.fn() }),
}))
vi.mock('./net/assignmentCanvasOutbox', () => ({
  createAssignmentCanvasOutbox: () => ({ dispose: vi.fn(), hydrate: vi.fn(), resendAll: vi.fn() }),
}))
vi.mock('./assignmentCanvasViews', () => ({
  AssignmentCanvasViews: class {
    activeId: string | null = null
    private loaded = new Set<string>()
    add() {}
    remove(id: string) { this.loaded.delete(id) }
    markLoaded(id: string) { this.loaded.add(id) }
    update() { return true }
    select(id: string | null) {
      if (id !== null && !this.loaded.has(id)) return false
      this.activeId = id
      return true
    }
    getBase() { return null }
  },
}))

afterEach(() => {
  qa.cleanup?.()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.clearAllMocks()
})

function mount() {
  vi.useFakeTimers()
  vi.stubGlobal('requestAnimationFrame', (callback: () => void) => setTimeout(callback, 16))
  vi.stubGlobal('cancelAnimationFrame', clearTimeout)
  type Deps = Parameters<typeof mountAssignmentCanvases>[0]
  return mountAssignmentCanvases({
    boardId: 'lesson', lessonId: 'lesson', ready: true, engineEpoch: 1,
    engineRef: { current: { setActiveLayer: vi.fn() } } as Deps['engineRef'],
    socketRef: { current: { emit: vi.fn() } } as Deps['socketRef'],
    assignmentBaseRef: { current: null },
    setShown: qa.setShown, syncLayers: vi.fn(), resolveTransform: vi.fn(),
  }).runtime
}

it('opens a student canvas when its background history load was refused', async () => {
  qa.prepare.mockResolvedValueOnce(false).mockResolvedValueOnce(true)
  const runtime = mount()
  await vi.advanceTimersByTimeAsync(32)

  expect(runtime.current?.route('alice')).toBe(true)
  await vi.advanceTimersByTimeAsync(32)

  expect(qa.prepare).toHaveBeenCalledTimes(2)
  expect(qa.setShown).toHaveBeenCalledWith('alice')
  expect(runtime.current?.active()).toBe('alice')
})

it('retries a history load that fails after the teacher clicks the canvas', async () => {
  let refuse!: (allowed: boolean) => void
  qa.prepare.mockReturnValueOnce(new Promise<boolean>(resolve => { refuse = resolve }))
    .mockResolvedValueOnce(true)
  const runtime = mount()

  expect(runtime.current?.route('alice')).toBe(true)
  refuse(false)
  await vi.advanceTimersByTimeAsync(32)

  expect(qa.prepare).toHaveBeenCalledTimes(2)
  expect(runtime.current?.active()).toBe('alice')
})
