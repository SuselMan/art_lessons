import { expect, it, vi } from 'vitest'
import type { Operation } from '@grafetto/shared'
import type { PencilEngineAPI } from '../../engine'
import { AssignmentCanvasViews } from './assignmentCanvasViews'

it('reviews the restored folder prefix even without a replay tail and keeps other folders independent', () => {
  const restore = vi.fn()
  const engine = {
    prepareAssignmentDrawingFolder: (_id: string, draw: () => void) => { draw(); return true },
    activateDrawingFolder: () => true, setBaseLayers: vi.fn(), restoreAssignmentPrefix: restore,
    setCompositeOrder: vi.fn(), getOperations: () => [], confirmOperation: () => true,
  } as unknown as PencilEngineAPI
  const views = new AssignmentCanvasViews(engine, 'lesson')
  const op: Operation = { id: 'dry', userId: 'artist', type: 'paper_dry', timestamp: 1, seq: 1 }
  views.add('a', 'A')
  views.add('b', 'B')
  views.enqueue('a', op)
  views.markLoaded('a', { seq: 1, layers: new Map() })
  expect(views.update('a')).toBe(true)
  expect(restore).toHaveBeenCalledOnce()
  expect(views.select('a')).toBe(true)
  expect(views.visibleSeq).toBe(1)
  expect(views.visibleSeqFor('b')).toBe(0)
  views.enqueue('a', { ...op, id: 'tail', seq: 2 })
  views.update('a')
  expect(views.visibleSeq).toBe(2)
  views.markLoaded('b')
  views.update('b')
  expect(views.select('b')).toBe(true)
  expect(views.visibleSeq).toBe(0)
  expect(views.visibleSeqFor('a')).toBe(2)
})
