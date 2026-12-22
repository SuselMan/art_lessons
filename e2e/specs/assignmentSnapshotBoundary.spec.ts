import { expect, test, type Page } from '@playwright/test'
import { createRoom, drawStroke, joinRoom, waitForOperations, waitForRoomReady } from '../support/room'

async function pixels(page: Page) {
  return page.evaluate(async () => {
    const blob = await window.__engine!.exportPNG(true)
    if (!blob) throw new Error('Empty export')
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())))
  })
}

test('personal canvas restores the hundredth stroke and can undo and redo it', async ({ page: teacher, browser }) => {
  test.skip(process.env.GRAFETTO_ASSIGNMENT_CANVAS_FOLDERS !== '1', 'Requires folder assignments')
  test.setTimeout(480_000)
  const lesson = await createRoom(teacher, 'Folder boundary')
  const context = await browser.newContext()
  try {
    const student = await context.newPage()
    await joinRoom(student, lesson, 'Alice')
    const places = teacher.getByRole('region', { name: 'Class' })
    if (!await places.isVisible()) await teacher.getByRole('button', { name: /^Open Class/ }).click()
    await places.getByRole('button', { name: 'New assignment', exact: true }).click()
    await places.getByRole('button', { name: 'Hand out', exact: true }).click()

    await expect.poll(() => student.evaluate(() => {
      const room = window.__roomStore?.getState()
      return [room?.boardId, Boolean(room?.boards.find(b => b.id === room.assignmentCanvasId)?.canvasFolder)]
    })).toEqual([lesson, true])
    const folder = await student.evaluate(() => window.__roomStore!.getState().assignmentCanvasId)
    const box = (await student.locator('canvas').first().boundingBox())!
    for (let i = 0; i < 99; i++) {
      const x = box.x + 390 + (i % 10) * 28
      const y = box.y + 250 + Math.floor(i / 10) * 16
      await student.mouse.move(x, y)
      await student.mouse.down()
      await student.mouse.move(x + 12, y)
      await student.mouse.up()
    }
    await waitForOperations(student, 'stroke', 99)
    const before = await pixels(student)
    await drawStroke(student, [[430, 490], [610, 495]])
    await waitForOperations(student, 'stroke', 100)
    const after = await pixels(student)
    expect(after).not.toEqual(before)
    await expect.poll(async () => {
      const res = await student.request.get(`/api/rooms/${lesson}/folders/${folder}/snapshots`)
      return res.status() === 200 ? (await res.json()).seq : 0
    }).toBe(100)
    await student.goto(`/room/${lesson}`)
    await waitForRoomReady(student)
    await expect.poll(() => student.evaluate(() => window.__roomStore!.getState().assignmentCanvasId)).toBe(folder)
    await waitForOperations(student, 'stroke', 100)
    await expect.poll(() => pixels(student)).toEqual(after)
    await student.keyboard.press('Control+z')
    await expect.poll(() => pixels(student)).toEqual(before)
    await student.keyboard.press('Control+Shift+z')
    await expect.poll(() => pixels(student)).toEqual(after)
  } finally {
    await context.close()
  }
})
