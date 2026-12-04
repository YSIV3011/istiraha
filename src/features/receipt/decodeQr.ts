import jsQR from 'jsqr'
import { toCanvas } from '../../lib/image'

/** Regions to try, as fractions of the photo: the whole receipt, then where receipt QR codes usually sit. */
const CROPS: [x: number, y: number, w: number, h: number][] = [
  [0, 0, 1, 1], [0.15, 0.4, 0.7, 0.6], [0.2, 0.2, 0.6, 0.6], [0, 0.5, 1, 0.5], [0, 0.65, 1, 0.35],
]

/** Finds a QR code in a photo. Reads at a larger size than the stored copy, since receipt QR codes are small. */
export async function decodeQr(img: Blob): Promise<string | null> {
  const canvas = await toCanvas(img, 2000)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  for (const [x, y, w, h] of CROPS) {
    const sx = Math.floor(x * canvas.width)
    const sy = Math.floor(y * canvas.height)
    const sw = Math.max(1, Math.floor(w * canvas.width))
    const sh = Math.max(1, Math.floor(h * canvas.height))
    const data = ctx.getImageData(sx, sy, sw, sh)
    const code = jsQR(data.data, sw, sh, { inversionAttempts: 'attemptBoth' })
    if (code?.data) return code.data
  }
  return null
}
