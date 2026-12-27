import { expect, test, type Page } from '@playwright/test'

import type { AreaClearOperation } from '../../packages/shared/src/index'
import {
  INK, contentBounds, createRoom, drawStroke, maxDarknessOverRect, operations, waitForOperations, waitForRoomReady,
} from '../support/room'

/** (#493) What a selection does to a layer — Delete and Cut — and the one
 *  outline shape nothing drew yet, the point-by-point lasso.
 *
 *  Written when the selection's Room side moved into its own hook and it
 *  turned out only half of it was covered: selectionTap draws a rectangle and
 *  clears it, clipboardAcrossRooms copies and pastes. Nothing pressed Delete,
 *  nothing cut, and nothing placed a polygon vertex — with any of the three
 *  broken the suite stayed green.
 *
 *  English so the tool is found by its accessible name, the same reason the
 *  other two selection specs ask for it. */
async function inEnglish(page: Page): Promise<void> {
  await page.addInitScript(() => { localStorage.setItem('al_locale', 'en') })
}

async function canvasBox(page: Page): Promise<{ x: number; y: number }> {
  const box = await page.locator('canvas').first().boundingBox()
  if (!box) throw new Error('e2e: the canvas has no box — is the room still loading?')
  return box
}

function selection(page: Page): Promise<{ points: number[] } | null> {
  return page.evaluate(() => window.__roomStore!.getState().selection)
}

/** A stroke to act on, then the selection tool in hand with a rectangle
 *  dragged round it. */
async function drawAndMark(page: Page): Promise<void> {
  await drawStroke(page, [[320, 280], [420, 320], [500, 300]])
  await waitForOperations(page, 'stroke', 1)
  await markRectangle(page)
}

async function markRectangle(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Select', exact: true }).click()
  const box = await canvasBox(page)
  await page.mouse.move(box.x + 280, box.y + 240)
  await page.mouse.down()
  await page.mouse.move(box.x + 560, box.y + 380, { steps: 8 })
  await page.mouse.up()
  await expect.poll(() => selection(page), { message: 'a rectangle to be selected' }).not.toBeNull()
}

async function lastAreaClear(page: Page): Promise<AreaClearOperation> {
  const op = (await operations(page)).filter((o): o is AreaClearOperation => o.type === 'area_clear').at(-1)
  if (!op) throw new Error('e2e: no area_clear in the log')
  return op
}

