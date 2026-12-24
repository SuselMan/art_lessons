import { test, expect } from '@playwright/test'
import { createRoom, joinRoom, waitForRoomReady } from '../support/room'

test('profile photo and display name reach a room, with initials after removal', async ({ page, browser }) => {
  const email = `profile-${Date.now()}@example.com`
  const request = page.request
  await request.get('/api/me')
  const code = await request.post('/api/auth/code/request', { data: { email } })
  expect(code.ok()).toBeTruthy()
  const login = await request.post('/api/auth/code/verify', { data: { email, code: (await code.json()).devCode } })
  expect(login.ok()).toBeTruthy()
  const { userId } = await login.json()
  await page.goto('/settings')
  await page.locator('h1').waitFor()
  await page.getByRole('button', { name: email }).click()
  await page.getByRole('menuitem', { name: 'Profile' }).click()
  const name = page.getByLabel('Display name')
  await name.fill('Mira')
  await page.locator('textarea').fill('Watercolor')
  await page.locator('input[type=file]').setInputFiles('apps/web/public/icon-192.png')
  await expect(page.locator('form img')).toBeVisible()
  await page.locator('textarea').focus()
  await page.locator('button[type=submit]').click()
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(name).toHaveValue('Mira')
  await expect(page.locator('textarea')).toHaveValue('Watercolor')
  await expect(page.locator('form img')).toBeVisible()
  await page.setViewportSize({ width: 375, height: 812 })
  expect(await page.locator('form').evaluate(form => form.scrollWidth <= form.clientWidth)).toBe(true)
  await page.setViewportSize({ width: 1400, height: 900 })
  const guest = await browser.newPage({ viewport: { width: 1400, height: 900 } })
  try {
    const url = `/api/users/${userId}/avatar`
    expect(await (await guest.request.get(url)).json()).toEqual({ avatar: null })
    const room = await createRoom(page)
    await waitForRoomReady(page)
    await joinRoom(guest, room)
    await guest.getByRole('button', { name: /^Open Class/ }).click()
    await expect(guest.locator('li').filter({ hasText: 'Mira' }).locator('img')).toBeVisible()
    await page.goto('/profile')
    await page.getByRole('button', { name: 'Remove' }).click()
    await page.locator('button[type=submit]').click()
    await expect(page.getByText('Saved', { exact: true })).toBeVisible()
    await page.reload()
    await expect(page.locator('form').getByText('M', { exact: true })).toBeVisible()
    await expect(page.locator('form img')).toHaveCount(0)
    expect(await (await guest.request.get(url)).json()).toEqual({ avatar: null })
  } finally {
    await guest.close()
  }
})
