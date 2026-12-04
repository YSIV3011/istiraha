import QRCode from 'qrcode'
import { encodeZatcaTlv } from '../../src/lib/zatca'

/** The ZATCA QR text of a 115.00 SAR receipt from «مطعم البيك». */
export const zatcaText = () =>
  encodeZatcaTlv([[1, 'مطعم البيك'], [2, '310122393500003'], [3, '2026-12-03T20:15:00Z'], [4, '115.00'], [5, '15.00']])

/** A receipt-shaped PNG: white paper with the QR near the bottom, like a printed receipt. */
export async function receiptPng(text: string): Promise<Buffer> {
  const qr = await QRCode.toBuffer(text, { width: 360, margin: 2, errorCorrectionLevel: 'M' })
  return qr
}