test.describe('what a selection does', () => {
  test('Delete clears the selected region of the active layer', async ({ page }) => {
    await inEnglish(page)
    await createRoom(page)
    await waitForRoomReady(page)
    await drawAndMark(page)
    const layerId = await page.evaluate(() => window.__roomStore!.getState().layerState.activeId)
    const inked = await contentBounds(page, layerId)
    if (!inked) throw new Error('e2e: the stroke left no content')
    expect(await maxDarknessOverRect(page, inked)).toBeGreaterThan(INK)

    await page.keyboard.press('Delete')

    await waitForOperations(page, 'area_clear', 1)
    const op = await lastAreaClear(page)
    expect(op.layerId).toBe(layerId)
    expect(op.selection).toEqual(await selection(page))
    // The whole stroke was inside the rectangle, so none of it is left on
    // screen. Read as pixels rather than hasLayerContent, which answers "was
    // this layer ever painted" and stays true after a clear.
    await expect.poll(() => maxDarknessOverRect(page, inked)).toBeLessThan(INK)
  })

  test('Cut fills the clipboard and then clears the region', async ({ page }) => {
    await inEnglish(page)
    await createRoom(page)
    await waitForRoomReady(page)
    await drawAndMark(page)

    await page.keyboard.press('Control+x')

    await waitForOperations(page, 'area_clear', 1)
    // Only after the copy took — a cut that erased first would lose the work
    // whenever the clipboard refused it.
    expect(await page.evaluate(() => localStorage.getItem('al_clipboard'))).not.toBeNull()
  })

  test('Transform can delete, undo, cut, paste and deselect from the quick column', async ({ page }) => {
    await inEnglish(page)
    await createRoom(page)
    await waitForRoomReady(page)
    await drawAndMark(page)
    const layerId = await page.evaluate(() => window.__roomStore!.getState().layerState.activeId)
    const inked = await contentBounds(page, layerId)
    if (!inked) throw new Error('e2e: the stroke left no content')
    const original = await selection(page)
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    await button('Transform').click()

    // Delete acts on the selected ink even while it is being previewed elsewhere.
    const body = page.locator('[data-transform-gizmo] polygon').first()
    await expect(body).toBeVisible()
    const frame = await body.boundingBox()
    if (!frame) throw new Error('e2e: the selection has no transform frame')
    const x = frame.x + frame.width / 5
    const y = frame.y + frame.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 150, y + 90, { steps: 8 })
    await page.mouse.up()

    await button('Delete contents').click()
    await waitForOperations(page, 'area_clear', 1)
    expect((await lastAreaClear(page)).selection).toEqual(original)
    expect((await operations(page)).some(op => op.type === 'area_transform')).toBe(false)
    await expect.poll(() => maxDarknessOverRect(page, inked)).toBeLessThan(INK)

    await page.keyboard.press('Control+z')
    await expect.poll(() => maxDarknessOverRect(page, inked)).toBeGreaterThan(INK)

    await markRectangle(page)
    await button('Transform').click()
    const beforeCut = (await operations(page)).filter(op => op.type === 'area_clear').length
    await button('Cut').click()
    await waitForOperations(page, 'area_clear', beforeCut + 1)
    await expect(button('Paste')).toBeEnabled()
    await expect.poll(() => maxDarknessOverRect(page, inked)).toBeLessThan(INK)

    await button('Paste').click()
    await expect.poll(() => maxDarknessOverRect(page, inked)).toBeGreaterThan(INK)
    await button('Delete contents').click()
    await expect.poll(() => selection(page)).toBeNull()
    await expect.poll(() => maxDarknessOverRect(page, inked)).toBeLessThan(INK)
    expect((await operations(page)).filter(op => op.type === 'area_clear')).toHaveLength(beforeCut + 1)

    await button('Paste').click()
    await expect(button('Deselect')).toBeEnabled()
    await button('Deselect').click()
    await waitForOperations(page, 'area_paste', 1)
    await expect.poll(() => selection(page)).toBeNull()
    await expect.poll(() => maxDarknessOverRect(page, inked)).toBeGreaterThan(INK)
  })

  test('a locked layer refuses Delete', async ({ page }) => {
    await inEnglish(page)
    await createRoom(page)
    await waitForRoomReady(page)
    await drawAndMark(page)
    // The local lock — a per-user view field, which is what the row's padlock
    // sets for a participant — straight through the store.
    await page.evaluate(() => {
      window.__roomStore!.getState().setLayerStateLocal(prev => {
        const id = prev.activeId
        if (!id || !prev.items[id]) return prev
        return { ...prev, items: { ...prev.items, [id]: { ...prev.items[id], locked: true } } }
      })
    })

    // Two gates refuse this — the selection's own check and the lock gate in
    // dispatchOp (#518) — and either alone is enough, so this goes red only
    // with both gone. That is the contract: the layer stays untouched.
    await page.keyboard.press('Delete')
    // Nothing to wait for but time: give a dispatch every chance to land.
    await page.waitForTimeout(500)
    expect((await operations(page)).filter(o => o.type === 'area_clear')).toHaveLength(0)
  })

  test('the point-by-point lasso places vertices and closes on a double-click', async ({ page }) => {
    await inEnglish(page)
    await createRoom(page)
    await waitForRoomReady(page)
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    await page.evaluate(() => window.__roomStore!.getState().setToolSetting('selection', 'shape', 'polygon'))

    const box = await canvasBox(page)
    await page.mouse.click(box.x + 300, box.y + 250)
    await page.mouse.click(box.x + 550, box.y + 260)
    await expect.poll(() => page.evaluate(() => window.__roomStore!.getState().pendingSelection?.length ?? 0))
      .toBe(4)
    // Still open: two vertices are a line, and a line is not a region.
    expect(await selection(page)).toBeNull()

    await page.mouse.dblclick(box.x + 420, box.y + 450)

    await expect.poll(() => selection(page), { message: 'the lasso to close' }).not.toBeNull()
    expect(await page.evaluate(() => window.__roomStore!.getState().pendingSelection)).toBeNull()
  })

  // (#446) The same actions as buttons in the quick column — a tablet has no
  // Ctrl, so without them cut/copy/paste exist only for a keyboard. Each is
  // disabled exactly when it would do nothing.
  test('the quick column’s buttons copy, delete and deselect, and wait for something to act on', async ({ page }) => {
    await inEnglish(page)
    await createRoom(page)
    await waitForRoomReady(page)
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    const button = (name: string) => page.getByRole('button', { name, exact: true })

    // Nothing selected yet, nothing on the clipboard: nothing to press.
    await expect(button('Copy')).toBeDisabled()
    await expect(button('Paste')).toBeDisabled()
    await expect(button('Deselect')).toBeDisabled()

    // Back to the pencil for the stroke; drawAndMark picks the tool up again.
    await page.evaluate(() => window.__roomStore!.getState().setTool('pencil'))
    await drawAndMark(page)
    await button('Copy').click()
    await expect.poll(() => page.evaluate(() => localStorage.getItem('al_clipboard'))).not.toBeNull()
    await expect(button('Paste')).toBeEnabled()

    await button('Delete contents').click()
    await waitForOperations(page, 'area_clear', 1)

    await button('Deselect').click()
    await expect.poll(() => selection(page)).toBeNull()
  })
})

