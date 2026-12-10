import { appendFileSync, createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, resolve, sep } from 'node:path'
import { WebSocket, WebSocketServer } from 'ws'
import { packDabs, unpackDabs } from '@grafetto/shared'

const [directory, journal, accessFile, port] = process.argv.slice(2)
const root = resolve(directory)
const keys = JSON.parse(readFileSync(accessFile, 'utf8'))
const folders = [{ id: 'a', name: 'Ученик А' }, { id: 'b', name: 'Ученик Б' }]
const roles = new Map(Object.entries(keys).map(([actor, key]) => [key, actor]))
if (roles.size !== 3 || !['teacher', 'a', 'b'].every(actor => typeof keys[actor] === 'string' && keys[actor].length >= 32)) {
  throw new Error('Provide distinct access keys for teacher, a, and b')
}
const history = existsSync(journal) ? readFileSync(journal, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line)) : []
const operations = new Set(history.map(op => op.id))
const maxJournalBytes = 8 * 1024 * 1024
let journalBytes = existsSync(journal) ? statSync(journal).size : 0
const audience = new Map()
const responsive = new WeakSet()
const sockets = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 })
const mime = new Map([['.html', 'text/html; charset=utf-8'], ['.js', 'text/javascript'], ['.css', 'text/css'], ['.json', 'application/json']])
const prefix = '/class-folders-lab/'
const server = createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname
  if (req.method === 'GET' && req.url === prefix + 'invites' && req.headers['x-class-folders-invites'] === '1') {
    // The HTTPS route inherits the tools PIN gate. The listener is loopback-only.
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    }).end(`<!doctype html><html lang="ru"><meta charset="utf-8"><title>Учебная комната Grafetto</title>
      <main><h1>Учебная комната Grafetto</h1><p>Откройте роль учителя и скопируйте две ссылки ученикам.</p><ul>
      ${[['teacher', 'Учитель'], ...folders.map(f => [f.id, f.name])].map(([actor, name]) =>
        `<li><a href="${prefix}#key=${encodeURIComponent(keys[actor])}">${name}</a></li>`).join('')}
      </ul></main></html>`)
    return
  }
  const path = resolve(root, pathname.slice(prefix.length) || 'class-folders-lab.html')
  if (req.method !== 'GET' || !pathname.startsWith(prefix) || !path.startsWith(root + sep) || !existsSync(path) || !statSync(path).isFile()) {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, {
    'Content-Type': mime.get(extname(path)) ?? 'application/octet-stream',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  })
  createReadStream(path).pipe(res)
})
server.on('upgrade', (req, stream, head) => {
  if (req.url !== prefix + 'live' || !['https://tools.pecni.com', `http://127.0.0.1:${port}`].includes(req.headers.origin)) {
    stream.destroy()
    return
  }
  sockets.handleUpgrade(req, stream, head, socket => sockets.emit('connection', socket))
})

const visible = (actor, layer) => folders.some(f => layer === `${f.id}-ink` && (actor === 'teacher' || actor === f.id))
const identifier = value => typeof value === 'string' && /^[\w-]{1,100}$/.test(value)
const finite = (value, limit) => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit
const validDab = d => d && finite(d.x, 1000) && finite(d.y, 1000) && finite(d.size, 100) &&
  finite(d.pressure, 1) && finite(d.opacity, 1) && finite(d.angle, 100) && finite(d.aspectRatio, 10) &&
  finite(d.tiltX, 180) && finite(d.tiltY, 180) && finite(d.t, 1e12)
const validInk = (actor, item) => item && visible(actor, item.layerId) && item.tool === 'pencil' && item.preset === 'HB' &&
  Array.isArray(item.color) && item.color.length === 3 && item.color.every(v => finite(v, 1)) && identifier(item.strokeId)

