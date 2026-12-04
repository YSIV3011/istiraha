import { useRef, useState } from 'react'
import { compressImage } from '../../lib/image'
import { parseZatcaQr, type ZatcaInvoice } from '../../lib/zatca'
import { decodeQr } from './decodeQr'
import './receipt.css'

export type ReceiptScan = { photo: Blob; invoice: ZatcaInvoice | null; qrText: string | null }

/** 📷 next to the amount: take (or pick) a receipt photo, shrink it, and read its ZATCA QR if it has one. */
export default function ReceiptButton({ onScan }: { onScan: (s: ReceiptScan) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  const pick = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    try {
      // The QR is read from the full-size photo: receipt codes are small and get lost in the shrunken copy.
      const [qrText, photo] = await Promise.all([decodeQr(file).catch(() => null), compressImage(file).catch(() => file)])
      onScan({ photo, invoice: qrText ? parseZatcaQr(qrText) : null, qrText })
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <>
      <button type="button" className="receipt-btn" aria-label="صوّر الفاتورة" aria-busy={busy} disabled={busy}
        onClick={() => input.current?.click()}>
        <span aria-hidden="true">{busy ? '⏳' : '📷'}</span>
      </button>
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={e => void pick(e.target.files?.[0])} />
    </>
  )
}
