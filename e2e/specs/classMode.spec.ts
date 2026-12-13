import type { BrowserContext, Locator, Page } from '@playwright/test'
import { expect, test } from '@playwright/test'

import { createRoom, drawStroke, joinRoom, operations, waitForOperations, waitForRoomReady } from '../support/room'
import { slow } from '../support/pace'

/** What the store says about class mode on one page — read together so a
 *  failing assertion can quote the whole picture. */
interface ClassState {
  userId: string
  lessonId: string | null
  boardId: string | null
  following: boolean
  activeAssignmentId: string | null
  spotlightBoardId: string | null
  handsRaised: string[]
  personal: Array<{ id: string; ownerId: string; thumbnailUpdatedAt?: string }>
}

function classState(page: Page): Promise<ClassState> {
  return page.evaluate(() => {
    const s = window.__roomStore!.getState()
    return {
      userId: s.userId, lessonId: s.lessonId, boardId: s.boardId, following: s.following,
      activeAssignmentId: s.activeAssignmentId, spotlightBoardId: s.spotlightBoardId, handsRaised: s.handsRaised,
      personal: s.boards.filter(b => b.ownerId).map(b => ({ id: b.id, ownerId: b.ownerId!, thumbnailUpdatedAt: b.thumbnailUpdatedAt })),
    }
  })
}

async function waitForBoard(page: Page, boardId: string): Promise<void> {
  await page.waitForFunction(id => window.__roomStore!.getState().boardId === id, boardId, { timeout: slow(30_000) })
  await waitForRoomReady(page)
}

/** On a classmate's work, where the pen is refused: the board has arrived and
 *  its content is up, and the canvas stays closed to input — the same
 *  `pointer-events: none` a frozen room gets, so a stroke is never drawn into
 *  the void. `waitForRoomReady` would wait for it to open forever. */
async function waitForReadOnlyBoard(page: Page, boardId: string): Promise<void> {
  await page.waitForFunction(id => window.__roomStore!.getState().boardId === id, boardId, { timeout: slow(30_000) })
  await expect(page.getByText(/work — you can look, not draw/)).toBeVisible()
  await expect.poll(() => page.evaluate(() => {
    const canvas = document.querySelector('canvas')
    return canvas ? getComputedStyle(canvas).pointerEvents : null
  })).toBe('none')
}

/** This client's own board in the running round, once the server has told
 *  it about one. */
async function ownBoard(page: Page): Promise<string> {
  const handle = await page.waitForFunction(() => {
    // Undefined until the room page has mounted — a latecomer is asked this
    // straight after submitting the join form.
    const s = window.__roomStore?.getState()
    if (!s) return null
    return s.boards.find(b => b.assignmentId === s.activeAssignmentId && b.ownerId === s.userId)?.id ?? null
  }, undefined, { timeout: slow(30_000) })
  return (await handle.jsonValue())!
}

function strokesBy(page: Page, userId: string): Promise<number> {
  return operations(page).then(ops => ops.filter(op => op.type === 'stroke' && op.userId === userId).length)
}

async function openClassTab(page: Page): Promise<Locator> {
  const region = page.getByRole('region', { name: 'Class', exact: true })
  if (!(await region.isVisible())) await page.getByRole('button', { name: /^Open Class/ }).click()
  await expect(region).toBeVisible()
  return region
}

async function openGrid(page: Page, assignment: string): Promise<Locator> {
  const places = await openClassTab(page)
  await places.getByRole('button', { name: assignment, exact: true }).click()
  const grid = page.getByRole('region', { name: assignment, exact: true })
  await expect(grid).toBeVisible()
  return grid
}

