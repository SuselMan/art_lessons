import type { StrokeOperation } from '@grafetto/shared'

import { PencilEngine, type PeerLivePacket } from '../../engine'
import { computeCompositeOrder, replayLayerState } from '../../lib/layers/layers'
import './lab.css'

type Folder = { id: string; name: string }
type ServerMessage =
  | { type: 'room'; actor: string; folders: Folder[]; history: StrokeOperation[] }
  | { type: 'stroke'; operation: StrokeOperation }
  | { type: 'live'; actor: string; packet: PeerLivePacket }
  | { type: 'end'; actor: string; strokeId: string; cancelled?: boolean }

const canvas = document.querySelector<HTMLCanvasElement>('#sheet')!
const works = document.querySelector<HTMLElement>('#works')!
const status = document.querySelector<HTMLElement>('#status')!
const token = new URLSearchParams(location.hash.slice(1)).get('key')
canvas.setAttribute('aria-disabled', 'true')

if (token) connect(token)
else status.textContent = 'Откройте ссылку учителя или ученика.'

function connect(key: string) {
  const url = new URL('./live', location.href)
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  const socket = new WebSocket(url)
  socket.addEventListener('open', () => socket.send(JSON.stringify({ type: 'join', key })))
  socket.addEventListener('close', () => {
    canvas.setAttribute('aria-disabled', 'true')
    status.textContent = 'Соединение закрыто. Обновите страницу для повторного входа.'
  })
  let receive = (message: ServerMessage) => {
    if (message.type === 'room') receive = openRoom(socket, message)
  }
  socket.addEventListener('message', e => receive(JSON.parse(e.data)))
}

function openRoom(socket: WebSocket, room: Extract<ServerMessage, { type: 'room' }>) {
  const { actor, folders, history } = room
  const send = (message: object) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
  }
  const dirty = new Set(folders.map(f => f.id))
  const seen = new Set(history.map(op => op.id))
  const engine = new PencilEngine(canvas, {
    userId: actor, pageWidth: 640, pageHeight: 480, pencilType: 'HB', size: 12,
    onLocalOperation(operation) {
      if (operation.type !== 'stroke') return
      seen.add(operation.id)
      dirtyFolder(operation.layerId)
      send({ type: 'stroke', operation })
    },
    onLiveStrokeDabs(packet) { send({ type: 'live', packet }); dirtyFolder(packet.layerId) },
    onLiveStrokeEnd(strokeId, cancelled) { send({ type: 'end', strokeId, cancelled }) },
  })
  const structure = folders.flatMap(folder => [
    { type: 'folder_add' as const, id: `add-${folder.id}`, layerId: folder.id, name: folder.name, userId: actor, timestamp: 0 },
    { type: 'layer_add' as const, id: `add-${folder.id}-ink`, layerId: `${folder.id}-ink`, name: 'Карандаш', parentId: folder.id, index: 0, userId: actor, timestamp: 0 },
  ])
  const tree = replayLayerState({ items: {}, rootOrder: [], activeId: '', selectedIds: [] }, structure)
  for (const op of structure) engine.appendOperation(op, 'remote')
  const layerOf = (folder: Folder) => `${folder.id}-ink`
  const orderOf = (folder: Folder) => computeCompositeOrder({ ...tree, rootOrder: [folder.id] })
  const dirtyFolder = (layer: string) => {
    const folder = folders.find(item => layerOf(item) === layer)
    if (folder) dirty.add(folder.id)
  }
  const buttons = new Map<string, { button: HTMLButtonElement; img: HTMLImageElement }>()
  let active: string | undefined
  let drawing = false
  engine.on('strokeStart', () => { drawing = true })
  engine.on('strokeEnd', () => { drawing = false })
  function show(folder: Folder) {
    if (drawing || active === folder.id) return
    active = folder.id
    engine.setActiveLayer(layerOf(folder))
    engine.setCompositeOrder(orderOf(folder))
    for (const [id, { button }] of buttons) button.setAttribute('aria-pressed', String(id === active))
  }

  for (const folder of folders) {
    const button = document.createElement('button')
    const img = document.createElement('img')
    img.alt = ''
    button.type = 'button'
    button.append(img, folder.name)
    button.onclick = () => show(folder)
    buttons.set(folder.id, { button, img })
    works.append(button)
  }
  show(folders[0])

  let paperReady = false
  void engine.paperReady().then(() => {
    if (socket.readyState !== WebSocket.OPEN) return
    for (const op of history) engine.appendOperation(op, 'remote')
    for (const message of queued.splice(0)) apply(message)
    paperReady = true
    canvas.setAttribute('aria-disabled', 'false')
    status.textContent = actor === 'teacher' ? 'Учитель · выберите работу' : folders[0].name
  }).catch(() => { status.textContent = 'Бумага не загрузилась. Обновите страницу.' })

  let baking = false
  const timer = window.setInterval(async () => {
    if (!paperReady || baking || document.hidden) return
    baking = true
    try {
      for (const folder of folders) {
        if (!dirty.delete(folder.id)) continue
        const thumb = await engine.bakePreview(128, orderOf(folder))
        if (!thumb) { dirty.add(folder.id); continue }
        const { img } = buttons.get(folder.id)!
        if (img.src) URL.revokeObjectURL(img.src)
        img.src = URL.createObjectURL(thumb)
      }
    } catch {
      status.textContent = 'Не удалось обновить миниатюры.'
    } finally { baking = false }
  }, 200)
  window.addEventListener('pagehide', () => {
    window.clearInterval(timer)
    socket.close()
    engine.destroy()
    for (const { img } of buttons.values()) if (img.src) URL.revokeObjectURL(img.src)
  }, { once: true })

  const queued: ServerMessage[] = []
  function apply(message: ServerMessage) {
    switch (message.type) {
      case 'live':
        engine.appendPeerLiveDabs(message.actor, message.packet)
        dirtyFolder(message.packet.layerId)
        break
      case 'stroke':
        if (seen.has(message.operation.id)) break
        seen.add(message.operation.id)
        engine.appendOperation(message.operation, 'remote')
        dirtyFolder(message.operation.layerId)
        break
      case 'end':
        engine.endPeerLiveStroke(message.actor, message.strokeId, message.cancelled)
        for (const folder of folders) dirty.add(folder.id)
        break
    }
  }
  return (message: ServerMessage) => {
    if (paperReady) apply(message)
    else queued.push(message)
  }
}
