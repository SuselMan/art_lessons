import { expect, test, type Page } from '@playwright/test'
import { createRoom, waitForRoomReady } from '../support/room'

test.use({ actionTimeout: 15_000 })

async function settings(page: Page) {
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Settings', exact: true }).click()
  return page.getByRole('dialog', { name: 'Settings', exact: true })
}

test('colour targets, native smudge default and direct numeric input', async ({ page }) => {
  await createRoom(page)
  await waitForRoomReady(page)
  await page.evaluate(() => window.__roomStore!.getState().setTool('shape'))
  const well = page.locator('aside[class*="toolbar"] button[aria-expanded]').first()
  const box = (await well.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + 3)
  await expect.poll(() => page.evaluate(() => window.__roomStore!.getState().shapeSwatch)).toBe('stroke')
  await expect(page.getByRole('dialog', { name: 'Color', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await well.click()
  await expect.poll(() => page.evaluate(() => window.__roomStore!.getState().shapeSwatch)).toBe('fill')
  await page.keyboard.press('Escape')
  await page.evaluate(() => window.__roomStore!.getState().setTool('pencil'))
  const size = page.locator('[class*="quickSettingsBar"]').getByRole('textbox', { name: 'Size', exact: true })
  await expect(size).toHaveCSS('font-size', '9px')
  await expect(size).toHaveCSS('text-align', 'center')
  if (process.env.QA_QUICK_SCREENSHOT) await page.screenshot({ path: process.env.QA_QUICK_SCREENSHOT })
  await size.fill('27'); await size.press('Enter')
  await expect.poll(() => page.evaluate(() => window.__roomStore!.getState().toolSettings.pencil.size)).toBe(27)
  await size.fill('91'); await size.press('Escape')
  await expect(size).toHaveValue('27px')
  await size.fill('0'); await size.press('Enter')
  await expect.poll(() => page.evaluate(() => window.__roomStore!.getState().toolSettings.pencil.size)).toBeGreaterThan(0)
  expect(await page.evaluate(() => window.__roomStore!.getState().toolSettings.smudge.opacity)).toBe(0.5)
})

test('brush picker reveals the selected brush on its first frame', async ({ page }) => {
  await createRoom(page)
  await waitForRoomReady(page)
  const trigger = page.getByRole('button', { name: 'Drawing tool', exact: true })
    .and(page.locator('button:not([data-slot])'))
  await page.addStyleTag({ content: '[role="listbox"] { max-height: 125px !important; scroll-behavior: smooth; }' })

  const open = () => trigger.evaluate(button => new Promise<{
    scrollTop: number
    selectedVisible: boolean
    focused: boolean
  }>(resolve => {
    (button as HTMLButtonElement).click()
    requestAnimationFrame(() => {
      const list = document.querySelector<HTMLElement>('[role="listbox"]')!
      const selected = list.querySelector('[aria-selected="true"]')!
      const bounds = list.getBoundingClientRect()
      const row = selected.getBoundingClientRect()
      resolve({
        scrollTop: list.scrollTop,
        selectedVisible: row.top >= bounds.top && row.bottom <= bounds.bottom,
        focused: document.activeElement === selected,
      })
    })
  }))

  expect(await open()).toEqual({ scrollTop: 0, selectedVisible: true, focused: true })
  await page.keyboard.press('Escape')
  await page.evaluate(() => window.__roomStore!.getState().setTool('brushPen'))
  const reopened = await open()
  expect(reopened.scrollTop).toBeGreaterThan(0)
  expect(reopened.selectedVisible).toBe(true)
  expect(reopened.focused).toBe(true)
})

test('settings use switches and segments, tooltip dismisses without closing settings, each tab resets', async ({ page, context }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => { localStorage.setItem('al_theme', 'dark'); localStorage.setItem('al_debug_tools', 'true'); localStorage.setItem('al_device_type', 'tablet') })
  await createRoom(page); await waitForRoomReady(page)
  const dialog = await settings(page)
  const sound = dialog.getByRole('switch', { name: 'Interface sounds', exact: true })
  await expect(sound).toHaveCount(0)
  await dialog.getByRole('tab', { name: 'Sound', exact: true }).click()
  await sound.click()
  await expect(sound).toHaveAttribute('aria-checked', 'true')
  const thumb = sound.locator('span').last()
  const darkSurface = await thumb.evaluate(el => { const probe = document.createElement('span'); probe.style.color = 'var(--color-surface)'; el.append(probe); const result = getComputedStyle(probe).color; probe.remove(); return result })
  await expect.poll(() => thumb.evaluate(el => getComputedStyle(el).backgroundColor)).toBe(darkSurface)
  await dialog.getByRole('tab', { name: 'General', exact: true }).click()
  const minimal = dialog.getByRole('switch', { name: 'Minimal UI', exact: true })
  await expect(minimal).toHaveAttribute('aria-checked', 'true')
  const tapMode = dialog.getByRole('radiogroup', { name: 'Hide panels', exact: true })
  await expect(tapMode).toBeVisible()
  await minimal.click()
  await expect(tapMode).toHaveCount(0)
  await minimal.click()
  await expect(tapMode).toBeVisible()
  await expect(dialog.getByText("Graphite on paper while you draw, and the interface's own clicks.", { exact: true })).toHaveCount(0)
  await expect(dialog.getByText('Swaps the tool and side panels. Saved in this browser.', { exact: true })).toHaveCount(0)
  const segment = dialog.getByRole('radio', { name: 'Left-handed', exact: true })
  await segment.click()
  const selectedStyle = () => segment.evaluate(el => { const s = getComputedStyle(el); return { color: s.color, background: s.backgroundColor } })
  // A tablet keeps :hover after a tap. Selecting must remain accented before blur.
  const expectedSelected = await segment.evaluate(el => {
    const probe = document.createElement('span')
    probe.style.cssText = 'color: var(--color-text); background: color-mix(in srgb, var(--color-accent) 32%, var(--color-surface-2))'
    el.append(probe)
    const style = getComputedStyle(probe)
    const expected = { color: style.color, background: style.backgroundColor }
    probe.remove()
    return expected
  })
  await expect.poll(selectedStyle).toEqual(expectedSelected)
  const focusedStyle = await selectedStyle()
  await page.mouse.move(0, 0)
  await dialog.getByRole('heading', { name: 'Settings', exact: true }).click()
  await expect.poll(selectedStyle).toEqual(focusedStyle)
  const resetStyle = () => dialog.getByRole('button', { name: 'Reset to defaults', exact: true }).evaluate(el => {
    const s = getComputedStyle(el)
    return [s.backgroundColor, s.color, s.fontSize, s.fontWeight, s.border, s.padding, s.minHeight, s.borderRadius]
  })
  const commonResetStyle = await resetStyle()
  await dialog.getByRole('button', { name: 'More information', exact: true }).focus()
  await expect(page.getByRole('tooltip')).toContainText('movable cluster')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('tooltip')).toBeHidden()
  await expect(dialog).toBeVisible()
  await dialog.screenshot({ path: process.env.QA_SETTINGS_SCREENSHOT || info.outputPath('settings-general.png') })
  await dialog.getByRole('button', { name: 'Reset to defaults', exact: true }).click()
  await expect(dialog.getByRole('radio', { name: 'Right-handed', exact: true })).toHaveAttribute('aria-checked', 'true')
  await dialog.getByRole('tab', { name: 'Sound', exact: true }).click()
  expect(await resetStyle()).toEqual(commonResetStyle)
  await expect(sound).toHaveAttribute('aria-checked', 'true')
  await dialog.getByRole('button', { name: 'Reset to defaults', exact: true }).click()
  await expect(sound).toHaveAttribute('aria-checked', 'false')
  await dialog.getByRole('tab', { name: 'Pen', exact: true }).click()
  expect(await resetStyle()).toEqual(commonResetStyle)
  await expect(dialog.getByRole('button', { name: 'Reset to defaults', exact: true })).toBeVisible()
  const responsePresets = dialog.getByRole('radiogroup', { name: 'Pressure response', exact: true })
  await responsePresets.getByRole('radio', { name: 'Softer', exact: true }).click()
  await expect(responsePresets.getByRole('radio', { name: 'Softer', exact: true })).toHaveAttribute('aria-checked', 'true')
  const graph = dialog.locator('svg[role="img"]')
  const graphBox = (await graph.boundingBox())!
  await page.mouse.click(graphBox.x + graphBox.width * .4, graphBox.y + graphBox.height * .25)
  await expect(responsePresets.getByRole('radio', { checked: true })).toHaveCount(0)
  await responsePresets.getByRole('radio', { name: 'Linear', exact: true }).click()
  if (process.env.QA_PEN_SCREENSHOT) await dialog.screenshot({ path: process.env.QA_PEN_SCREENSHOT })
  await dialog.getByRole('button', { name: /^Calibrate/ }).click()
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(dialog.getByRole('button', { name: /^Calibrate/ })).toBeFocused()
  await dialog.getByRole('tab', { name: 'Tools', exact: true }).click()
  expect(await resetStyle()).toEqual(commonResetStyle)
  await expect(dialog.getByRole('button', { name: 'Reset to defaults', exact: true })).toBeVisible()
  await expect(dialog.getByRole('switch', { name: /students see/i })).toHaveCount(0)
  await page.setViewportSize({ width: 768, height: 1024 })
  await expect.poll(() => dialog.locator('[class*="toolsPicker"]').evaluate(el => getComputedStyle(el).padding)).toBe('0px')
  await dialog.screenshot({ path: process.env.QA_TOOLS_SCREENSHOT || info.outputPath('settings-tools.png') })
  const overflow = await dialog.evaluate(el => el.scrollWidth > el.clientWidth)
  expect(overflow).toBe(false)
  await dialog.getByRole('tab', { name: 'Access', exact: true }).click()
  expect(await resetStyle()).toEqual(commonResetStyle)
  await expect(dialog.getByText('The link is the key — anyone who has it can open this project.', { exact: true })).toHaveCount(0)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(page.url()).origin })
  await dialog.getByRole('button', { name: 'Copy link', exact: true }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url())
  await dialog.getByRole('button', { name: 'Add password', exact: true }).click()
  await dialog.getByPlaceholder('Set a password (optional)', { exact: true }).fill('settings-test-secret')
  await dialog.getByRole('button', { name: 'Set', exact: true }).click()
  await dialog.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'Add password', exact: true })).toBeVisible()
  await expect(dialog.getByRole('heading', { name: 'Invited', exact: true })).toHaveCount(0)
  await expect(dialog.getByPlaceholder('Email address', { exact: true })).toHaveCount(0)
  const inviteOnly = dialog.getByRole('radio', { name: 'Only people you invite', exact: true })
  await inviteOnly.click()
  await expect(dialog.getByRole('heading', { name: 'Invited', exact: true })).toBeVisible()
  await dialog.getByPlaceholder('Email address', { exact: true }).fill('settings-check@example.test')
  await dialog.getByRole('button', { name: 'Invite', exact: true }).click()
  await expect(dialog.getByText('settings-check@example.test', { exact: true })).toBeVisible()
  await dialog.getByRole('radio', { name: 'Anyone with the link', exact: true }).click()
  await expect(dialog.getByRole('heading', { name: 'Invited', exact: true })).toHaveCount(0)
  await expect(dialog.getByText('settings-check@example.test', { exact: true })).toHaveCount(0)
  await inviteOnly.click()
  await expect(dialog.getByText('settings-check@example.test', { exact: true })).toBeVisible()
  if (process.env.QA_ACCESS_SCREENSHOT) await dialog.screenshot({ path: process.env.QA_ACCESS_SCREENSHOT })
  await expect(dialog.getByRole('button', { name: 'Reset to defaults', exact: true })).toBeVisible()
  await dialog.getByRole('tab', { name: 'Hotkeys', exact: true }).click()
  expect(await resetStyle()).toEqual(commonResetStyle)
  await expect(dialog.getByRole('button', { name: 'Reset to defaults', exact: true })).toBeVisible()
  await expect(dialog.getByRole('heading', { name: 'History', exact: true })).toBeVisible()
  await expect(dialog.getByRole('heading', { name: 'Drawing tools', exact: true })).toBeVisible()
  await expect(dialog.getByRole('heading', { name: 'Brush settings', exact: true })).toBeVisible()
  await expect(dialog.getByRole('heading', { name: 'Canvas and navigation', exact: true })).toBeVisible()
  if (process.env.QA_HOTKEYS_SCREENSHOT) await dialog.screenshot({ path: process.env.QA_HOTKEYS_SCREENSHOT })
  await dialog.getByRole('tab', { name: 'Debug', exact: true }).click()
  expect(await resetStyle()).toEqual(commonResetStyle)
  await dialog.getByRole('tab', { name: 'Sound', exact: true }).click()
  await page.evaluate(async () => {
    const path = '/src/stores/settingsStore.ts'
    const { useSettingsStore } = await import(/* @vite-ignore */ path) as typeof import('../../apps/web/src/stores/settingsStore')
    useSettingsStore.getState().setTheme('light')
  })
  await expect.poll(() => thumb.evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(255, 255, 255)')
  await page.setViewportSize({ width: 320, height: 700 })
  expect(await dialog.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(false)
  expect(errors).toEqual([])
})

