import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const [url, accessFile] = process.argv.slice(2)
const keys = JSON.parse(await readFile(accessFile, 'utf8'))
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] })
const errors = []
const connections = new Map()
const strokes = new Map()
let committedDeliveries = 0

async function open(actor) {
  const page = await browser.newPage({ viewport: { width: 720, height: 800 } })
  page.on('pageerror', error => errors.push(error.message))
  page.on('websocket', socket => {
    connections.set(actor, (connections.get(actor) ?? 0) + 1)
    socket.on('framereceived', ({ payload }) => {
      const message = JSON.parse(payload.toString())
      if (actor === 'teacher' && message.type === 'stroke') committedDeliveries++
      if (message.type !== 'live') return
      const events = strokes.get(actor) ?? []
      events.push({ time: Date.now(), layer: message.packet.layerId })
      strokes.set(actor, events)
    })
  })
  await page.goto(url + '#key=' + keys[actor])
  await page.locator('#sheet[aria-disabled=false]').waitFor()
  await page.waitForFunction(() => Array.from(document.querySelectorAll('#works img')).every(image => image.complete && image.naturalWidth))
  return page
}

async function hash(locator) {
  return locator.evaluate(async img => {
    const bytes = await (await fetch(img.src)).arrayBuffer()
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).join(',')
  })
}

try {
  const [teacher, a, b] = await Promise.all(['teacher', 'a', 'b'].map(open))
  assert.deepEqual(await a.locator('#works button').allTextContents(), ['Ученик А'])
  assert.deepEqual(await b.locator('#works button').allTextContents(), ['Ученик Б'])
  const workA = teacher.getByRole('button', { name: 'Ученик А' })
  const workB = teacher.getByRole('button', { name: 'Ученик Б' })
  const thumbA = await hash(workA.locator('img'))
  const sheet = await b.locator('#sheet').boundingBox()
  async function drawAndMeasure(from, to) {
    const thumbB = await hash(workB.locator('img'))
    await b.mouse.move(sheet.x + 0.30 * sheet.width, sheet.y + from * sheet.height)
    const previousEvents = strokes.get('teacher')?.length ?? 0
    const changedAt = workB.locator('img').evaluate((img, prior) => new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        observer.disconnect()
        reject(new Error('Offscreen thumbnail must include ink before pointerup'))
      }, 5000)
      const observer = new MutationObserver(async () => {
        const bytes = await (await fetch(img.src)).arrayBuffer()
        const current = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).join(',')
        if (current === prior) return
        observer.disconnect()
        clearTimeout(timeout)
        resolve(Date.now())
      })
      observer.observe(img, { attributes: true, attributeFilter: ['src'] })
    }), thumbB)
    const [updatedAt] = await Promise.all([changedAt, (async () => {
      await b.mouse.down()
      await b.mouse.move(sheet.x + 0.70 * sheet.width, sheet.y + to * sheet.height, { steps: 12 })
    })()])
    const liveEvent = strokes.get('teacher')?.slice(previousEvents).find(event => event.layer === 'b-ink')
    assert.ok(liveEvent)
    await b.mouse.up()
    // Resolve only after the replayable form of the stroke has reached the teacher.
    committed++
    const deadline = Date.now() + 5000
    while (committedDeliveries < committed && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 25))
    }
    assert.ok(committedDeliveries >= committed)
    return updatedAt - liveEvent.time
  }
  let committed = 0
  const coldLiveMs = await drawAndMeasure(0.30, 0.50)
  const warmLiveMs = await drawAndMeasure(0.54, 0.65)
  assert.deepEqual([...connections.values()].sort(), [1, 1, 1])
  assert.equal(strokes.has('a'), false)
  assert.equal(await hash(workA.locator('img')), thumbA)
  assert.equal(await hash(a.locator('#works img')), thumbA, 'Student A must never receive student B ink')
  assert.equal(await workA.getAttribute('aria-pressed'), 'true')
  await teacher.evaluate(() => {
    document.querySelectorAll('#works button')[1].addEventListener('click', () => {
      const start = performance.now()
      requestAnimationFrame(() => { window.switchFrameMs = performance.now() - start })
    }, { once: true, capture: true })
  })
  await workB.click()
  assert.equal(await workB.getAttribute('aria-pressed'), 'true')
  const switchMs = await teacher.evaluate(() => window.switchFrameMs)
  const selected = await teacher.locator('#sheet').screenshot()
  await workA.click()
  assert.notDeepEqual(await teacher.locator('#sheet').screenshot(), selected, 'Switch must change visible canvas pixels')
  await workB.click()
  assert.deepEqual(await teacher.locator('#sheet').screenshot(), selected, 'Switching back must retain resident ink')
  await teacher.reload()
  await teacher.locator('#sheet[aria-disabled=false]').waitFor()
  await workB.click()
  assert.deepEqual(await teacher.locator('#sheet').screenshot(), selected, 'Rejoin must restore the committed drawing')
  // Draw on the very next pointer event after switching away and back.
  const teacherSheet = await teacher.locator('#sheet').boundingBox()
  await teacher.mouse.move(teacherSheet.x + 0.3 * teacherSheet.width, teacherSheet.y + 0.68 * teacherSheet.height)
  await teacher.evaluate(() => {
    const buttons = document.querySelectorAll('#works button')
    buttons[0].click()
    buttons[1].click()
  })
  await teacher.mouse.down()
  await teacher.mouse.move(teacherSheet.x + 0.68 * teacherSheet.width, teacherSheet.y + 0.73 * teacherSheet.height, { steps: 8 })
  await teacher.mouse.up()
  assert.notDeepEqual(await teacher.locator('#sheet').screenshot(), selected, 'First stroke after switching must appear')
  assert.equal(await hash(a.locator('#works img')), thumbA)
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ coldLiveMs, warmLiveMs, switchMs }))
} catch (error) {
  console.error(error instanceof assert.AssertionError ? error.message : String(error.message).split('\n')[0].replace(/#key=[\w-]+/g, '#key=[redacted]'))
  console.error(errors)
  process.exitCode = 1
} finally {
  await browser.close()
}
