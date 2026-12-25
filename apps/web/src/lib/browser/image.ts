const MAX_IMAGE_BYTES = 8 * 1024 * 1024 // reference photos from a phone camera easily exceed this; no resize/recompress pipeline yet, just a clear rejection instead of silently bloating the Operation Log

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'))
    reader.readAsDataURL(file)
  })
}

// A mobile file provider may still be preparing the selected photo. Retry
// only the read, before any layer or operation is created.
const READ_RETRY_DELAYS_MS = [200, 600, 1200]

export function isImageReadError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'NotReadableError'
}

async function readSelectedImage(file: File): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await readAsDataUrl(file)
    } catch (error) {
      const delay = READ_RETRY_DELAYS_MS[attempt]
      if (!isImageReadError(error) || delay === undefined) throw error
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
    throw new Error(`Image is too large (max ${Math.round(MAX_IMAGE_BYTES / 1024 / 1024)} MB)`)
  }
  const dataUrl = await readSelectedImage(file)
  const { width, height } = await loadImageSize(dataUrl)
  return { dataUrl, width, height }
}
