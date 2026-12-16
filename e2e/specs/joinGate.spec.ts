import { execFileSync } from 'node:child_process'

import { expect, test } from '@playwright/test'

import { createRoom, drawStroke, joinRoom, operations, PASSWORD_INPUT, waitForOperations, waitForRoomReady } from '../support/room'

import { DB_CONTAINER, DB_NAME, DB_USER } from '../support/stack'

const NAME_INPUT = 'form input[type="text"]'
const SUBMIT = 'form button[type="submit"]'

test.describe('the join gate', () => {
  test('keeps the loading indicator after access is accepted', async ({ page, browser }) => {
    const roomId = await createRoom(page)
    await waitForRoomReady(page)
    const student = await browser.newContext()
    try {
      const guest = await student.newPage()
      let receivedAck = false
      let releaseState!: () => void
      const stateGate = new Promise<void>(resolve => { releaseState = resolve })
      await guest.routeWebSocket(/socket\.io/, ws => {
        const server = ws.connectToServer()
        server.onMessage(message => {
          const packet = String(message)
          if (packet.startsWith('42["room_state",')) {
            void stateGate.then(() => ws.send(message))
            return
          }
          if (/^43\d*\[/.test(packet) && packet.includes('"ok":true')) receivedAck = true
          ws.send(message)
        })
      })
      await guest.goto(`/room/${roomId}`)
      await guest.locator(NAME_INPUT).first().fill('Waiting guest')
      await guest.locator(SUBMIT).click()
      await expect.poll(() => receivedAck).toBe(true)
      const joining = guest.getByRole('button', { name: 'Joining…', exact: true })
      await expect(joining).toBeDisabled()
      await expect(joining.locator('picture')).toBeVisible()
      releaseState()
      await waitForRoomReady(guest)
      await expect(joining).toHaveCount(0)
    } finally {
      await student.close()
    }
  })

  test('retries the first join when the transport closes before the reply', async ({ page, browser }) => {
    const roomId = await createRoom(page)
    await waitForRoomReady(page)
    await drawStroke(page, [[180, 160], [240, 190]])
    await waitForOperations(page, 'stroke')
    const student = await browser.newContext()
    try {
      const guest = await student.newPage()
      let dropped = false
      let sawTail = false
      await guest.routeWebSocket(/socket\.io/, ws => {
        const server = ws.connectToServer()
        let interrupted = false
        server.onMessage(message => {
          if (interrupted) return
          if (String(message).startsWith('42["room_state_tail",')) sawTail = true
          if (!dropped && String(message).startsWith('42["room_state",')) {
            dropped = interrupted = true
            void ws.close({ code: 1011, reason: 'E2E transport failure' })
            void server.close()
            return
          }
          ws.send(message)
        })
      })
      await guest.goto(`/room/${roomId}`)
      await guest.locator(NAME_INPUT).first().fill('Reconnecting guest')
      await guest.locator(SUBMIT).click()
      await expect.poll(() => dropped).toBe(true)
      expect(sawTail).toBe(true)
      await waitForRoomReady(guest)
      await expect.poll(async () => (await operations(guest)).filter(op => op.type === 'stroke').length).toBe(1)
    } finally {
      await student.close()
    }
  })

  test('reopens for a named guest after reload and direct navigation', async ({ page, browser }) => {
    const roomId = await createRoom(page)
    await waitForRoomReady(page)
    const student = await browser.newContext()
    try {
      const guest = await student.newPage()
      await joinRoom(guest, roomId, 'Returning guest')
      const returnedName = () => guest.evaluate(() => window.__roomStore!.getState().participants.find(participant => participant.name === 'Returning guest')?.name)
      await guest.reload()
      await waitForRoomReady(guest)
      await expect.poll(returnedName).toBe('Returning guest')
      await guest.close()
      const direct = await student.newPage()
      await direct.goto(`/room/${roomId}`)
      await waitForRoomReady(direct)
      await expect(direct.locator(NAME_INPUT)).toHaveCount(0)
    } finally {
      await student.close()
    }
  })

  test('opens a passwordless room for a signed-in account on its first visit', async ({ page, browser }) => {
    const roomId = await createRoom(page)
    await waitForRoomReady(page)
    const account = await browser.newContext()
    try {
      const me = await account.request.get('/api/me')
      expect(me.ok()).toBe(true)
      const { userId } = await me.json() as { userId: string }
      const sql = `UPDATE "User" SET email = id || '@example.test', name = 'Registered student' WHERE id = :'account_id';`
      execFileSync('docker', ['exec', '-i', DB_CONTAINER, 'psql', '-U', DB_USER, '-d', DB_NAME, '-v', 'ON_ERROR_STOP=1', '-v', `account_id=${userId}`], { input: sql })
      const student = await account.newPage()
      await student.goto(`/room/${roomId}`)
      await waitForRoomReady(student)
      await expect.poll(() => student.evaluate(() => window.__roomStore!.getState().participants.some(participant => participant.name === 'Registered student'))).toBe(true)
      await expect(student.locator(NAME_INPUT)).toHaveCount(0)
    } finally {
      await account.close()
    }
  })

  test('never shows a password field for a room without one', { tag: '@two-browsers' }, async ({ page, browser }) => {
    const roomId = await createRoom(page)
    await waitForRoomReady(page)

    const student = await browser.newContext()
    const studentPage = await student.newPage()
    try {
      await studentPage.goto(`/room/${roomId}`)
      await expect(studentPage.locator(NAME_INPUT).first()).toBeVisible()
      await expect(studentPage.locator(PASSWORD_INPUT)).toHaveCount(0)

      await joinRoom(studentPage, roomId)
      // Still none after the join succeeded — the field was never the reason
      // this worked.
      await expect(studentPage.locator(PASSWORD_INPUT)).toHaveCount(0)
    } finally {
      await student.close()
    }
  })

  test('remembers a verified password until it changes and opens directly for the owner', { tag: '@two-browsers' }, async ({ page, browser }) => {
    const roomId = await createRoom(page, 'E2E locked lesson', { password: 'open-sesame' })
    await waitForRoomReady(page)

    const student = await browser.newContext()
    const studentPage = await student.newPage()
    try {
      await studentPage.goto(`/room/${roomId}`)
      await expect(studentPage.locator(PASSWORD_INPUT)).toBeVisible()
      await studentPage.locator(NAME_INPUT).first().fill('Student')

      // A wrong one keeps them on the gate rather than letting them through.
      await studentPage.locator(PASSWORD_INPUT).fill('not-it')
      await studentPage.locator(SUBMIT).click()
      await expect(studentPage.locator(PASSWORD_INPUT)).toBeVisible()

      await studentPage.locator(PASSWORD_INPUT).fill('open-sesame')
      await studentPage.locator(SUBMIT).click()
      await waitForRoomReady(studentPage)
      await studentPage.reload()
      await waitForRoomReady(studentPage)
      await expect(studentPage.locator(PASSWORD_INPUT)).toHaveCount(0)

      const updated = await page.request.patch(`/api/rooms/${roomId}/access`, { data: { password: 'new-password' } })
      expect(updated.ok()).toBe(true)
      await studentPage.reload()
      await expect(studentPage.locator(PASSWORD_INPUT)).toBeVisible()

      await page.goto(`/room/${roomId}`)
      await waitForRoomReady(page)
      await page.reload()
      await waitForRoomReady(page)
      await expect(page.locator(NAME_INPUT)).toHaveCount(0)
    } finally {
      await student.close()
    }
  })
})