test('confirmed Freeze has a visible state and a clear toast', async ({ page }) => {
  await createRoom(page); await waitForRoomReady(page)
  await page.getByRole('button', { name: 'Open Class', exact: true }).click()
  const freeze = page.getByRole('button', { name: 'Freeze board', exact: true })
  await expect(freeze).toContainText('Not frozen')
  await freeze.click()
  const unfreeze = page.getByRole('button', { name: 'Unfreeze board', exact: true })
  await expect(unfreeze).toHaveAttribute('aria-pressed', 'true')
  await expect(unfreeze).toContainText('Frozen')
  await expect(page.getByText('Drawing on this board is frozen for students. The teacher can continue drawing.', { exact: true })).toBeVisible()
  await unfreeze.click()
  await expect(page.getByText('Students can draw on this board again.', { exact: true })).toBeVisible()
})

test('left-handed minimal UI animates its right edge and offers Fit after a pinch', async ({ page, context }) => {
  await page.addInitScript(() => {
    localStorage.setItem('al_device_type', 'tablet')
    localStorage.setItem('al_minimal_ui', 'true')
    localStorage.setItem('al_minimal_ui_tap', 'single')
    localStorage.setItem('al_handedness', 'left')
  })
  await createRoom(page); await waitForRoomReady(page)
  const quick = page.locator('[class*="quickSettingsBar"]').first()
  expect(await quick.evaluate(el => getComputedStyle(el).transitionProperty)).toContain('right')
  const cdp = await context.newCDPSession(page)
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 650, y: 500 }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(() => quick.evaluate(el => getComputedStyle(el).top)).toBe('0px')
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 550, y: 400 }, { x: 750, y: 400 }] })
  for (let i = 1; i <= 5; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 550 - i * 10, y: 400 - i * 5 }, { x: 750 + i * 10, y: 400 + i * 5 }] })
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.getByRole('button', { name: 'Fit', exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.__roomStore!.getState().viewport.angle)).toBe(0)
  expect(await page.evaluate(() => window.__roomStore!.getState().viewport.zoom)).toBeLessThan(1)
  await cdp.detach()
})


