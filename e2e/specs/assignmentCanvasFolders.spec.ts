import { expect, test } from '@playwright/test'

import { createRoom, drawStroke, joinRoom, waitForOperations } from '../support/room'

test('assignment canvases stay in one lesson and show live ink before pen-up', async ({ page: teacher, browser }) => {
  test.skip(process.env.GRAFETTO_ASSIGNMENT_CANVAS_FOLDERS !== '1', 'Requires folder assignments')
  test.setTimeout(120_000)
  const joins: string[] = []
  teacher.on('websocket', socket => socket.on('framesent', ({ payload }) => {
    if (typeof payload === 'string' && payload.includes('"join_room"')) joins.push(payload)
  }))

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
      await student.mouse.move(box.x + 520, box.y + 370, { steps: 12 })
      await expect(image).toBeVisible()
      const before = await image.getAttribute('src')
      await student.mouse.move(box.x + 690, box.y + 420, { steps: 24 })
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
  } finally {
    await context.close()
  }
})
