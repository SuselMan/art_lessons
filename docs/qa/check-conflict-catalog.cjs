// Run the same pure rules as the standalone review page, without launching a browser.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const src = name => path.resolve(__dirname, '../../packages/shared/src', name + '.ts')
const program = ts.createProgram(['operations','stroke','brushSource','brushes'].map(src),
  { module: ts.ModuleKind.NodeNext, skipLibCheck: true, types: [] })
const checker = program.getTypeChecker()
function alias(file, name) {
  const node = program.getSourceFile(src(file)).statements.find(n => ts.isTypeAliasDeclaration(n) && n.name.text === name)
  assert(node, name)
  return checker.getTypeAtLocation(node)
}
const html = fs.readFileSync(path.join(__dirname,'conflict-matrix.html'),'utf8')
const model = html.split('<script>')[1].split('const $=')[0]
const { ops, profiles, tools, brushChoices, effects, decide, brushDecision, modes, rules } = vm.runInNewContext(
  model + '\n;({ops,profiles,tools,brushChoices,effects,decide,brushDecision,modes,rules})', {}, {timeout: 2000})
// Several payload variants can share a single wire operation (layer_style).
const operationTypes = name => Array.from(new Set(alias('operations',name).types.map(t => checker.getTypeOfPropertyOfType(t,'type').value)))
const operations = operationTypes('ActiveOperation')
match(operationTypes('Operation'), [...operations,'operation_revoke'], 'Только для чтения истории')
const instruments = alias('stroke','ToolType').types.map(t => t.value)
function match(actual, expected, what) {
  assert.deepEqual([...actual].sort(), [...expected].sort(), what + ' — проверьте правила в docs/qa/conflict-matrix.html')
}
match(ops.map(o=>o[0]),operations,'Operation')
match(Object.keys(profiles),operations,'Профили действий')
match(Object.keys(tools),instruments,'ToolType')
match(alias('brushes','BrushModel').types.map(t=>t.value), ['stamp','ribbon','mixer'],'Модели кистей')
match(alias('brushSource','BrushSourceContext').getProperties().map(p=>p.name),
  ['version','pattern','background','dynaCanvas','normalRotation','projection','gradient','clone'],'Источники кисти')