function broadcast(source, layer, message) {
  const data = JSON.stringify(message)
  for (const [peer, actor] of audience) {
    if (peer !== source && peer.readyState === WebSocket.OPEN && visible(actor, layer)) {
      if (peer.bufferedAmount > 1024 * 1024) peer.terminate()
      else peer.send(data)
    }
  }
}

setInterval(() => {
  for (const socket of sockets.clients) {
    if (!responsive.delete(socket)) socket.terminate()
    else socket.ping()
  }
}, 25000).unref()

sockets.on('connection', socket => {
  responsive.add(socket)
  socket.on('pong', () => responsive.add(socket))
  let actor
  const pending = new Map()
  const timeout = setTimeout(() => socket.close(1008), 5000)
  socket.on('error', () => socket.terminate())
  socket.on('close', () => {
    clearTimeout(timeout)
    audience.delete(socket)
    for (const [strokeId, layer] of pending) broadcast(socket, layer, { type: 'end', actor, strokeId, cancelled: true })
  })
  socket.on('message', raw => {
    try {
      const message = JSON.parse(raw.toString())
      if (!actor) {
        actor = message.type === 'join' ? roles.get(message.key) : undefined
        if (!actor || [...audience.values()].includes(actor)) { socket.close(1008); return }
        clearTimeout(timeout)
        audience.set(socket, actor)
        socket.send(JSON.stringify({
          type: 'room', actor,
          folders: folders.filter(f => visible(actor, `${f.id}-ink`)),
          history: history.filter(op => visible(actor, op.layerId)),
        }))
        return
      }
      if (message.type === 'live' && validInk(actor, message.packet)) {
        const { strokeId, layerId, tool, preset, color, packetSeq, dabs } = message.packet
        if (!Number.isSafeInteger(packetSeq) || packetSeq < 0 || !Array.isArray(dabs) || dabs.length > 2400 || !dabs.every(validDab)) return
        if (!pending.has(strokeId) && pending.size >= 8) return
        if (pending.has(strokeId) && pending.get(strokeId) !== layerId) return
        pending.set(strokeId, layerId)
        const cleanDabs = unpackDabs(packDabs(dabs.map(({ x, y, size, pressure, opacity, angle, aspectRatio, tiltX, tiltY, t }) =>
          ({ x, y, size, pressure, opacity, angle, aspectRatio, tiltX, tiltY, t }))))
        broadcast(socket, layerId, { type: 'live', actor, packet: { strokeId, layerId, tool, preset, color, packetSeq, dabs: cleanDabs } })
      }
      if (message.type === 'end' && pending.has(message.strokeId)) {
        const { strokeId, cancelled } = message
        const layer = pending.get(strokeId)
        pending.delete(strokeId)
        broadcast(socket, layer, { type: 'end', actor, strokeId, cancelled: cancelled === true })
      }
      if (message.type === 'stroke' && validInk(actor, message.operation)) {
        const { id, layerId, tool, preset, color, strokeId, dabsPacked, strokeEnd } = message.operation
        if (!identifier(id) || operations.has(id) || typeof dabsPacked !== 'string') return
        const dabs = unpackDabs(dabsPacked)
        if (!dabs.length || dabs.length > 2400 || !dabs.every(validDab)) return
        const operation = { type: 'stroke', id, userId: actor, timestamp: Date.now(), layerId, tool, preset, color, strokeId,
          ...(strokeEnd === true ? { strokeEnd } : {}), dabsPacked: packDabs(dabs) }
        const line = JSON.stringify(operation) + '\n'
        const bytes = Buffer.byteLength(line)
        if (journalBytes + bytes > maxJournalBytes) { socket.close(1013, 'Journal limit reached'); return }
        appendFileSync(journal, line, { mode: 0o600 })
        journalBytes += bytes
        operations.add(id)
        history.push(operation)
        broadcast(socket, layerId, { type: 'stroke', operation })
      }
    } catch { socket.close(1008) }
  })
})

server.listen(Number(port), '127.0.0.1')