test('the wand is a selection group member and switching methods preserves a finished selection', async ({ page }) => {
  await inEnglish(page)
  await createRoom(page)
  await waitForRoomReady(page)
  await drawAndMark(page)
  const original = await selection(page)
  const group = page.getByRole('button', { name: 'Select', exact: true })
  await group.click()
  await page.getByRole('option', { name: 'Magic wand' }).click()
  await expect(page.getByRole('switch', { name: 'Magic wand' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Selection options' })).toHaveCount(0)
  await page.getByRole('button', { name: /Tool settings/ }).click()
  const sample = page.getByRole('switch', { name: 'Sample all layers' })
  await expect(sample).toBeVisible()
  const quickGap = page.locator('[data-quick-track] [role=slider]').last()
  const panelGap = page.locator('[class*="toolSettingsPanel"] [role=slider]').nth(1)
  await expect(quickGap).toHaveAttribute('aria-valuenow', '3')
  await quickGap.press('End')
  await expect(panelGap).toHaveAttribute('aria-valuenow', '10')
  await panelGap.press('Home')
  await expect(quickGap).toHaveAttribute('aria-valuenow', '0')
  await expect(page.getByRole('button', { name: 'Invert selection' })).toBeVisible()
  expect(await selection(page)).toEqual(original)
  await group.click()
  await page.getByRole('option', { name: 'Freehand lasso' }).click()
  await expect(sample).toHaveCount(0)
  expect(await selection(page)).toEqual(original)
})

test('selection modifiers only affect the gesture that starts with them held', async ({ page }) => {
  await inEnglish(page)
  await createRoom(page)
  await waitForRoomReady(page)
  await markRectangle(page)
  const box = await canvasBox(page)
  async function mark(keys: string[], x: number, y: number) {
    await page.mouse.move(box.x + x, box.y + y)
    for (const key of keys) await page.keyboard.down(key)
    await page.mouse.down()
    for (const key of keys) await page.keyboard.up(key)
    await page.mouse.move(box.x + x + 40, box.y + y + 40, { steps: 4 })
    await page.mouse.up()
    return (await selection(page))?.points
  }
  const both = await mark(['Shift'], 190, 250)
  expect(both!.length).toBeGreaterThan(8)
  const hole = await mark(['Alt'], 310, 260)
  expect(hole!.length).toBeGreaterThan(both!.length)
  const intersection = await mark(['Shift', 'Alt'], 385, 275)
  expect(intersection).toHaveLength(8)
  expect(await mark([], 190, 250)).toHaveLength(8)
})
