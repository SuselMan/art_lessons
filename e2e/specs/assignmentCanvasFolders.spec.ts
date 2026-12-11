import { randomUUID } from 'node:crypto'

import type { ClientToServerEvents, Operation, ServerToClientEvents } from '@grafetto/shared'
import { assignmentLayerId, INITIAL_LAYER_ID } from '../../packages/shared/src/layers'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { io, type Socket } from 'socket.io-client'

import { createRoom, drawStroke, joinRoom, waitForOperations, waitForRoomReady } from '../support/room'

declare global {
  interface Window { assignmentTestSwitch: number }
}

function trackRoomJoins(page: Page) {
  const joins: string[] = []
  const record = (payload: unknown) => {
    if (typeof payload === 'string' && payload.includes('"join_room"')) joins.push(payload)
  }
  page.on('websocket', socket => socket.on('framesent', ({ payload }) => record(payload)))
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().includes('/socket.io/')) record(request.postData())
  })
  return joins
}

test('assignment canvases stay in one lesson and show live ink before pen-up', async ({ page: teacher, browser }) => {
  test.skip(process.env.GRAFETTO_ASSIGNMENT_CANVAS_FOLDERS !== '1', 'Requires folder assignments')
  test.setTimeout(240_000)
  const joins = trackRoomJoins(teacher)

  const lesson = await createRoom(teacher, 'Folder assignment')
  const context = await browser.newContext()
  try {
    const student = await context.newPage()
    await joinRoom(student, lesson, 'Alice')
    const places = teacher.getByRole('region', { name: 'Where the class is' })
    if (!await places.isVisible()) await teacher.getByRole('button', { name: /^Open Class/ }).click()
    await places.getByRole('button', { name: 'New assignment', exact: true }).click()
    await places.getByRole('button', { name: 'Hand out', exact: true }).click()

    await expect.poll(() => student.evaluate(() => {
      const room = window.__roomStore?.getState()
      return [room?.boardId, Boolean(room?.boards.find(b => b.id === room.assignmentCanvasId)?.canvasFolder)]
    })).toEqual([lesson, true])
    const folder = await student.evaluate(() => window.__roomStore!.getState().assignmentCanvasId)
    await student.getByRole('button', { name: 'Close viewer' }).click()
    await places.getByRole('button', { name: 'All works: Assignment 1' }).click()
    const tile = teacher.getByRole('dialog', { name: 'Class' }).getByRole('button', { name: 'Alice', exact: true })
    const image = tile.locator('img[src^="blob:"]')
    const box = (await student.locator('canvas').first().boundingBox())!
    await student.mouse.move(box.x + 450, box.y + 340)
    await student.mouse.down()
    try {
      await student.mouse.move(box.x + 520, box.y + 370, { steps: 4 })
      await expect(image).toBeVisible()
      const before = await image.getAttribute('src')
      await student.mouse.move(box.x + 690, box.y + 420, { steps: 6 })
      await expect(image).not.toHaveAttribute('src', before!)
    } finally {
      await student.mouse.up()
    }
    await waitForOperations(student, 'stroke', 1)
    await drawStroke(student, [[430, 490], [610, 495]])
    await waitForOperations(student, 'stroke', 2)

    const count = joins.length
    await tile.click()
    await expect.poll(() => teacher.evaluate(() => window.__roomStore!.getState().assignmentCanvasId)).toBe(folder)
    await waitForOperations(teacher, 'stroke', 2)
    expect(joins).toHaveLength(count)
    expect(await teacher.evaluate(() => window.__roomStore!.getState().boardId)).toBe(lesson)
    await expect.poll(() => teacher.evaluate(() => Boolean(window.__engine?.getContentBounds(window.__roomStore!.getState().layerState.activeId)))).toBe(true)

    await joinRoom(student, lesson, 'Alice')
    await expect.poll(() => student.evaluate(() => window.__roomStore!.getState().assignmentCanvasId)).toBe(folder)
    await waitForOperations(student, 'stroke', 2)
    await expect.poll(() => student.evaluate(() => Boolean(window.__engine?.getContentBounds(window.__roomStore!.getState().layerState.activeId)))).toBe(true)
  } finally {
    await context.close()
  }
})

