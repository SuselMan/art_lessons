import { expect, test, type Page } from '@playwright/test'

import { slow } from '../support/pace'
import { createRoom, drawStroke, joinRoom, operations, waitForOperations, waitForRoomReady } from '../support/room'

async function openClass(page: Page) {
  const panel = page.getByRole('region', { name: 'Class', exact: true })
  if (!await panel.isVisible()) await page.getByRole('button', { name: /^Open Class/ }).click()
  return panel
}

function currentBoard(page: Page) {
  return page.evaluate(() => {
    const state = window.__roomStore?.getState()
    return state?.assignmentCanvasId ?? state?.boardId
  })
}

test('assignment overview disables history for the hidden teacher board', async ({ page }) => {
  await createRoom(page)
  await waitForRoomReady(page)
  await drawStroke(page, [[320, 300], [520, 300]])
  await waitForOperations(page, 'stroke')

  const places = await openClass(page)
  await places.getByRole('button', { name: 'New assignment', exact: true }).click()
  await places.getByRole('button', { name: 'Hand out', exact: true }).click()
  await places.getByRole('button', { name: 'Assignment 1', exact: true }).click()
  const gallery = page.getByRole('region', { name: 'Assignment 1' })
  await expect(gallery).toBeVisible()

  const header = page.getByRole('banner')
  const undo = header.getByRole('button', { name: 'Undo', exact: true })
  const redo = header.getByRole('button', { name: 'Redo', exact: true })
  await expect(page.locator('[inert] button[data-slot][aria-label="Undo"]')).toHaveCount(1)
  await expect(undo).toBeDisabled()
  await expect(redo).toBeDisabled()
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+Shift+z')

  await places.getByRole('button', { name: "Teacher's board", exact: true }).click()
  await expect(gallery).toHaveCount(0)
  await expect(undo).toBeEnabled()
  await expect(redo).toBeDisabled()
  expect((await operations(page)).filter(op => op.type === 'operation_undo' || op.type === 'operation_redo')).toHaveLength(0)
})

