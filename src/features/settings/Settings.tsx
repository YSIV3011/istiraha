import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { useToast } from '../../components/Toast'
import { clearPersisted } from '../../data/persist'
import { qk } from '../../data/queries'
import { useMe, useRepo } from '../../data/RepoContext'
import { toWesternDigits } from '../../lib/money'
import { disablePush } from '../../push/subscribe'
import NotificationPrefs from './NotificationPrefs'
import './settings.css'

const EMOJIS = ['😎', '🧔', '🤓', '😴', '🤠', '👑', '🐐', '🦁', '🐻', '🦅', '🩺', '🛠️', '🍳', '🧑‍⚖️', '🎮', '⚽', '🏎️', '☕', '🔥', '👻']
const PHONE = /^05\d{8}$/

/** "٠٥٥ ١٢٣-٤٥٦٧" → "0551234567"; empty → null (removes the number). */
export function normalizePhone(raw: string): string | null {
  return toWesternDigits(raw).replace(/[\s\-()]/g, '') || null
}

export default function Settings() {
  const repo = useRepo()
  const qc = useQueryClient()
  const nav = useNavigate()
  const toast = useToast()
  const { me } = useMe()
  const [phone, setPhone] = useState<string | null>(null)
  const [phoneError, setPhoneError] = useState<string | null>(null)
  const [confirmOut, setConfirmOut] = useState(false)
  const shownPhone = phone ?? me?.stcPhone ?? ''

  const save = async (patch: { emoji?: string; stcPhone?: string | null }, done: string) => {
    try {
      await repo.updateMe(patch)
      await qc.invalidateQueries({ queryKey: qk.members })
      toast(done)
    } catch {
      toast('ما انحفظ، تأكد من النت', 'err')
    }
  }

  const savePhone = () => {
    const value = normalizePhone(shownPhone)
    if (value !== null && !PHONE.test(value)) {
      setPhoneError('الرقم لازم يبدأ بـ 05 ويكون 10 أرقام')
      return
    }
    setPhoneError(null)
    void save({ stcPhone: value }, value ? 'انحفظ الرقم ✓' : 'انشال الرقم')
  }

  const signOut = async () => {
    try {
      await repo.signOut()
    } catch {
      toast('ما قدرنا نطلعك، تأكد من النت', 'err')
      return
    }
    void disablePush()
    clearPersisted()
    nav('/')
    await qc.resetQueries()
  }

  return (
    <main className="screen settings">
      <Link to="/more" className="back">→ المزيد</Link>
      <h1>الإعدادات</h1>

      <section className="set-card" aria-labelledby="emoji-h">
        <h2 id="emoji-h">إيموجيك</h2>
        <div className="emoji-grid">
          {EMOJIS.map(e => (
            <button key={e} type="button" className="emoji-pick" aria-label={`اختر ${e}`} aria-pressed={me?.emoji === e}
              onClick={() => void save({ emoji: e }, 'تغيّر ✓')}>
              {e}
            </button>
          ))}
        </div>
      </section>

      <section className="set-card">
        <h2><label htmlFor="stc-phone">رقم STC Bank</label></h2>
        <input id="stc-phone" className="set-input" inputMode="numeric" dir="ltr" placeholder="05xxxxxxxx" autoComplete="tel"
          value={shownPhone} onChange={e => { setPhone(e.target.value); setPhoneError(null) }} aria-invalid={!!phoneError} />
        <p className="muted small">يطلع للشباب لما يحوّلون لك، عشان ينسخونه بضغطة.</p>
        {phoneError && <p className="field-error" role="alert">{phoneError}</p>}
        <button type="button" className="btn btn-primary" onClick={savePhone}>احفظ الرقم</button>
      </section>

      <NotificationPrefs />

      <section className="set-card" aria-labelledby="out-h">
        <h2 id="out-h">الحساب</h2>
        {confirmOut ? (
          <div className="confirm-out">
            <p>بتحتاج الكود ورقمك السري عشان ترجع.</p>
            <div className="two-btns">
              <button type="button" className="btn btn-danger" onClick={() => void signOut()}>إيه، اطلع</button>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmOut(false)}>لا</button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn btn-ghost btn-danger-ghost" onClick={() => setConfirmOut(true)}>اطلع من الحساب</button>
        )}
      </section>
    </main>
  )
}
