import { expect, test } from '@playwright/test'

import { createRoom, drawStroke, joinRoom, operations, PASSWORD_INPUT, waitForOperations, waitForRoomReady } from '../support/room'

const NAME_INPUT = 'form input[type="text"]'
const SUBMIT = 'form button[type="submit"]'

/** (#513) The join gate asks for a password only when there is one to ask for.
 *
 *  The gate cannot know that up front — nothing about a room is readable
 *  before joining it — so it finds out by trying: the first submit carries no
 *  password, and only a room that has one refuses it. Both halves are worth a
 *  browser: the passwordless case is the common one and must not gain a field,
 *  and the password case must gain it *and still let the person in*, which is
 *  a second round trip that no unit test covers.
 */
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

  test('asks for a password only after a passwordless attempt is refused', { tag: '@two-browsers' }, async ({ page, browser }) => {
    const roomId = await createRoom(page, 'E2E locked lesson', { password: 'open-sesame' })
    await waitForRoomReady(page)

    const student = await browser.newContext()
    const studentPage = await student.newPage()
    try {
      await studentPage.goto(`/room/${roomId}`)
      // The name field first, always: an empty page has no password field
      // either, so "there is none" only means anything once the form is up.
      await expect(studentPage.locator(NAME_INPUT).first()).toBeVisible()
      await expect(studentPage.locator(PASSWORD_INPUT)).toHaveCount(0)

      await studentPage.locator(NAME_INPUT).first().fill('Student')
      await studentPage.locator(SUBMIT).click()
      await expect(studentPage.locator(PASSWORD_INPUT)).toBeVisible()

      // A wrong one keeps them on the gate rather than letting them through.
      await studentPage.locator(PASSWORD_INPUT).fill('not-it')
      await studentPage.locator(SUBMIT).click()
      await expect(studentPage.locator(PASSWORD_INPUT)).toBeVisible()

      await studentPage.locator(PASSWORD_INPUT).fill('open-sesame')
      await studentPage.locator(SUBMIT).click()
      await waitForRoomReady(studentPage)
    } finally {
      await student.close()
    }
  })
})