test('a private assignment board opens for a classmate only after accepting the teacher’s invitation', { tag: '@two-browsers' }, async ({ page: teacher, browser }, testInfo) => {
  test.setTimeout(slow(120_000))
  await teacher.addInitScript(() => localStorage.setItem('al_theme', 'dark'))
  const lesson = await createRoom(teacher, 'Class navigation')
  const controls = teacher.getByRole('group', { name: 'Class and voice controls' })
  const invite = controls.getByRole('button', { name: 'Invite everyone', exact: true })
  const aliceContext = await browser.newContext()
  const bobContext = await browser.newContext()
  try {
    const alice = await aliceContext.newPage()
    const bob = await bobContext.newPage()
    await bob.addInitScript(() => localStorage.setItem('al_theme', 'dark'))
    await joinRoom(alice, lesson, 'Alice')
    await joinRoom(bob, lesson, 'Bob')

    const places = await openClass(teacher)
    await expect(controls).toHaveCount(0)
    const aliceMenu = teacher.locator('li').filter({ has: teacher.getByText('Alice', { exact: true }) })
      .getByRole('button', { name: 'More actions', exact: true })
    const visitAlice = teacher.getByRole('menuitem', { name: 'Go to participant', exact: true })
    await aliceMenu.click({ timeout: slow(5_000) })
    await expect(visitAlice).toHaveCount(0)
    await teacher.keyboard.press('Escape')
    await places.getByRole('button', { name: 'New assignment', exact: true }).click()
    await places.getByRole('button', { name: 'Hand out', exact: true }).click()
    await expect.poll(async () => {
      const board = await currentBoard(bob)
      return Boolean(board && board !== lesson)
    }).toBe(true)
    const bobsBoard = await currentBoard(bob)
    await expect.poll(async () => {
      const board = await currentBoard(alice)
      return Boolean(board && board !== lesson)
    }).toBe(true)
    const alicesBoard = await currentBoard(alice)
    expect(alicesBoard).not.toBe(bobsBoard)
    await aliceMenu.click({ timeout: slow(5_000) })
    await visitAlice.click({ timeout: slow(5_000) })
    await expect.poll(() => currentBoard(teacher)).toBe(alicesBoard)
    const teacherReturn = controls.getByRole('button', { name: 'Back to the teacher’s board', exact: true })
    await teacherReturn.click()
    await expect.poll(() => currentBoard(teacher)).toBe(lesson)
    await expect(teacherReturn).toHaveCount(0)

    const assignment = places.getByRole('button', { name: 'Assignment 1', exact: true })
    const assignmentIcon = assignment.locator('.material-symbols-outlined')
    const rowBackground = () => assignment.evaluate(button => getComputedStyle(button.parentElement!).backgroundColor)
    const restingBackground = await rowBackground()
    await assignmentIcon.hover({ timeout: slow(5_000) })
    await expect.poll(rowBackground).not.toBe(restingBackground)
    await expect(assignment).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await assignmentIcon.click({ timeout: slow(5_000) })
    const gallery = teacher.getByRole('region', { name: 'Assignment 1' })
    await expect(gallery).toBeVisible()
    const expectGalleryPadding = async (padding: number) => {
      const insets = await gallery.getByRole('heading', { name: 'Assignment 1' }).evaluate((heading) => {
        const panel = heading.closest('section')!.getBoundingClientRect()
        const title = heading.getBoundingClientRect()
        const thumbnail = heading.closest('section')!.getElementsByTagName('img')[0]?.getBoundingClientRect()
        return { top: title.top - panel.top, left: title.left - panel.left, thumbnail: thumbnail && thumbnail.left - panel.left }
      })
      expect(insets.top).toBeCloseTo(padding, 0)
      expect(insets.left).toBeCloseTo(padding, 0)
      if (insets.thumbnail !== undefined) expect(insets.thumbnail).toBeGreaterThanOrEqual(padding)
    }
    await expectGalleryPadding(24)
    const classDock = () => places.evaluate(panel => panel.getBoundingClientRect().left < window.innerWidth / 2 ? 'left' : 'right')
    expect(await classDock()).toBe('right')

    await places.getByRole('button', { name: "Teacher's board", exact: true }).locator('.material-symbols-outlined').click({ timeout: slow(5_000) })
    await expect(gallery).toHaveCount(0)
    expect(await classDock()).toBe('right')
    await teacher.getByRole('button', { name: 'Menu', exact: true }).click()
    await teacher.getByRole('menuitem', { name: 'Settings', exact: true }).click()
    const general = teacher.getByRole('dialog', { name: 'Settings', exact: true })
    await general.getByRole('radio', { name: 'Left-handed' }).click()
    await general.getByRole('button', { name: 'Close', exact: true }).click()
    expect(await classDock()).toBe('left')
    const assignmentRow = assignment.locator('..')
    const presence = assignmentRow.getByRole('button', { name: /Alice.*Bob|Bob.*Alice/ })
    await presence.hover({ timeout: slow(5_000) })
    await expect(teacher.getByRole('tooltip')).toContainText('Alice')
    await presence.click({ timeout: slow(5_000) })
    const bobCard = gallery.getByRole('button', { name: 'Bob', exact: true })
    await expect(bobCard).toBeVisible()
    await expect.poll(() => bobCard.locator('img').evaluateAll(images =>
      images.some(image => image instanceof HTMLImageElement && Math.max(image.naturalWidth, image.naturalHeight) === 600),
    ), { timeout: slow(5_000) }).toBe(true)
    expect(await classDock()).toBe('left')
    await expectGalleryPadding(24)
    await teacher.screenshot({ path: testInfo.outputPath('desktop-gallery.png') })
    const gridSize = gallery.getByRole('button', { name: 'Thumbnail size' })
    const closeGallery = gallery.getByRole('button', { name: 'Close', exact: true })
    const centerY = (button: typeof gridSize) =>
      button.evaluate(element => {
        const { top, height } = element.getBoundingClientRect()
        return top + height / 2
      })
    const teacherViewport = teacher.viewportSize()!
    await expect.poll(async () => Math.abs(await centerY(gridSize) - await centerY(closeGallery))).toBeLessThan(1)
    await teacher.setViewportSize({ width: 390, height: 800 })
    await expect.poll(async () => Math.abs(await centerY(gridSize) - await centerY(closeGallery))).toBeLessThan(1)
    await expectGalleryPadding(12)
    await teacher.screenshot({ path: testInfo.outputPath('narrow-gallery-header.png') })
    await teacher.setViewportSize(teacherViewport)
    await gridSize.click()
    await expect(teacher.getByRole('option', { selected: true })).toHaveAccessibleName('Medium')
    await teacher.screenshot({ path: testInfo.outputPath('desktop-gallery-picker.png') })
    await teacher.keyboard.press('Escape')
    await expect(gallery).toBeVisible()
    await gallery.getByRole('button', { name: 'Alice', exact: true }).click()
    await expect.poll(() => currentBoard(teacher)).toBe(alicesBoard)

    await invite.click()
    const go = bob.getByRole('button', { name: 'Go to board', exact: true })
    await expect(go).toBeVisible()
    expect(await currentBoard(bob)).toBe(bobsBoard)
    expect(await bob.evaluate(id => window.__roomStore?.getState().boards.some(board => board.id === id), alicesBoard)).toBe(false)
    await go.click()
    await expect.poll(() => currentBoard(bob)).toBe(alicesBoard)

    const bobsPlaces = await openClass(bob)
    await bobsPlaces.getByRole('button', { name: 'Assignment 1', exact: true }).click()
    await expect.poll(() => currentBoard(bob)).toBe(bobsBoard)
    await expect(bob.getByRole('region', { name: 'Assignment 1' })).toHaveCount(0)

    await expect(bob.getByRole('button', { name: 'Close viewer', exact: true })).toHaveCount(0)
    await bobsPlaces.getByRole('button', { name: 'Watch teacher’s board', exact: true }).click()
    await expect(bob.getByRole('button', { name: 'Close viewer', exact: true })).toBeVisible()
    const viewer = bob.getByRole('region', { name: 'Watch teacher’s board', exact: true })
    await viewer.locator('iframe').contentFrame().locator('html[data-board-observer]').waitFor()
    const handle = viewer.getByRole('button', { name: 'Resize teacher’s board viewer' })
    const widthOfViewer = () => viewer.evaluate(element => element.getBoundingClientRect().width)
    const initialWidth = await widthOfViewer()
    const corner = (await handle.boundingBox())!
    await bob.mouse.move(corner.x + 16, corner.y + 16)
    await bob.mouse.down()
    await bob.mouse.move(corner.x - 64, corner.y - 36, { steps: 4 })
    await bob.mouse.up()
    await expect.poll(widthOfViewer).toBeLessThan(initialWidth)
    if (browser.browserType().name() === 'chromium') {
      const session = await bobContext.newCDPSession(bob)
      const box = (await viewer.locator('iframe').boundingBox())!
      const x = Math.round(box.x + box.width / 2)
      const y = Math.round(box.y + box.height / 2)
      const touchPoints = (distance: number) => [{ x: x - distance, y, id: 1 }, { x: x + distance, y, id: 2 }]
      const shrunkWidth = await widthOfViewer()
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touchPoints(40) })
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: touchPoints(70) })
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await session.detach()
      await expect.poll(widthOfViewer).toBeGreaterThan(shrunkWidth)
    }
    const desktop = bob.viewportSize()!
    await bob.setViewportSize({ width: 390, height: 360 })
    await expect(viewer).toBeInViewport({ ratio: 1 })
    await bob.setViewportSize(desktop)
    await expect(viewer.getByRole('button', { name: 'Minimize', exact: true })).toHaveCount(0)
    await bob.getByRole('button', { name: 'Close viewer', exact: true }).click()
    await bobsPlaces.getByRole('button', { name: 'Watch teacher’s board', exact: true }).click()
    await viewer.getByRole('button', { name: 'Go to board', exact: true }).click()
    await expect(viewer).toHaveCount(0)
    await expect.poll(() => currentBoard(bob)).toBe(lesson)

    await teacher.getByRole('button', { name: 'Menu', exact: true }).click()
    await teacher.getByRole('menuitem', { name: 'Settings', exact: true }).click()
    const settings = teacher.getByRole('dialog', { name: 'Settings', exact: true })
    await settings.getByRole('tab', { name: 'Tools', exact: true }).click()
    await settings.getByRole('switch', { name: "Students see each other's work" }).click()
    await expect.poll(() => bob.evaluate(() => window.__roomStore?.getState().classVisibility)).toBe('class')
    await bobsPlaces.getByRole('button', { name: 'Assignment 1', exact: true }).click()
    const studentGallery = bob.getByRole('region', { name: 'Assignment 1', exact: true })
    await expect(studentGallery.getByRole('button', { name: /^(Alice|Bob)$/ }).first()).toHaveAccessibleName('Bob')
    await expect(studentGallery.getByText('Your board', { exact: true })).toBeVisible()
    await studentGallery.getByRole('button', { name: 'Alice', exact: true }).click()
    await expect.poll(() => currentBoard(bob)).toBe(alicesBoard)
    await bob.getByRole('button', { name: 'Back to works' }).click()
    await expect(studentGallery).toBeVisible()

    const size = studentGallery.getByRole('button', { name: 'Thumbnail size' })
    await size.click()
    await bob.getByRole('option', { name: 'Small', exact: true }).click()
    await expect(size).toHaveAttribute('title', /Small/)
    await bob.goto(`/room/${lesson}`)
    await waitForRoomReady(bob)
    const reloadedPlaces = await openClass(bob)
    await reloadedPlaces.getByRole('button', { name: 'Assignment 1', exact: true }).click()
    await expect(size).toHaveAttribute('title', /Small/)

    await bob.setViewportSize({ width: 390, height: 844 })
    await expect(studentGallery).toBeVisible()
    await bob.screenshot({ path: testInfo.outputPath('narrow-gallery.png') })
    await studentGallery.getByRole('button', { name: 'Alice', exact: true }).click()
    const pill = bob.getByRole('group', { name: 'Class and voice controls' })
    await expect(pill).toBeInViewport({ ratio: 1 })
    await bob.setViewportSize({ width: 844, height: 390 })
    await expect(pill).toBeInViewport({ ratio: 1 })
    await pill.getByRole('button', { name: 'Back to your work', exact: true }).click()
    await expect.poll(() => currentBoard(bob)).toBe(bobsBoard)
    await expect(pill.getByRole('button', { name: 'Back to your work', exact: true })).toHaveCount(0)
  } finally {
    await Promise.all([aliceContext.close(), bobContext.close()])
  }
})
