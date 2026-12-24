import { BACKGROUND_LAYER_ID, INITIAL_LAYER_ID, type Operation } from '@grafetto/shared'
import { PencilEngine } from '../../engine'
import { makeInitialLayerState } from '../../stores/slices/layerSlice'
import type { RoomInfo } from '../../stores/slices/roomSlice'
import { hexToRgb } from '../browser/color'
import { computeCompositeOrder, replayLayerState } from './layers'

/** Capture only the drawing surface. Operations are ordered by the engine,
 *  so simultaneous edits keep the same ordering as a normal room replay. */
export async function timelapse(ops: Operation[], room: RoomInfo, visible: Set<string>, final: Blob, fps: number) {
  const mimeType = 'video/webm;codecs=vp8'
  if (room.infinite || !ops.length || !MediaRecorder.isTypeSupported(mimeType)) throw Error('Unsupported recording')
  const sheet = document.createElement('canvas')
  sheet.width = room.width
  sheet.height = room.height
  const output = document.createElement('canvas')
  const scale = Math.min(1, 960 / Math.max(room.width, room.height))
  output.width = 2 * Math.ceil(room.width * scale / 2)
  output.height = 2 * Math.ceil(room.height * scale / 2)
  const ctx = output.getContext('2d', { alpha: false })!
  const frames: ImageBitmap[] = []
  async function frame(blob: Blob | null) {
    if (!blob) throw Error('No frame')
    frames.push(await createImageBitmap(blob, { resizeWidth: output.width, resizeHeight: output.height }))
  }
  try {
    const replay = new PencilEngine(sheet, { pageWidth: room.width, pageHeight: room.height,
      paper: room.paper, gradientFibres: true, paperColor: room.paperColor ? hexToRgb(room.paperColor) : undefined })
    try {
      replay.setLocked(true)
      replay.setBaseLayers([INITIAL_LAYER_ID, BACKGROUND_LAYER_ID])
      await replay.paperReady()
      await replay.preloadImages(ops)
      let state = makeInitialLayerState()
      const stride = Math.max(1, Math.ceil(ops.length / Math.min(150, 32000000 / (output.width * output.height))))
      for (let i = 0; i < ops.length; i++) {
        const op = ops[i]
        replay.appendOperation(op, 'localReplay')
        state = replayLayerState(state, [op])
        if (i % stride || i === ops.length - 1) continue
        replay.setCompositeOrder(computeCompositeOrder(state).filter(l => visible.has(l.id)),
          state.backgroundColor ? hexToRgb(state.backgroundColor) : undefined, state.items[BACKGROUND_LAYER_ID]?.visible)
        await frame(await replay.exportPNG())
      }
    } finally { replay.destroy() }
    await frame(final)
    const stream = output.captureStream(30)
    try {
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4000000 })
      const parts: Blob[] = []
      const finished = new Promise<Blob>((resolve, reject) => {
        recorder.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
        recorder.onerror = () => reject(Error('Recording failed'))
        recorder.onstop = () => resolve(new Blob(parts, { type: 'video/webm' }))
      })
      recorder.start()
      for (const image of frames) {
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, output.width, output.height)
        ctx.drawImage(image, 0, 0)
        await new Promise(resolve => setTimeout(resolve, image === frames.at(-1) ? 1000 : 1000 / fps))
      }
      recorder.stop()
      return await finished
    } finally { stream.getTracks().forEach(track => track.stop()) }
  } finally { frames.forEach(image => image.close()) }
}
