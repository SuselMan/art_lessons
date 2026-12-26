import { afterEach, expect, it, vi } from 'vitest'
import { ImageReadError, readImageFile } from './image'

const png = 'iVBORw0KGgoAAAANSUhEUgAAAAwAAAAi'
const photo = new File(['photo'], 'photo.png', { type: 'image/png' })

function simulateReads(...errors: string[]) {
  vi.useFakeTimers()
  const read = vi.fn()
  vi.stubGlobal('FileReader', class {
    error?: DOMException
    result = 'data:application/octet-stream;base64,' + png
    onerror!: () => void
    onload!: () => void
    readAsDataURL(file: File) {
      read(file)
      const name = errors.shift()
      if (!name) return this.onload()
      this.error = new DOMException('Unavailable', name)
      this.onerror()
    }
  })
  vi.stubGlobal('Image', class {
    naturalWidth = 12
    naturalHeight = 34
    onload!: () => void
    set src(_url: string) { this.onload() }
  })
  return read
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('recovers a temporarily unreadable photo without another selection', async () => {
  const read = simulateReads('NotReadableError')
  const result = readImageFile(photo)
  await vi.advanceTimersByTimeAsync(100)
  expect(read).toHaveBeenCalledTimes(1)
  await vi.runAllTimersAsync()
  expect(read.mock.calls).toEqual([[photo], [photo]])
  expect(await result).toEqual({ dataUrl: 'data:image/png;base64,' + png, width: 12, height: 34 })
})

it('stops retrying an inaccessible file and offers a new selection', async () => {
  const read = simulateReads(...Array(5).fill('NotReadableError'))
  const check = expect(readImageFile(photo)).rejects.toBeInstanceOf(ImageReadError)
  await vi.runAllTimersAsync()
  await check
  expect(read).toHaveBeenCalledTimes(4)
})

it('does not retry a security error', async () => {
  const read = simulateReads('SecurityError')
  await expect(readImageFile(photo)).rejects.toBeInstanceOf(ImageReadError)
  expect(read).toHaveBeenCalledTimes(1)
})

it('rejects oversized files before any read', async () => {
  const read = simulateReads()
  await expect(readImageFile({ size: 40 * 1024 * 1024 + 1 } as File)).rejects.toThrow(RangeError)
  expect(read).not.toHaveBeenCalled()
})
