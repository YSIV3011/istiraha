/** Loads a photo as a bitmap-like source that canvas can draw. */
async function load(file: Blob): Promise<{ img: CanvasImageSource; width: number; height: number; done: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { img: bmp, width: bmp.width, height: bmp.height, done: () => bmp.close() }
    } catch {
      // Some formats (e.g. HEIC on non-Apple browsers) only load through <img>.
    }
  }
  const url = URL.createObjectURL(file)
  const el = new Image()
  el.src = url
  await el.decode()
  return { img: el, width: el.naturalWidth, height: el.naturalHeight, done: () => URL.revokeObjectURL(url) }
}

/** Draws a photo into a canvas no wider or taller than maxPx. */
export async function toCanvas(file: Blob, maxPx: number): Promise<HTMLCanvasElement> {
  const { img, width, height, done } = await load(file)
  try {
    const scale = Math.min(1, maxPx / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally {
    done()
  }
}

/** A phone photo (often 3–5 MB) → a JPEG about 1200px on its long side, around 200 KB. */
export async function compressImage(file: Blob, maxPx = 1200, quality = 0.7): Promise<Blob> {
  const canvas = await toCanvas(file, maxPx)
  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('compress_failed'))), 'image/jpeg', quality))
}