test.describe('class mode', () => {
  test('hand out, draw, walk the class and invite students to boards', { tag: '@two-browsers' }, async ({ page: teacher, browser }) => {
    test.setTimeout(slow(300_000))

    const lessonId = await createRoom(teacher, 'E2E class')
    await waitForRoomReady(teacher)

    const contexts: BrowserContext[] = []
    const student = async (name: string, { ready = true } = {}) => {
      const context = await browser.newContext()
      contexts.push(context)
      const page = await context.newPage()
      if (ready) {
        await joinRoom(page, lessonId, name)
      } else {
        // joinRoom waits for a canvas that takes a pen; a latecomer arriving
        // while a classmate's work is shown lands on a closed one.
        await page.goto(`/room/${lessonId}`)
        await page.locator('form input[type="text"]').first().fill(name)
        await page.locator('form button[type="submit"]').click()
      }
      return page
    }

    try {
      const alice = await student('Alice')
      const bob = await student('Bob')
      const aliceId = (await classState(alice)).userId
      const bobId = (await classState(bob)).userId
      let aliceBoard = ''
      let bobBoard = ''

      await test.step('the teacher hands out an assignment and each student is taken to a blank board of their own', async () => {
        const places = await openClassTab(teacher)
        await places.getByRole('button', { name: 'New assignment', exact: true }).click()
        await places.getByRole('button', { name: 'Hand out', exact: true }).click()

        aliceBoard = await ownBoard(alice)
        bobBoard = await ownBoard(bob)
        expect(aliceBoard).not.toBe(bobBoard)
        // Nobody on the students' side clicked anything.
        await waitForBoard(alice, aliceBoard)
        await waitForBoard(bob, bobBoard)
        expect((await classState(alice)).following).toBe(true)

        // Under teacher_only a student is told about their own board and no
        // one else's; the teacher about everyone's.
        expect((await classState(alice)).personal.map(b => b.id)).toEqual([aliceBoard])
        expect((await classState(teacher)).personal.map(b => b.id).sort()).toEqual([aliceBoard, bobBoard].sort())
        // The teacher stays where they were: handing out is not a page turn.
        expect((await classState(teacher)).boardId).toBe(lessonId)
        await expect(places.getByRole('button', { name: /Alice.*Bob|Bob.*Alice/ })).toHaveText(/2$/)
        const grid = await openGrid(teacher, 'Assignment 1')
        await expect(grid.getByRole('button', { name: 'Alice' })).toBeVisible()
        await expect(grid.getByRole('button', { name: 'Bob' })).toBeVisible()
      })

      await test.step('a classmate\'s board is closed over REST too', async () => {
        const status = await bob.evaluate(id => fetch(`/api/rooms/${id}/snapshots/index`, { credentials: 'include' }).then(r => r.status), aliceBoard)
        expect(status).toBe(403)
      })

      await test.step('both draw, and their previews reach the teacher\'s grid', async () => {
        for (const [page, start] of [[alice, [420, 320]], [bob, [420, 420]]] as const) {
          const monitor = page.getByRole('region', { name: 'Watch teacher’s board' })
          await expect(monitor).toHaveCount(0)
          await expect.poll(() => page.evaluate(([x, y]) => {
            const canvas = document.querySelector('canvas')
            if (!canvas) return false
            const box = canvas.getBoundingClientRect()
            return document.elementFromPoint(box.x + x, box.y + y) === canvas
          }, start)).toBe(true)
        }
        await drawStroke(alice, [[420, 320], [820, 340]])
        await drawStroke(bob, [[420, 420], [820, 440]])
        await waitForOperations(alice, 'stroke', 1)
        await waitForOperations(bob, 'stroke', 1)
        // Baked after the pen has rested, uploaded, announced to the teacher.
        await teacher.waitForFunction(ids => {
          const boards = window.__roomStore!.getState().boards
          return ids.every(id => boards.find(b => b.id === id)?.thumbnailUpdatedAt)
        }, [aliceBoard, bobBoard], { timeout: slow(30_000) })
      })

      await test.step('the teacher opens Alice\'s board: remarks by default, corrections in the work on request', async () => {
        await teacher.getByRole('region', { name: 'Assignment 1', exact: true }).getByRole('button', { name: 'Alice' }).click()
        await waitForBoard(teacher, aliceBoard)
        // A visit, not a page turn: the class did not follow the teacher here.
        expect((await classState(bob)).boardId).toBe(bobBoard)
        await expect(alice.getByText('The teacher is looking at your work')).toBeVisible()
        expect(await teacher.evaluate(() => window.__roomStore!.getState().tool)).toBe('annotatePen')

        await drawStroke(teacher, [[420, 520], [820, 540]])
        await waitForOperations(teacher, 'annotation_add', 1)
        await waitForOperations(alice, 'annotation_add', 1)

        await teacher.getByRole('button', { name: 'Annotations', exact: true }).click()
        await drawStroke(teacher, [[420, 620], [820, 640]])
        const teacherId = (await classState(teacher)).userId
        await expect.poll(() => strokesBy(alice, teacherId)).toBe(1)
      })

      await test.step('Bob raises his hand: a badge on the Class tab, a hand by his name, and in the grid', async () => {
        await bob.getByRole('button', { name: 'Raise hand' }).click()
        await teacher.waitForFunction(id => window.__roomStore!.getState().handsRaised.includes(id), bobId)
        await expect(teacher.getByRole('button', { name: /raised hands: 1/ })).toBeVisible()
        await expect(teacher.getByRole('button', { name: "Lower Bob's hand" })).toBeVisible()
        const grid = await openGrid(teacher, 'Assignment 1')
        await expect(grid.getByTitle('Hand raised')).toBeVisible()
      })

      await test.step('the teacher invites Alice to Bob’s work during a stroke', async () => {
        const grid = teacher.getByRole('region', { name: 'Assignment 1', exact: true })
        await grid.getByRole('button', { name: 'Bob', exact: true }).click()
        await waitForBoard(teacher, bobBoard)
        const box = (await alice.locator('canvas').first().boundingBox())!
        await alice.mouse.move(box.x + 450, box.y + 430)
        await alice.mouse.down()
        try {
          await alice.mouse.move(box.x + 530, box.y + 450, { steps: 4 })
          await teacher.getByRole('button', { name: 'Invite everyone', exact: true }).click()
          await expect(alice.getByRole('button', { name: 'Go to board' })).toBeVisible()
          expect((await classState(alice)).boardId).toBe(aliceBoard)
          await alice.mouse.move(box.x + 700, box.y + 460, { steps: 5 })
        } finally {
          await alice.mouse.up()
        }
        await expect.poll(() => strokesBy(alice, aliceId)).toBe(2)
        await alice.getByRole('button', { name: 'Go to board' }).click()
        await waitForReadOnlyBoard(alice, bobBoard)
        await expect.poll(() => strokesBy(alice, bobId)).toBe(1)
      })

      await test.step('a latecomer gets their own board and the invite does not move them', async () => {
        const carol = await student('Carol', { ready: false })
        const carolBoard = await ownBoard(carol)
        expect([aliceBoard, bobBoard]).not.toContain(carolBoard)
        await waitForBoard(carol, carolBoard)
        await expect(carol.getByRole('button', { name: 'Go to board' })).toHaveCount(0)
      })

      await test.step('students can return to the shared board and to their own work', async () => {
        const places = await openClassTab(alice)
        await places.getByRole('button', { name: "Teacher's board", exact: true }).click()
        await waitForBoard(alice, lessonId)
        await places.getByRole('button', { name: 'Assignment 1', exact: true }).click()
        await waitForBoard(alice, aliceBoard)
        await expect.poll(() => strokesBy(alice, aliceId)).toBe(2)
      })
    } finally {
      for (const context of contexts) await context.close()
    }
  })
})