// Numeric special cases in decide are tied to the original slots. Never silently
// route an appended operation through an existing numeric range.
const slots = 'stroke shape image_import area_paste area_fill area_clear layer_clear area_transform layer_transform layer_filter layer_add folder_add layer_duplicate layer_move layer_merge layer_delete layer_rename layer_opacity layer_visibility layer_background_color layer_lock layer_owner_lock operation_undo operation_redo paper_dry annotation_add annotation_update annotation_delete layer_style'.split(' ')
assert.deepEqual(Array.from(ops,o=>o[0]),slots,'Проверьте адресацию специальных правил decide')
for (const [i,[id,...examples]] of ops.entries()) {
  const p = profiles[id]
  assert.equal(p.slot,i)
  assert(p.reads && p.changes && examples.length===3 && examples.every(Boolean),id)
  assert('paint fill edit create copy move gone property lock history dry note'.split(' ').includes(p.kind),id)
}
for (const [name,kind] of Object.values(brushChoices)) assert(name && effects[kind],name)
for (const long of [false,true]) {
  for (const i of ops.keys()) for (const j of ops.keys()) {
    const d = decide(i,j,long)
    assert(modes[d.mode] && d.why && d.context && d.first && d.last && d.g.length && d.g.every(n=>rules[n-1]))
    assert.equal(d.mode===5,Boolean(d.question))
    assert.equal(d.question,"",ops[i][0]+" → "+ops[j][0]+": "+d.question)
  }
  for (const a of Object.keys(brushChoices)) for (const b of Object.keys(brushChoices)) for (const scope of [0,1]) {
    const [mode,why] = brushDecision(a,b,scope,long)
    assert(modes[mode] && why)
    if (scope===1) assert.equal(mode,0)
  }
  for (const first of instruments) for (const [second,scope] of [['digitalBrush',2],['smudge',0],['glaze',0],['marker',0],['digitalBrush',0]]) {
    const [mode,why]=brushDecision(first,second,scope,long)
    assert.equal(mode,long?3:1)
    assert.match(why,long?/предложить копию комнаты/:/в порядке сервера/)
  }
  for (const first of instruments) {
    const [mode,why]=brushDecision(first,'eraser',0,long)
    assert.equal(mode,long?3:1)
    assert.match(why,long?/предложить копию комнаты/:/в порядке сервера/)
    assert.equal(brushDecision(first,'eraser',1,long)[0],0)
  }
  assert.equal(brushDecision('eraser','pencil',0,long)[0],long?3:1)
  for (const x of [13,16,17,18]) assert.equal(decide(x,22,long).mode,1)
  for (let x=0;x<=9;x++) {
    const blocked=decide(x,22,long)
    assert.equal(blocked.mode,2)
    assert.match(blocked.why,/тост.*Следующее отдельное нажатие Undo.*более раннее действие/)
  }
  for (const h of [22,23]) {
    const copy = decide(12,h,long)
    assert.equal(copy.mode,1)
    assert.match(copy.why,/после перезахода.*оставить исходник.*тост/)
    assert.equal(decide(h,12,long).mode,3)
  }
  for (const x of [6,15]) {
    const menu=decide(20,x,long)
    assert.equal(menu.mode,1)
    assert.match(menu.why,/после подтверждения.*запросить подтверждение заново/)
  }
  assert.equal(decide(6,20,long).mode,1)
  assert.equal(decide(15,20,long).mode,2)
  for (const x of [0,4]) assert.equal(decide(20,x,long).mode,3)
  for (const history of [22,23]) {
    assert.equal(decide(20,history,long).mode,1)
    const refused=decide(21,history,long)
    assert.equal(refused.mode,2)
    assert.match(refused.why,/Слой заблокирован владельцем.*Следующее отдельное нажатие Undo/)
    for (const lock of [20,21]) assert.equal(decide(history,lock,long).mode,1)
  }
  assert.equal(decide(21,6,long).mode,2)
  assert.equal(decide(21,0,long).mode,3)
  for (const [a,b] of [[12,21],[21,12]]) {
    assert.equal(decide(a,b,long).mode,0)
    assert.match(decide(a,b,long).why,/Замок на копию не переносится/)
  }
  for (const x of [14,15]) {
    assert.equal(decide(21,x,long).mode,2)
    assert.equal(decide(x,21,long).mode,2)
    assert.match(decide(x,21,long).why,/Не переносить замок/)
  }
  assert.match(decide(21,14,long).why,/слияние целиком/)
  assert.match(decide(21,15,long).why,/сохранить всю папку/)
  for (let x=0;x<10;x++) {
    const fill=decide(x,4,long)
    assert.equal(fill.mode,long?3:1)
    assert.match(fill.why,/записанную область заливки/)
    assert.equal(decide(4,x,long).mode,x>=5?2:long?3:1)
  }
  assert.equal(decide(15,4,long).mode,3)
  assert.equal(decide(21,4,long).mode,3)
  const afterDry=decide(24,0,long)
  assert.equal(afterDry.mode,long?3:1)
  assert.match(afterDry.why,long?/предложить копию комнаты/:/Молча пересчитать мазок по сухой бумаге/)
  assert.match(afterDry.context,/Если вид не меняется, синхронизировать молча/)
  assert.equal(decide(0,24,long).mode,2)
  assert.equal(decide(24,1,long).mode,0)
  for (const x of [13,16,17,18]) assert.equal(decide(x,23,long).mode,1)
  for (let x=0;x<=9;x++) {
    const redo=decide(x,23,long)
    assert.equal(redo.mode,2)
    assert.match(redo.why,/Не удалось повторить удаление слоя.*отдельное нажатие Redo.*не зависит от удаления/)
    assert.equal(decide(23,x,long).mode,3)
  }
  assert.equal(decide(0,22,long).bug,'A1')
  assert.equal(decide(22,0,long).bug,'A2')
  assert.equal(decide(0,6,long).mode,2)
  assert.equal(decide(15,0,long).mode,3)
}
console.log(operations.length+' actions, '+instruments.length+' tools, both network modes OK')
