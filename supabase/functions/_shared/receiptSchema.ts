// Shared by the scan-receipt Edge Function and the app: what the AI returns, cleaned up into halalas.

export type AiReceiptItem = { name: string; qty: number; priceH: number }
export type AiReceipt = { store: string | null; date: string | null; totalH: number | null; items: AiReceiptItem[]; mismatch: boolean }

/** The JSON shape Gemini is asked for (responseSchema). Prices are unit prices in SAR. */
export const RAW_RECEIPT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    store: { type: 'STRING', nullable: true },
    date: { type: 'STRING', nullable: true, description: 'Receipt date and time, ISO 8601 if possible' },
    total: { type: 'NUMBER', nullable: true, description: 'Grand total paid, including VAT, in SAR' },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          qty: { type: 'NUMBER' },
          price: { type: 'NUMBER', description: 'Unit price in SAR' },
        },
        required: ['name', 'price'],
      },
    },
  },
  required: ['items'],
} as const

export const RECEIPT_PROMPT = [
  'This is a photo of a shop or restaurant receipt from Saudi Arabia, in Arabic or English.',
  'Return the store name, the date, the grand total paid, and every purchased line item with its quantity and UNIT price in SAR.',
  'Do not include VAT, tax, subtotal, total, discount, delivery, service, change or payment lines as items.',
  'Keep item names as printed. If something is unreadable, leave it out rather than guessing.',
].join(' ')

const MISMATCH_H = 100

/** 12.5, "12.50", "SAR 1,150.50", "575.25 ر.س" → halalas; anything else → null. */
function toH(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) : null
  if (typeof v !== 'string') return null
  const s = v.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.').replace(/(\d)[,٬](?=\d{3}(?!\d))/g, '$1')
  const nums = s.match(/\d+(?:\.\d+)?/g)
  // Exactly one number ("SAR 1150.50", "575.25 ر.س"); anything with two is too ambiguous to trust.
  if (!nums || nums.length !== 1) return null
  return Math.round(Number(nums[0]) * 100)
}

const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)

export function normalizeAiReceipt(raw: unknown): AiReceipt | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (!Array.isArray(r.items)) return null
  const items: AiReceiptItem[] = []
  for (const it of r.items) {
    if (!it || typeof it !== 'object') continue
    const x = it as Record<string, unknown>
    const name = text(x.name, 60)
    const priceH = toH(x.price)
    if (!name || priceH === null || priceH <= 0) continue
    const q = typeof x.qty === 'number' ? x.qty : typeof x.qty === 'string' ? Number(x.qty) : 1
    const qty = Number.isFinite(q) && Math.round(q) >= 1 ? Math.min(99, Math.round(q)) : 1
    items.push({ name, qty, priceH })
  }
  const totalH = toH(r.total)
  const itemsH = items.reduce((s, i) => s + i.priceH * i.qty, 0)
  return {
    store: text(r.store, 80),
    date: text(r.date, 40),
    totalH: totalH && totalH > 0 ? totalH : null,
    items,
    mismatch: !!totalH && totalH > 0 && Math.abs(itemsH - totalH) > MISMATCH_H,
  }
}
