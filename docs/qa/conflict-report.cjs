// Run from the repository root. Never read a cached Vitest report or count
// Vitest's inverted it.fails verdict as a successful behavior check.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { spawnSync } = require('node:child_process')
const htmlPath = path.join(__dirname, 'conflict-matrix.html')
const html = fs.readFileSync(htmlPath, 'utf8')
const model = html.split('<script>')[1].split('const $=')[0]
const ids = Array.from(vm.runInNewContext(model + ';ops.map(o=>o[0])', {}, {timeout: 2000}))
// Freeze the initial backlog independently of the catalog. No exemptions
// for new operations, even when both axes and the rules are updated together.
const legacy = new Set(('stroke shape image_import area_paste area_fill area_clear layer_clear area_transform layer_transform layer_filter ' +
  'layer_add folder_add layer_duplicate layer_move layer_merge layer_delete layer_rename layer_opacity layer_visibility layer_background_color ' +
  'layer_lock layer_owner_lock operation_undo operation_redo paper_dry annotation_add annotation_update annotation_delete').split(' '))
const files = ['apps/server/src/rooms/conflictMatrix.test.ts', 'apps/web/conflict-audit.test.ts',
  'apps/web/conflict-followup.test.ts', 'apps/web/conflict-reconnect.test.ts', 'apps/web/conflict-layer-history.test.ts',
  'apps/web/conflict-structure.test.ts']
const run = spawnSync('pnpm', ['exec','vitest','run',...files,'--maxWorkers=2','--reporter=json'], {
  cwd: path.resolve(__dirname, '../..'), encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
  env: { ...process.env, GRAFETTO_STRICT_AUDIT: '1' },
})
if (run.error) throw run.error
if (run.stderr) process.stderr.write(run.stderr)
const results = JSON.parse(run.stdout)
assert.equal(run.status, results.numFailedTests ? 1 : 0)
assert.deepEqual(results.testResults.map(f=>path.relative(path.resolve(__dirname,'../..'),f.name)).sort(), files.sort())
const modelHash = require('node:crypto').createHash('sha256').update(model.replaceAll('\r\n','\n')).digest('hex')
const report = { modelHash, short: {}, long: {}, outside: [] }
const seen = new Set()
for (const file of results.testResults.sort((a,b)=>a.name.localeCompare(b.name))) {
  assert(!file.message && file.assertionResults.length, file.message || file.name)
  for (const test of file.assertionResults) {
    const { title, status, failureMessages } = test
    assert(!seen.has(title), title)
    seen.add(title)
    assert(['passed','failed'].includes(status), title)
    const passed = status === 'passed'
    if (!passed) assert(failureMessages.length === 1 && failureMessages[0].startsWith('AssertionError:'), failureMessages.join('\n'))
    if (title.startsWith('[outside] ')) {
      report.outside.push([passed, title.slice(10)])
      continue
    }
    const match = /^\[(short|long) (\w+) (\w+)\] (.+)$/.exec(title)
    if (!match) {
      assert(!title.startsWith('[') && passed, 'Сбой контрольного примера: ' + title)
      continue
    }
    const [,mode,a,b,description] = match
    assert(ids.includes(a) && ids.includes(b), title)
    const key = a + '/' + b
    ;(report[mode][key] ??= []).push([passed,description])
  }
}
assert.equal(seen.size, results.numTotalTests)
for (const mode of ['short','long']) {
  for (const a of ids) for (const b of ids) {
    if (!legacy.has(a) || !legacy.has(b)) assert(report[mode][a+'/'+b], 'Нет теста: '+mode+' '+a+' → '+b)
  }
  const cells = Object.values(report[mode])
  const red = cells.filter(probes=>probes.some(([passed])=>!passed)).length
  console.log(mode, {green: cells.length-red, red, white: ids.length**2-cells.length})
}
console.log('Outside matrix:', report.outside.length)
const marker = /\/\* BEGIN RESULTS \*\/[\s\S]*?\/\* END RESULTS \*\//g
assert.equal(html.match(marker)?.length, 1)
const data = JSON.stringify(report).replaceAll('<','\\u003c').replaceAll(']],"', ']],\n"')
const next = html.replace(marker, ()=>'/* BEGIN RESULTS */'+data+'/* END RESULTS */')
if (process.argv.includes('--write')) {
  const prior = JSON.parse(html.match(marker)[0].slice('/* BEGIN RESULTS */'.length, -'/* END RESULTS */'.length))
  for (const mode of ['short','long']) for (const key of Object.keys(prior[mode] || {})) {
    assert(report[mode][key]?.length >= prior[mode][key].length, 'Потерян тест: '+mode+' '+key)
  }
  fs.writeFileSync(htmlPath,next)
} else assert(html===next,'Результаты изменились. Проверьте расхождения и выполните pnpm conflicts:report')
