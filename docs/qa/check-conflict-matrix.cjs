// Run from the repository root with Node. Checks the proposal, not the editor.
const assert = require('node:assert/strict')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const ts = require('typescript')
const { chromium } = require('@playwright/test')
const file = path.resolve('packages/shared/src/operations.ts')
const program = ts.createProgram([file], { module: ts.ModuleKind.NodeNext, skipLibCheck: true, types: [] })
const checker = program.getTypeChecker()
const alias = program.getSourceFile(file).statements.find(n => ts.isTypeAliasDeclaration(n) && n.name.text === 'ActiveOperation')
const types = checker.getTypeAtLocation(alias).types.map(t => checker.getTypeOfPropertyOfType(t, 'type').value).sort()
async function check() {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    const url = pathToFileURL(path.resolve(__dirname, 'conflict-matrix.html')).href
    await page.goto(url)
    assert.deepEqual(await page.evaluate(() => ops.map(o => o[0]).sort()), types)
    assert.equal(new Set(types).size, 28)
    for (const index of [0, 1]) {
      await page.selectOption('#net', { index })
      const stats = await page.evaluate(() => {
        if (cells.length !== size**2) throw Error('grid size')
        for (let k = 0; k < cells.length; k++) {
          cells[k].click()
          const d = all[k]
          if (!d.why || !d.context || !d.first || !d.last || !d.g.every(n => rules[n-1]) ||
            !modes[d.mode] || (d.mode === 5) !== Boolean(d.question) ||
            !document.querySelector('#detail').textContent.includes(d.why) ||
            !cells[k].classList.contains('on') || /undefined|NaN/.test($('detail').textContent)) throw Error('cell '+k)
          $('swap').click()
          if (selected !== k%size*size + Math.floor(k/size)) throw Error('swap '+k)
        }
        return modes.map((name,i) => [name, all.filter(d => d.mode === i).length])
      })
      console.log(index,stats)
      assert.equal(await page.evaluate(() => all[0].mode), index ? 3 : 1)
      assert.deepEqual(await page.evaluate(() => [all[22].bug,all[22*size].bug,all[6].bug,all[24*size+23].bug]), ['A1','A2','A4','A5'])
      assert.equal(await page.evaluate(() => all[15].mode), 2)
      assert.equal(await page.evaluate(() => all[15*size].mode), 3)
    }
    const count = await page.locator('#issueList button').count()
    const seen = new Set()
    for (let n = 0; n < count; n++) {
      await page.click('#next')
      seen.add(await page.evaluate(() => all[selected].question))
      if (await page.isVisible('#related')) {
        const before = page.url()
        await page.click('#related')
        assert.notEqual(page.url(), before)
        assert(seen.has(await page.evaluate(() => all[selected].question)))
      }
    }
    assert.equal(seen.size, count)
    console.log('review groups', count)
    assert.equal(await page.locator('#detail .question').count(), 1)
    await page.click('#legend button:last-child')
    assert.equal(await page.locator('.dim').count(), 0)
    await page.goto(url+'#stroke/operation_undo')
    await page.waitForSelector('#detail .warn')
    await page.locator('td .on').focus()
    await page.keyboard.press('ArrowRight')
    assert.equal(await page.locator('#last').inputValue(), '23')
    for (const width of [1440, 1024, 390, 320]) {
      await page.setViewportSize({width,height:850})
      await page.locator('#presets button').first().click()
      assert.match(await page.innerText('#detail'),/A1 ·/)
      await page.click('#swap')
      assert.match(await page.innerText('#detail'),/A2 ·/)
      await page.reload()
      assert.match(await page.innerText('#detail'),/A2 ·/)
      await page.locator('#presets button').nth(3).click()
      assert.match(await page.innerText('#detail'),/A3 ·/)
      await page.locator('#presets button').first().click()
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width)
      await page.click('#brushPanel summary')
      await page.selectOption('#toolA','pencil')
      await page.selectOption('#toolB','eraser')
      assert.match(await page.innerText('#brushResult'),/Ластик может стереть часть первого мазка/)
      await page.selectOption('#net',{index:1})
      assert.match(await page.innerText('#brushResult'),/предложить копию комнаты/)
      await page.selectOption('#scope',{index:1})
      assert.match(await page.innerText('#brushResult'),/Синхронизировать молча/)
      await page.selectOption('#scope',{index:0})
      await page.selectOption('#net',{index:0})
      await page.click('#reverseTools')
      assert.match(await page.innerText('#brushResult'),/Новый мазок ложится поверх очищенного участка/)
      await page.selectOption('#scope',{index:2})
      assert.equal(await page.inputValue('#toolB'),'digitalBrush')
      assert.match(await page.innerText('#brushResult'),/Изменился источник.*Цвет может измениться/)
      await page.selectOption('#net',{index:1})
      assert.match(await page.innerText('#brushResult'),/Изменился источник.*предложить копию комнаты/)
      await page.selectOption('#scope',{index:0})
      await page.selectOption('#toolB','smudge')
      assert.match(await page.innerText('#brushResult'),/предложить копию комнаты/)
      await page.selectOption('#scope',{index:1})
      assert.match(await page.innerText('#brushResult'),/Синхронизировать молча/)
      await page.selectOption('#scope',{index:0})
      await page.selectOption('#net',{index:0})
      assert.match(await page.innerText('#brushResult'),/Цвет может измениться/)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width)
      await page.selectOption('#scope',{index:0})
      await page.click('#brushPanel summary')
      console.log('width', width)
    }
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
}
check().catch(e => { console.error(e); process.exitCode = 1 })
