import { useState } from 'react'
import { toWesternDigits } from '../../lib/money'

type Props = {
  mode: 'create' | 'enter'
  /** Returns an error message to show, or null when the PIN was accepted. */
  onComplete: (pin: string) => Promise<string | null>
}

export default function PinPad({ mode, onComplete }: Props) {
  const [value, setValue] = useState('')
  const [first, setFirst] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const prompt = mode === 'enter' ? 'دخّل رقمك السري' : first === null ? 'اختر رقم سري من 4 أرقام' : 'عيده مرة ثانية للتأكيد'

  const submit = async (pin: string) => {
    if (mode === 'create' && first === null) {
      setFirst(pin)
      setMessage(null)
      setValue('')
      return
    }
    if (mode === 'create' && first !== pin) {
      setFirst(null)
      setMessage('ما تطابق، عيد من الأول')
      setValue('')
      return
    }
    setBusy(true)
    const err = await onComplete(pin)
    setBusy(false)
    setValue('')
    setFirst(null)
    setMessage(err)
  }

  const onChange = (raw: string) => {
    const digits = toWesternDigits(raw).replace(/\D/g, '').slice(0, 4)
    setValue(digits)
    if (digits.length === 4) void submit(digits)
  }

  return (
    <div className="pin">
      <p className="auth-h">{prompt}</p>
      <div className="pin-dots" aria-hidden="true">
        {[0, 1, 2, 3].map(i => <span key={i} className={i < value.length ? 'on' : ''} />)}
      </div>
      <input
        className="pin-input"
        aria-label="الرقم السري"
        type="password"
        inputMode="numeric"
        autoComplete="off"
        autoFocus
        disabled={busy}
        value={value}
        onChange={e => onChange(e.target.value)}
      />
      {message && <p className="auth-error" role="alert">{message}</p>}
    </div>
  )
}
