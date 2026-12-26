import { MAX_IMAGE_BYTES, validImageDimensions, validImageHeader, validImagePayload } from '@grafetto/shared'

export class ImageReadError extends Error {}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reader.onabort = () => reject(reader.error ?? new ImageReadError())
    reader.readAsDataURL(file)
  })
}

// Give transient providers time to finish without making a second full
// copy of a potentially 40 MiB file. A denied permission won't improve.
const retryDelays = [200, 600, 1200]
async function readSource(file: File) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await readAsDataUrl(file)
    } catch (error) {
      const delay = retryDelays[attempt]
      if (!(error instanceof DOMException && error.name === 'NotReadableError') || delay === undefined) {
        throw new ImageReadError()
      }
      await new Promise(resolve => setTimeout(resolve, delay))
    }
  }
}

function loadImageSize(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => reject(new Error('failed to decode image — is it a valid image file?'))
    img.src = dataUrl
  })
}

/** Reads an image file into the shape `image_import` (#88) needs — a data
 *  URL plus its natural size — throwing on anything too large rather than
 *  embedding a huge base64 blob in the Operation Log (there's no object
 *  storage yet, see ImageImportOperation's doc comment in packages/shared). */
export async function readImageFile(file: File): Promise<{ dataUrl: string; width: number; height: number }> {
  if (file.size > MAX_IMAGE_BYTES) {
    throw RangeError('Image size')
  }
  const raw = await readSource(file)
  // Document providers sometimes report an empty or generic MIME type.
  const body = raw.slice(raw.indexOf(',') + 1)
  const type = body.startsWith('iVBORw0KGgo') ? 'png' : body.startsWith('/9j/') ? 'jpeg' :
    body.startsWith('UklGR') ? 'webp' : null
  if (!type) throw Error('Unsupported image')
  const dataUrl = `data:image/${type};base64,${body}`
  if (!validImagePayload(dataUrl)) throw Error('PNG, JPEG, WebP')
  const { width, height } = await loadImageSize(dataUrl)
  if (!validImageDimensions(width, height)) throw RangeError('Image dimensions')
  if (!validImageHeader(dataUrl, width, height)) throw Error("PNG, JPEG, WebP")
  return { dataUrl, width, height }
}
