import { expect, test, type Page } from '@playwright/test'

import { createRoom } from '../support/room'

const handControl = (page: Page) => page.getByRole('group', { name: 'Class and voice controls' })
  .getByRole('button', { name: /^(Raise|Lower) hand$/ })

async function joinClass(page: Page, lesson: string, name: string) {
  await page.goto(`/room/${lesson}`)
  await page.locator('form input[type="text"]').first().fill(name)
  await page.locator('form button[type="submit"]').click()
  await expect(handControl(page)).toBeVisible()
}

test('raised hands reach the teacher independently of voice', { tag: '@two-browsers' }, async ({ page: teacher, browser }, testInfo) => {
  await teacher.addInitScript(() => {
    const start = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (when) {
      const root = document.documentElement
      root.dataset.chimeNotes = String(Number(root.dataset.chimeNotes ?? '0') + 1)
      start.call(this, when)
    }
  })
  const lesson = await createRoom(teacher, 'Raised hands')
  const aliceContext = await browser.newContext()
  const bobContext = await browser.newContext()
  try {
    const alice = await aliceContext.newPage()
    const bob = await bobContext.newPage()
    await joinClass(alice, lesson, 'Alice')
    await joinClass(bob, lesson, 'Bob')
    await alice.setViewportSize({ width: 390, height: 800 })

    const classTab = teacher.getByRole('button', { name: /^(Open|Collapse) Class/ })
    // A real gesture unlocks audio under the browser's autoplay policy.
    if (await classTab.getAttribute('aria-expanded') === 'false') await classTab.click()
    await classTab.click()
    const notes = () => teacher.evaluate(() => Number(document.documentElement.dataset.chimeNotes ?? '0'))

    const aliceHand = handControl(alice)
    const bobHand = handControl(bob)
    await expect(aliceHand).toHaveAttribute('aria-pressed', 'false')
    await alice.keyboard.press('Tab')
    await aliceHand.focus()
    await expect(aliceHand).toBeFocused()
    await expect(aliceHand).toHaveCSS('outline-style', 'solid')
    await alice.keyboard.press('Space')
    await expect(aliceHand).toHaveAttribute('aria-pressed', 'true')
    await expect(classTab).toHaveAccessibleName('Open Class · raised hands: 1')
    await expect(classTab.locator('[class*="notificationDot"]')).toBeVisible()
    await expect.poll(notes).toBe(3)
    await alice.screenshot({ path: testInfo.outputPath('narrow-raised-hand.png') })
    await teacher.screenshot({ path: testInfo.outputPath('class-notification.png') })

    await classTab.click()
    const lowerAlice = teacher.getByRole('button', { name: "Lower Alice's hand" })
    const lowerBob = teacher.getByRole('button', { name: "Lower Bob's hand" })
    await expect(lowerAlice).toBeVisible()
    await bobHand.click()
    await expect(classTab).toHaveAccessibleName('Collapse Class · raised hands: 2')
    await expect(lowerBob).toBeVisible()
    await expect.poll(notes).toBe(6)
    await teacher.screenshot({ path: testInfo.outputPath('class-raised-hands.png') })

    await aliceHand.click()
    await expect(aliceHand).toHaveAttribute('aria-pressed', 'false')
    await expect(lowerAlice).toHaveCount(0)
    await expect(lowerBob).toBeVisible()
    await expect(classTab).toHaveAccessibleName('Collapse Class · raised hands: 1')
    await lowerBob.click()
    await expect(bobHand).toHaveAttribute('aria-pressed', 'false')
    await expect(lowerBob).toHaveCount(0)
    await expect(classTab).toHaveAccessibleName('Collapse Class')
    await expect(classTab.locator('[class*="notificationDot"]')).toHaveCount(0)
    expect(await notes()).toBe(6)
  } finally {
    await Promise.all([aliceContext.close(), bobContext.close()])
  }
})
