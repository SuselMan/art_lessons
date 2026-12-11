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
    await student.getByRole('button', { name: 'Menu', exact: true }).click()
    await student.getByRole('menuitem', { name: 'Settings', exact: true }).click()
    await student.getByRole('tab', { name: 'Sound' }).click()
    await expect(student.getByRole('combobox', { name: 'Microphone' })).toHaveValue('default')
    await expect(student.getByRole('combobox', { name: 'Output device' })).toHaveValue('default')
    await student.getByRole('button', { name: 'Close', exact: true }).click()

    await openClass(page)
    await openClass(student)

    await page.getByRole('button', { name: 'Join voice' }).click()
    await expect(page.getByRole('button', { name: 'Enable microphone' })).toBeVisible()
    await expect(student.getByText('In voice', { exact: true })).toBeVisible()

    await student.getByRole('button', { name: 'Join voice' }).click()
    await expect(student.getByRole('button', { name: 'Enable microphone' })).toBeVisible()
    await page.getByRole('button', { name: 'Enable microphone' }).click()
    await expect.poll(() => hasLiveAudio(student)).toBe(true)
    await expect(student.getByText('Speaking', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Leave voice' }).click()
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
    await expect(page.getByRole('combobox', { name: 'Microphone' })).toBeVisible()
    await expect(student.getByRole('button', { name: 'Join voice' })).toBeVisible()
  } finally {
    await student.close()
  }
})