test('15 students draw simultaneously while the teacher walks the assignment folders', async ({ page: teacher, playwright }) => {
  test.skip(process.env.GRAFETTO_ASSIGNMENT_CANVAS_FOLDERS !== '1', 'Requires folder assignments')
  test.setTimeout(240_000)
  const joins = trackRoomJoins(teacher)
  const lesson = await createRoom(teacher, 'Assignment load')
  await waitForRoomReady(teacher)
  const origin = new URL(teacher.url()).origin
  const requests: APIRequestContext[] = []
  type AuthorSocket = Socket<ServerToClientEvents, ClientToServerEvents>
  const sockets: AuthorSocket[] = []
  try {
    const students = await Promise.all(Array.from({ length: 15 }, async (_, i) => {
      const request = await playwright.request.newContext({ baseURL: origin })
      requests.push(request)
      expect((await request.get('/api/me')).ok()).toBe(true)
      const Cookie = (await request.storageState()).cookies.map(c => `${c.name}=${c.value}`).join('; ')
      const socket: AuthorSocket = io(origin, { autoConnect: false, extraHeaders: { Cookie }, forceNew: true, transports: ['websocket'] })
      sockets.push(socket)
      await new Promise<void>((resolve, reject) => {
        socket.once('connect', resolve)
        socket.once('connect_error', reject)
        socket.connect()
      })
      const name = `Student ${i + 1}`
      const join = await socket.timeout(10_000).emitWithAck('join_room', { roomId: lesson, name })
      if (!join.ok) throw new Error(`Student ${i + 1} could not join: ${join.error}`)
      return { socket, name, id: join.userId }
    }))
    expect(new Set(students.map(student => student.id)).size).toBe(15)
    await expect.poll(() => teacher.evaluate(() => window.__roomStore!.getState().participants.length)).toBe(16)
    const places = teacher.getByRole('region', { name: 'Where the class is' })
    if (!await places.isVisible()) await teacher.getByRole('button', { name: /^Open Class/ }).click()
    await places.getByRole('button', { name: 'New assignment', exact: true }).click()
    await places.getByRole('button', { name: 'Hand out', exact: true }).click()

    const folderIds = async () => teacher.evaluate(() => window.__roomStore!.getState().boards
      .filter(board => board.canvasFolder).map(board => [board.ownerId!, board.id] as const))
    await expect.poll(async () => (await folderIds()).length).toBe(15)
    const folders = new Map(await folderIds())
    const denied = await students[0].socket.timeout(10_000).emitWithAck('assignment_canvas_history', {
      folderId: folders.get(students[1].id)!, afterSeq: 0,
    })
    expect(denied.ok).toBe(false)

    const writes: number[] = []
    const allWrites = Promise.all(students.map(async (student, i) => {
      const folderId = folders.get(student.id)!
      for (let n = 0; n < 20; n++) {
        const id = randomUUID()
        const operation: Operation = {
          id, strokeId: id, type: 'stroke', userId: student.id, layerId: assignmentLayerId(folderId, INITIAL_LAYER_ID),
          timestamp: Date.now(), tool: 'pencil', preset: 'HB', color: [0.14, 0.14, 0.17],
          dabs: Array.from({ length: 12 }, (_, j) => ({
            x: 700 + j * 20, y: 700 + i * 10 + n * 10, pressure: 0.8, tiltX: 0, tiltY: 0,
            size: 15, aspectRatio: 1, angle: 0, opacity: 1, t: j * 20,
          })),
        }
        const start = performance.now()
        const result = await student.socket.timeout(20_000).emitWithAck('assignment_canvas_operation', { folderId, operation })
        writes.push(performance.now() - start)
        expect(result).toMatchObject({ ok: true, seq: n + 1 })
        await new Promise(resolve => setTimeout(resolve, 400))
      }
    }))
    void allWrites.catch(() => {})
    const joinCount = joins.length
    const times: number[] = []
    let switchedWhileDrawing = false
    for (const student of [students[0], students[7], students[14], students[0]]) {
      await places.getByRole('button', { name: 'All works: Assignment 1' }).click()
      const tile = teacher.getByRole('dialog', { name: 'Class' }).getByRole('button', { name: student.name, exact: true })
      const scope = folders.get(student.id)!
      await tile.evaluate((element, scope) => element.addEventListener('click', () => {
        const start = performance.now()
        const unsubscribe = window.__roomStore!.subscribe(state => {
          if (state.assignmentCanvasId !== scope) return
          unsubscribe()
          window.assignmentTestSwitch = performance.now() - start
        })
      }, { capture: true, once: true }), scope)
      await tile.click()
      await expect.poll(() => teacher.evaluate(() => window.__roomStore!.getState().assignmentCanvasId)).toBe(scope)
      times.push(await teacher.evaluate(() => window.assignmentTestSwitch))
      switchedWhileDrawing ||= writes.length > 0 && writes.length < 300
    }
    await allWrites
    for (const student of students) {
      const folderId = folders.get(student.id)!
      const history: Parameters<Parameters<ClientToServerEvents['assignment_canvas_history']>[1]>[0] = await student.socket.timeout(10_000).emitWithAck('assignment_canvas_history', { folderId, afterSeq: 0 })
      if (!history.ok) throw new Error('Student could not read own history')
      expect(history.operations.map(operation => operation.seq)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1))
      expect(history.operations.every(operation => operation.userId === student.id)).toBe(true)
    }
    await waitForOperations(teacher, 'stroke', 20)
    expect(joins).toHaveLength(joinCount)
    expect(writes).toHaveLength(300)
    expect(switchedWhileDrawing).toBe(true)
    const p95 = writes.sort((a, b) => a - b)[Math.ceil(writes.length * 0.95) - 1]
    console.log(`300 stroke acks, p95 ${Math.round(p95)} ms. Editor folder switches: ${times.map(Math.round).join(', ')} ms.`)
  } finally {
    for (const socket of sockets) socket.close()
    await Promise.all(requests.map(request => request.dispose()))
  }
})
