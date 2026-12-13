import { expect, test, type Page } from '@playwright/test'
import { joinRoom, waitForRoomReady } from '../support/room'

test.use({
  video: 'off',
  launchOptions: {
    args: [
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
    ],
  },
})

async function openClass(page: Page) {
  const button = page.getByRole('button', { name: /^Open Class/ })
  if (await button.isVisible()) await button.click()
}

function hasLiveAudio(page: Page) {
  return page.locator('audio[data-room-voice-audio]').evaluateAll(elements => elements.some(element => {
    const stream = (element as HTMLAudioElement).srcObject
    return stream instanceof MediaStream && stream.getAudioTracks().some(track => track.readyState === 'live')
  }))
}

test('joins muted, relays audio and shows the active speaker in the class', async ({ page, browser }) => {
  test.skip(!process.env.LIVEKIT_URL, 'Requires a local LiveKit instance')
  await page.goto('/create')
  await page.locator('form input[type=text]').first().fill('Voice lesson')
  await page.getByRole('tab', { name: 'Tools' }).click()
  const toggle = page.getByRole('switch', { name: 'Voice chat' })
  await expect(toggle).toBeChecked()
  await page.locator('form button[type=submit]').click()
  await page.waitForURL(/\/room\/[^/]+$/)
  await waitForRoomReady(page)

  const roomId = new URL(page.url()).pathname.split('/').pop()!
  const student = await browser.newPage({ viewport: { width: 1400, height: 900 } })
  try {
    await joinRoom(student, roomId)
    await openClass(page)
    await openClass(student)

    await page.getByRole('button', { name: 'Join voice' }).click()
    const pill = page.getByRole('group', { name: 'Voice chat', exact: true })
    const mic = pill.getByRole('button', { name: 'Enable microphone' })
    await expect(mic).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByRole('button', { name: 'Enable microphone' })).toHaveCount(1)
    const initial = (await pill.boundingBox())!
    expect(initial.y + initial.height).toBeGreaterThan(850)
    await page.mouse.move(initial.x + 14, initial.y + initial.height / 2)
    await page.mouse.down()
    await page.mouse.move(initial.x + 114, initial.y + initial.height / 2 - 150, { steps: 6 })
    await page.mouse.up()
    const moved = (await pill.boundingBox())!
    expect(moved.x - initial.x).toBeCloseTo(100, 0)
    expect(initial.y - moved.y).toBeCloseTo(150, 0)

    await pill.getByRole('button', { name: 'Sound settings' }).click()
    await page.getByRole('menuitem', { name: 'Sound settings' }).click()
    const dialog = page.getByRole('dialog', { name: 'Settings' })
    await expect(dialog.getByRole('tab', { name: 'Sound' })).toHaveAttribute('aria-selected', 'true')
    const microphone = dialog.getByRole('button', { name: 'Microphone', exact: true })
    await expect(microphone).toContainText('System default')
    await expect(dialog.getByRole('button', { name: 'Output device' })).toContainText('System default')
    await microphone.click()
    await expect(page.getByRole('option', { name: 'System default', selected: true })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(microphone).toBeFocused()
    if (process.env.QA_SOUND_SCREENSHOT) await dialog.screenshot({ path: process.env.QA_SOUND_SCREENSHOT })
    await dialog.getByRole('button', { name: 'Close', exact: true }).click()
    if (process.env.QA_VOICE_SCREENSHOT) await page.screenshot({ path: process.env.QA_VOICE_SCREENSHOT })
    await expect(student.getByText('In voice', { exact: true })).toBeVisible()

    await student.getByRole('button', { name: 'Join voice' }).click()
    await expect(student.getByRole('button', { name: 'Enable microphone' })).toBeVisible()
    await mic.click()
    await expect.poll(() => hasLiveAudio(student)).toBe(true)
    await expect(student.getByText('Speaking', { exact: true })).toBeVisible()

    const mute = pill.getByRole('button', { name: 'Mute microphone' })
    await expect(mute).toHaveAttribute('aria-pressed', 'true')
    await mute.click()
    await expect(mic).toHaveAttribute('aria-pressed', 'false')

    await page.setViewportSize({ width: 390, height: 700 })
    const resized = (await pill.boundingBox())!
    expect(resized.x + resized.width).toBeLessThanOrEqual(390)
    await pill.getByRole('button', { name: 'Leave voice' }).click()
    await expect(pill).toHaveCount(0)
    await page.setViewportSize({ width: 1400, height: 900 })
    await openClass(page)
    await page.getByRole('button', { name: 'Join voice' }).click()
    await expect(pill).toBeVisible()
    await page.getByRole('button', { name: 'Leave voice', exact: true }).filter({ hasText: 'Leave voice' }).click()
    await expect(pill).toHaveCount(0)
    await expect(student.getByText('Speaking', { exact: true })).toHaveCount(0)
    await expect.poll(() => hasLiveAudio(student)).toBe(false)
  } finally {
    await student.close()
  }
})

test('enables voice in a room that was created with it off', async ({ page, browser }) => {
  await page.goto('/create')
  await page.locator('form input[type=text]').first().fill('Voice settings lesson')
  await page.getByRole('tab', { name: 'Tools' }).click()
  const toggle = page.getByRole('switch', { name: 'Voice chat' })
  await expect(toggle).toBeChecked()
  await toggle.click()
  await page.locator('form button[type=submit]').click()
  await page.waitForURL(/\/room\/[^/]+$/)
  await waitForRoomReady(page)

  const roomId = new URL(page.url()).pathname.split('/').pop()!
  const student = await browser.newPage({ viewport: { width: 1400, height: 900 } })
  try {
    await joinRoom(student, roomId)
    await openClass(student)
    await expect(student.getByRole('button', { name: 'Join voice' })).toHaveCount(0)

    await page.getByRole('button', { name: 'Menu', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Settings', exact: true }).click()
    await page.getByRole('tab', { name: 'Sound' }).click()
    await page.getByRole('button', { name: 'Enable voice chat' }).click()
    await expect(page.getByRole('button', { name: 'Microphone', exact: true })).toBeVisible()
    await expect(student.getByRole('button', { name: 'Join voice' })).toBeVisible()
  } finally {
    await student.close()
  }
})