test('gallery filters reuse the shared option menu and apply role/category filters', async ({ page }) => {
  await createRoom(page); await waitForRoomReady(page)
  const dialog = await settings(page)
  await dialog.getByRole('tab', { name: 'Tools', exact: true }).click()
  await dialog.getByRole('button', { name: /More brushes/ }).click()
  const gallery = page.getByRole('dialog').filter({ has: page.getByRole('button', { name: 'Purpose', exact: true }) })
  await expect(gallery.locator('select')).toHaveCount(0)
  expect((await gallery.boundingBox())!.width).toBeLessThanOrEqual(680)
  await expect(gallery.getByRole('tab')).toHaveCount(4)
  await expect(gallery.getByRole('tab').locator('.material-symbols-outlined')).toHaveCount(4)
  await gallery.getByRole('button', { name: 'Purpose', exact: true }).click()
  const purpose = page.getByRole('listbox', { name: 'Purpose', exact: true })
  await expect(purpose).toBeVisible()
  if (process.env.QA_GALLERY_SCREENSHOT) await page.screenshot({ path: process.env.QA_GALLERY_SCREENSHOT })
  await purpose.getByRole('option', { name: 'Drawing', exact: true }).click()
  await expect(gallery.getByRole('button', { name: 'Purpose', exact: true })).toContainText('Drawing')
  await gallery.getByRole('button', { name: 'Category', exact: true }).click()
  const request = page.waitForResponse(response => response.url().includes('/api/brush-gallery?') && new URL(response.url()).searchParams.get('category') === 'pencil')
  await page.getByRole('listbox', { name: 'Category', exact: true }).getByRole('option', { name: 'Pencils', exact: true }).click()
  expect((await request).ok()).toBe(true)
  await gallery.getByRole('button', { name: 'Purpose', exact: true }).click()
  await expect(purpose).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(purpose).toHaveCount(0)
  await expect(gallery).toBeVisible()

  await gallery.getByRole('searchbox', { name: 'Search brushes' }).fill('qa-no-such-brush-846319')
  const pagination = gallery.getByRole('button', { name: /^(Previous|Next)$/ })
  for (const name of ['Library', 'Favorites', 'My uploads', /In this room/]) {
    await gallery.getByRole('tab', { name }).click()
    await expect(gallery.getByText('No brushes match. Try changing the search or filters.')).toBeVisible()
    await expect(pagination).toHaveCount(0)
  }

  await page.setViewportSize({ width: 320, height: 700 })
  expect(await gallery.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(false)
})

test('gallery keeps brush credits and upload actions aligned', async ({ page }) => {
  await createRoom(page); await waitForRoomReady(page)
  const dialog = await settings(page)
  let releasePreview: () => void = () => {}
  const previewReady = new Promise<void>(resolve => { releasePreview = resolve })
  let previewRequests = 0
  await page.route('**/qa-delayed-brush-preview.svg', async route => {
    if (previewRequests++ === 0) return route.fulfill({ status: 503 })
    await previewReady
    await route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="50"/>' })
  })
  await dialog.getByRole('tab', { name: 'Tools', exact: true }).click()
  await page.route('**/api/brush-gallery?*', async route => {
    const url = new URL(route.request().url())
    if (url.searchParams.get('tab') !== 'uploads') return route.continue()
    const preview = '/qa-delayed-brush-preview.svg'
    return route.fulfill({ json: {
      items: [
        { reference: 'brush:imported-aaaaaaaaaaaaaaaa@1', name: 'GDquest_Airbrush', source: 'gdquest-v7.bundle', role: 'drawing', category: 'paint', favorite: false, strokePreview: preview },
        { reference: 'native:eraser', name: 'Eraser', source: 'Grafetto', role: 'eraser', category: 'eraser', favorite: false, strokePreview: preview },
      ],
      total: 2, offset: 0, limit: 24,
    } })
  })
  await dialog.getByRole('button', { name: /More brushes/ }).click()
  const gallery = page.getByRole('dialog').filter({ has: page.getByRole('button', { name: 'Purpose', exact: true }) })
  await gallery.getByRole('tab', { name: 'My uploads' }).click()
  const info = gallery.getByRole('button', { name: 'Brush credits and license' })
  const credited = gallery.getByText('GDquest_Airbrush', { exact: true }).locator('../..')
  const uncredited = gallery.getByText('Eraser', { exact: true }).locator('../..')
  const positions = async () => {
    const preview = (row: typeof credited) => row.locator(':scope > span').last().boundingBox()
    const action = (row: typeof credited) => row.getByRole('button', { name: /^(Add|Remove)$/ }).boundingBox()
    const [left, right, firstAction, secondAction] = await Promise.all([preview(credited), preview(uncredited), action(credited), action(uncredited)])
    return [left!.x, right!.x, firstAction!.x, secondAction!.x]
  }
  for (const width of [768, 320]) {
    await page.setViewportSize({ width, height: 900 })
    const [previewX, otherPreviewX, actionX, otherActionX] = await positions()
    expect(previewX).toBe(otherPreviewX)
    expect(actionX).toBe(otherActionX)
    expect(await gallery.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(false)
  }
  const preview = credited.locator(':scope > span').last()
  const placeholder = preview.locator(':scope > span')
  await expect(placeholder).toBeVisible()
  const before = await preview.boundingBox()
  releasePreview()
  await expect(placeholder).toHaveCount(0)
  expect(previewRequests).toBeGreaterThan(1)
  expect(await preview.boundingBox()).toEqual(before)
  await info.click()
  const credit = gallery.getByRole('region', { name: 'Brush credits and license' })
  await expect(credit).toContainText('GDQuest')
  await expect(credit.getByRole('link', { name: 'CC BY 4.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by/4.0/')
  await expect(credit).toContainText('Converted from the original brush for Grafetto.')
  await expect(credit.getByRole('link', { name: 'Original brush set' })).toHaveAttribute('href', 'https://github.com/GDQuest/krita-free-brushes')
  if (process.env.QA_GALLERY_SCREENSHOT) await page.screenshot({ path: process.env.QA_GALLERY_SCREENSHOT })
  await page.keyboard.press('Tab')
  await expect(credit.getByRole('link', { name: 'Original brush set' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(credit).toHaveCount(0)
  await expect(info).toBeFocused()

  const action = uncredited.getByRole('button', { name: /^(Add|Remove)$/ })
  const nextLabel = (await action.textContent()) === 'Add' ? 'Remove' : 'Add'
  await action.click()
  await expect(uncredited.getByRole('button', { name: nextLabel, exact: true })).toBeVisible()
  await expect(uncredited.getByRole('button', { name: 'Delete upload' })).toBeVisible()
})

test('gallery updates brush actions while a previous selection save is pending', async ({ page }) => {
  await createRoom(page); await waitForRoomReady(page)
  const firstRef = 'brush:imported-aaaaaaaaaaaaaaaa@1'
  const secondRef = 'brush:imported-bbbbbbbbbbbbbbbb@1'
  const saves: string[][] = []
  let resumeFirstSave = () => {}
  const firstSave = new Promise<void>(resolve => { resumeFirstSave = resolve })

  await page.route('**/api/rooms/*/brush-selection', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { canEdit: true, references: ['native:pencil'] } })
    saves.push(route.request().postDataJSON().references)
    if (saves.length === 1) await firstSave
    return route.fulfill({ json: { ok: true } })
  })
  await page.route('**/api/brush-gallery?*', route => route.fulfill({ json: {
    items: [
      { reference: firstRef, name: 'First test brush', source: 'Test', role: 'drawing', category: 'paint', favorite: false },
      { reference: secondRef, name: 'Second test brush', source: 'Test', role: 'drawing', category: 'paint', favorite: false },
    ],
    total: 2, offset: 0, limit: 24,
  } }))

  const dialog = await settings(page)
  await dialog.getByRole('tab', { name: 'Tools', exact: true }).click()
  await dialog.getByRole('button', { name: /More brushes/ }).click()
  const gallery = page.getByRole('dialog').filter({ has: page.getByRole('button', { name: 'Purpose', exact: true }) })
  const first = gallery.getByText('First test brush', { exact: true }).locator('../..')
  const second = gallery.getByText('Second test brush', { exact: true }).locator('../..')
  try {
    await first.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(first.getByRole('button', { name: 'Remove', exact: true })).toBeEnabled()
    await expect.poll(() => saves.length).toBe(1)
    await expect(gallery.getByRole('button', { name: 'Upload brushes', exact: true })).toBeEnabled()
    await second.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(second.getByRole('button', { name: 'Remove', exact: true })).toBeEnabled()
    expect(saves).toEqual([['native:pencil', firstRef]])
  } finally {
    resumeFirstSave()
  }
  await expect.poll(() => saves).toEqual([['native:pencil', firstRef], ['native:pencil', firstRef, secondRef]])
})

test('Minimal UI hides the top menu by default and remembers keeping it visible', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('al_device_type', 'tablet'))
  await createRoom(page)
  await waitForRoomReady(page)
  const header = page.locator('header').filter({ has: page.getByRole('button', { name: 'Menu', exact: true }) })
  const layers = page.locator('[class*="layerPanelWrap"]').first()
  await page.keyboard.press('Tab')
  await expect(header).toHaveCSS('opacity', '0')
  await page.keyboard.press('Tab')
  await expect(header).toHaveCSS('opacity', '1')
  const dialog = await settings(page)
  const hideHeader = dialog.getByRole('switch', { name: 'Hide top menu in Minimal UI' })
  await expect(hideHeader).toHaveAttribute('aria-checked', 'true')
  await hideHeader.click()
  await page.reload()
  await waitForRoomReady(page)
  await page.keyboard.press('Tab')
  await expect(layers).toHaveCSS('opacity', '0')
  const quick = page.locator('aside[class*="quickSettingsBar"]').first()
  await expect.poll(() => quick.evaluate(el => el.getBoundingClientRect().top)).toBe(await header.evaluate(el => el.getBoundingClientRect().bottom))
  await expect(header).toHaveCSS('opacity', '1')
  await settings(page)
  await expect(hideHeader).toHaveAttribute('aria-checked', 'false')
  await dialog.getByRole('button', { name: 'Reset to defaults', exact: true }).click()
  await expect(hideHeader).toHaveAttribute('aria-checked', 'true')
})
