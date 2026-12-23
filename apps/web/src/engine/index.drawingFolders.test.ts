import { glazePreset } from './testing/glazeFixture'
import { assignmentLayerId } from '@grafetto/shared'
import { expect, it } from 'vitest'

import { createTestEngine, dab, makeStroke, readTilePixels } from './testing/engineTestUtils'
import { decodeLayerTiles } from './src/oplog/snapshotCodec'

it('keeps pixels and teacher undo scoped to the active folder', () => {
  const { engine } = createTestEngine({ userId: 'teacher' }, { width: 8, height: 8 })
  const sharedStroke = { ...makeStroke('teacher', 'L', [dab(2, 2)]), seq: 1 }
  const studentStroke = { ...makeStroke('student', 'L', [dab(6, 6)]), seq: 1 }
  const teacherStroke = { ...makeStroke('teacher', 'L', [dab(4, 4)]), seq: 2 }

  engine.setBaseLayers(['L'])
  engine.appendOperation(sharedStroke, 'remote')
  const sharedPixels = readTilePixels(engine, 'L', 0, 0, 8, 8)?.slice()

  expect(engine.prepareDrawingFolder('student', () => {
    engine.setBaseLayers(['L'])
    engine.appendOperation(studentStroke, 'remote')
  })).toBe(true)
  expect(engine.getOperations().map(op => op.id)).toEqual([sharedStroke.id])
  expect(readTilePixels(engine, 'L', 0, 0, 8, 8)).toEqual(sharedPixels)

  expect(engine.activateDrawingFolder('shared', 'student')).toBe(true)
  expect(engine.getOperations().map(op => op.id)).toEqual([studentStroke.id])
  const studentPixels = readTilePixels(engine, 'L', 0, 0, 8, 8)?.slice()
  expect(studentPixels).toBeDefined()
  expect(studentPixels).not.toEqual(sharedPixels)
  engine.appendOperation(teacherStroke, 'remote')
  expect(engine.undo()?.id).toBe(teacherStroke.id)
  expect(readTilePixels(engine, 'L', 0, 0, 8, 8)).toEqual(studentPixels)

  expect(engine.activateDrawingFolder('student', 'shared')).toBe(true)
  expect(engine.getOperations().map(op => op.id)).toEqual([sharedStroke.id])
  expect(readTilePixels(engine, 'L', 0, 0, 8, 8)).toEqual(sharedPixels)
  engine.destroy()
})

it('restores a hidden folder with its own snapshot coverage for shared layer IDs', () => {
  const { engine } = createTestEngine({ userId: 'teacher' }, { width: 8, height: 8 })
  engine.setBaseLayers(['L'])
  engine.appendOperation(makeStroke('teacher', 'L', [dab(4, 4)]), 'remote')
  const baked = engine.bakeNetworkSnapshot('L')
  expect(baked).not.toBeNull()
  const { tiles } = decodeLayerTiles(baked!, 0)

  expect(engine.prepareDrawingFolder('student', () => {
    engine.setBaseLayers(['L'])
    engine.restoreLayerFromSnapshot('L', tiles, 9)
  })).toBe(true)
  expect(engine.isOperationCoveredByLoadedSnapshot('L', 9)).toBe(false)
  expect(engine.activateDrawingFolder('shared', 'student')).toBe(true)
  expect(engine.isOperationCoveredByLoadedSnapshot('L', 9)).toBe(true)
  expect(engine.isOperationCoveredByLoadedSnapshot('L', 10)).toBe(false)
  expect(readTilePixels(engine, 'L', 0, 0, 8, 8)).toEqual(tiles[0].pixels)
  expect(engine.activateDrawingFolder('student', 'shared')).toBe(true)
  expect(engine.isOperationCoveredByLoadedSnapshot('L', 9)).toBe(false)
  engine.destroy()
})

it('keeps namespaced layers resident while switching assignment folders', () => {
  const { engine } = createTestEngine({ userId: 'teacher' }, { width: 8, height: 8 })
  const alice = assignmentLayerId('alice', 'layer-1')
  const bob = assignmentLayerId('bob', 'layer-1')
  const aliceStroke = { ...makeStroke('alice', alice, [dab(2, 2)]), seq: 1 }
  const bobStroke = { ...makeStroke('bob', bob, [dab(6, 6)]), seq: 1 }
  for (const [folder, layer, stroke] of [['alice', alice, aliceStroke], ['bob', bob, bobStroke]] as const) {
    expect(engine.prepareAssignmentDrawingFolder(folder, () => {
      engine.setBaseLayers([layer])
      engine.appendOperation(stroke, 'remote')
    })).toBe(true)
  }
  expect(engine.activateDrawingFolder('lesson', 'alice')).toBe(true)
  const alicePixels = readTilePixels(engine, alice, 0, 0, 8, 8)?.slice()
  expect(alicePixels).toBeDefined()
  expect(engine.getOperations().map(op => op.id)).toEqual([aliceStroke.id])

  expect(engine.activateDrawingFolder('alice', 'bob')).toBe(true)
  expect(engine.getOperations().map(op => op.id)).toEqual([bobStroke.id])
  expect(readTilePixels(engine, bob, 0, 0, 8, 8)).not.toEqual(alicePixels)

  expect(engine.activateDrawingFolder('bob', 'alice')).toBe(true)
  expect(readTilePixels(engine, alice, 0, 0, 8, 8)).toEqual(alicePixels)
  engine.destroy()
})

it('opens an assignment after a restored ribbon leaves replay scratch on the lesson', () => {
  const { engine } = createTestEngine({ userId: 'teacher' }, { width: 32, height: 32 })
  engine.setBaseLayers(['L'])
  const stroke = makeStroke('teacher', 'L', [dab(5, 5), dab(14, 14)], {
    tool: 'digitalBrush', preset: glazePreset(40), strokeId: 'restored-gesture',
  })
  engine.appendOperation(stroke, 'remote')
  engine['_completeSettle']()
  expect(engine['_replayRibbonChunks'].size).toBe(1)
  const pixels = readTilePixels(engine, 'L', 0, 0, 32, 32)?.slice()

  expect(engine.prepareAssignmentDrawingFolder('student', () => {
    engine.setBaseLayers([assignmentLayerId('student', 'layer-1')])
  })).toBe(true)
  expect(engine.activateDrawingFolder('lesson', 'student')).toBe(true)
  expect(engine.activateDrawingFolder('student', 'lesson')).toBe(true)
  expect(readTilePixels(engine, 'L', 0, 0, 32, 32)).toEqual(pixels)
  engine.destroy()
})
