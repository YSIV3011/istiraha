/**
 * ZATCA (Saudi e-invoice) QR codes: Base64 of TLV records — one tag byte, a length, then a UTF-8 value.
 * Tags 1–5 (seller, VAT number, timestamp, total with VAT, VAT) are required; 6–9 are phase-2 crypto fields and are ignored.
 */
export type ZatcaInvoice = { seller: string; vatNumber: string; timestamp: string; totalH: number; vatH: number }

const B64 = /^[A-Za-z0-9+/]+={0,2}$/

/** "115", "115.00", "1,150.5" → halalas; anything else → null. */
function amountH(raw: string): number | null {
  const s = raw.trim().replace(/,/g, '')
  const m = /^(\d+)(?:\.(\d{1,2})\d*)?$/.exec(s)
  if (!m) return null
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'))
}

export function parseZatcaQr(text: string): ZatcaInvoice | null {
  const t = text.trim()
  if (!t || t.length % 4 !== 0 || !B64.test(t)) return null
  let bytes: Uint8Array
  try {
    bytes = Uint8Array.from(atob(t), c => c.charCodeAt(0))
  } catch {
    return null
  }
  const utf8 = new TextDecoder('utf-8', { fatal: true })
  const fields = new Map<number, string>()
  let i = 0
  while (i < bytes.length) {
    const tag = bytes[i++]
    if (i >= bytes.length) return null
    let len = bytes[i++]
    if (len & 0x80) {
      const n = len & 0x7f
      if (n === 0 || n > 4 || i + n > bytes.length) return null
      len = 0
      for (let k = 0; k < n; k++) len = len * 256 + bytes[i++]
    }
    if (i + len > bytes.length) return null
    if (tag >= 1 && tag <= 5) {
      try {
        fields.set(tag, utf8.decode(bytes.subarray(i, i + len)))
      } catch {
        return null
      }
    }
    i += len
  }
  if (![1, 2, 3, 4, 5].every(tag => fields.has(tag))) return null
  const totalH = amountH(fields.get(4)!)
  const vatH = amountH(fields.get(5)!)
  const seller = fields.get(1)!.trim()
  if (!seller || totalH === null || totalH <= 0 || vatH === null) return null
  return { seller, vatNumber: fields.get(2)!.trim(), timestamp: fields.get(3)!.trim(), totalH, vatH }
}

/** Test helper (and fixtures): builds the Base64 TLV a receipt QR carries. Values over 127 bytes use a long-form length. */
export function encodeZatcaTlv(fields: [tag: number, value: string][]): string {
  const out: number[] = []
  for (const [tag, value] of fields) {
    const v = new TextEncoder().encode(value)
    out.push(tag)
    if (v.length < 0x80) out.push(v.length)
    else {
      const len: number[] = []
      for (let n = v.length; n > 0; n = Math.floor(n / 256)) len.unshift(n % 256)
      out.push(0x80 | len.length, ...len)
    }
    out.push(...v)
  }
  return btoa(String.fromCharCode(...out))
}

/** The receipt time as an ISO instant. A time with no zone is Riyadh time; an unreadable one is null. */
export function zatcaDate(ts: string): string | null {
  const s = ts.trim().replace(' ', 'T')
  const zoned = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s) ? s : `${s}+03:00`
  const d = new Date(zoned)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}
