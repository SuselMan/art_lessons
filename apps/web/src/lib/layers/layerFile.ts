import { toPsdMode, toOraMode } from './fileBlend'
import { computeCompositeOrder } from './layers'
import { BACKGROUND_LAYER_ID, type LayerState } from '@grafetto/shared'
import type { Layer } from 'ag-psd'
import type { PencilEngineAPI } from '../../engine'

type Planes = ReturnType<PencilEngineAPI['readPlanes']>

export function psdDocument(state: LayerState, { merged, planes }: Planes) {
  const masked = new Map<string, ImageData>()
  for (const { id, mask, clipBase, opacity } of computeCompositeOrder(state)) {
    if (!mask || !clipBase) continue
    const folder = state.items[clipBase]?.kind === 'folder'
    const base = folder ? merged : planes.get(clipBase)!
    const result = masked.get(clipBase) ?? new ImageData(new Uint8ClampedArray(base.data), base.width, base.height)
    if (folder && !masked.has(clipBase)) result.data.fill(255)
    const m = planes.get(id)!.data
    for (let i = 0; i < m.length; i += 4) {
      const gray = (m[i] * .2126 + m[i + 1] * .7152 + m[i + 2] * .0722) / 255
      const keep = 1 - opacity * m[i + 3] / 255 * (1 - gray)
      if (folder) {
        result.data[i] *= keep
        result.data[i + 1] = result.data[i + 2] = result.data[i]
      } else result.data[i + 3] *= keep
    }
    masked.set(clipBase, result)
  }
  function stack(ids: string[]): Layer[] {
    return ids.filter(id => {
      const item = state.items[id]
      return id !== BACKGROUND_LAYER_ID && !(item.kind === 'layer' && item.maskFor)
    }).reverse().map(id => {
      const item = state.items[id]
      const common = { name: item.name, opacity: item.opacity, hidden: !item.visible }
      if (item.kind === 'folder') {
        const imageData = masked.get(id)
        return { ...common, blendMode: 'pass through', children: stack(item.children),
          ...(imageData && { mask: { imageData, defaultColor: 255 } }) }
      }
      const imageData = masked.get(id) ?? planes.get(id)
      if (!imageData) throw Error('Missing layer')
      return { ...common, imageData, blendMode: toPsdMode(item.blendMode),
        clipping: !!item.clipped, transparencyProtected: !!item.alphaLocked }
    })
  }
  return { width: merged.width, height: merged.height, imageData: merged, children: stack(state.rootOrder) }
}

async function png(image: ImageData) {
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  canvas.getContext('2d')!.putImageData(image, 0, 0)
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve))
  if (!blob) throw Error('PNG encoding failed')
  return new Uint8Array(await blob.arrayBuffer())
}

export async function layerFile(engine: PencilEngineAPI, state: LayerState, format: 'psd' | 'ora') {
  const ids = Object.values(state.items).filter(i => i.kind === 'layer' && i.id !== BACKGROUND_LAYER_ID).map(i => i.id)
  const data = engine.readPlanes(ids)
  const doc = psdDocument(state, data)
  if (format === 'psd') {
    const { writePsd } = await import('ag-psd')
    return new Blob([writePsd(doc, { trimImageData: true })], { type: 'image/vnd.adobe.photoshop' })
  }
  const { strToU8, zipSync } = await import('fflate')
  const files: Record<string, Uint8Array> = { mimetype: strToU8('image/openraster') }
  const xml = document.implementation.createDocument(null, 'image')
  const root = xml.documentElement
  root.setAttribute('w', String(doc.width))
  root.setAttribute('h', String(doc.height))
  root.setAttribute('version', '0.0.3')
  let number = 0
  async function stack(parent: Element, layers: Layer[]) {
    for (const layer of [...layers].reverse()) {
      const node = xml.createElement(layer.children ? 'stack' : 'layer')
      parent.appendChild(node)
      node.setAttribute('name', layer.name ?? '')
      node.setAttribute('visibility', layer.hidden ? 'hidden' : 'visible')
      node.setAttribute('opacity', String(layer.opacity))
      if (layer.children) {
        const mask = layer.mask?.imageData
        node.setAttribute('isolation', mask ? 'isolate' : 'auto')
        if (mask) {
          const image = new ImageData(mask.width, mask.height)
          for (let i = 0; i < image.data.length; i += 4) image.data[i + 3] = mask.data[i]
          const path = 'data/mask' + number++ + '.png'
          const cut = node.appendChild(xml.createElement('layer'))
          cut.setAttribute('src', path)
          cut.setAttribute('composite-op', 'svg:dst-in')
          files[path] = await png(image)
        }
        await stack(node, layer.children)
      } else {
        const path = 'data/layer' + number++ + '.png'
        node.setAttribute('src', path)
        node.setAttribute('composite-op', toOraMode(layer.blendMode))
        files[path] = await png(layer.imageData as ImageData)
      }
    }
  }
  await stack(root.appendChild(xml.createElement('stack')), doc.children)
  files['stack.xml'] = strToU8(new XMLSerializer().serializeToString(xml))
  files['mergedimage.png'] = await png(data.merged)
  return new Blob([new Uint8Array(zipSync(files, { level: 0 }))], { type: 'image/openraster' })
}
