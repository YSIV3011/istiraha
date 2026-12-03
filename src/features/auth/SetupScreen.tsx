import { useState, type FormEvent } from 'react'
import { useRepo } from '../../data/RepoContext'

const EMOJIS = ['😎', '🧔', '🤓', '😴', '🤠', '👑', '🐐', '🦁', '🐻', '🦅']

/** First run only: the first person names all five and gets the invite link for the WhatsApp group. */
export default function SetupScreen({ onContinue }: { onContinue: (code: string) => void }) {
  const repo = useRepo()
  const [rows, setRows] = useState(() => EMOJIS.slice(0, 5).map(emoji => ({ name: '', emoji })))
  const [code, setCode] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  const set = (i: number, patch: Partial<{ name: string; emoji: string }>) => setRows(rs => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const nextEmoji = (e: string) => EMOJIS[(EMOJIS.indexOf(e) + 1) % EMOJIS.length]

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await repo.setupGroup(rows.map(r => ({ name: r.name.trim(), emoji: r.emoji })))
      setCode(res.inviteCode)
    } catch (err) {
      setError((err as Error).message === 'already_setup' ? 'أحد سبقك وأنشأها. اطلب الكود من القروب.' : 'ما زبطت، تأكد من النت وجرّب.')
    } finally {
      setBusy(false)
    }
  }

  if (code) {
    const link = `${window.location.origin}${window.location.pathname}#/join/${code}`
    const message = `تعالوا استراحة 🛋️\nافتحوا الرابط من سفاري وثبّتوه على الشاشة الرئيسية:\n${link}\nالكود: ${code}`
    return (
      <main className="auth">
        <h1 className="neon-title">جاهزة 🎉</h1>
        <div className="code-box">
          <span className="muted">كود الاستراحة</span>
          <bdi dir="ltr" className="code-big">{code}</bdi>
        </div>
        <p className="invite-link" data-testid="invite-link" dir="ltr">{link}</p>
        <a className="btn btn-primary" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">شارك الرابط في واتساب</a>
        <button type="button" className="btn btn-ghost" onClick={async () => {
          try { await navigator.clipboard.writeText(message); setCopied(true) } catch { setCopied(false) }
        }}>{copied ? 'انتسخ ✓' : 'انسخ الرسالة'}</button>
        <button type="button" className="btn btn-ghost" onClick={() => onContinue(code)}>كمّل وادخل باسمك</button>
      </main>
    )
  }

  const ready = rows.every(r => r.name.trim().length > 0)
  return (
    <main className="auth">
      <h1 className="neon-title">استراحة</h1>
      <p className="auth-h">أول مرة؟ اكتب أسماء الخمسة</p>
      <form className="auth-form" onSubmit={submit}>
        {rows.map((r, i) => (
          <div key={i} className="setup-row">
            <button type="button" className="emoji-btn" aria-label={`غيّر إيموجي الشخص ${i + 1}`} onClick={() => set(i, { emoji: nextEmoji(r.emoji) })}>{r.emoji}</button>
            <input aria-label={`اسم الشخص ${i + 1}`} maxLength={40} value={r.name} onChange={e => set(i, { name: e.target.value })} />
          </div>
        ))}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={!ready || busy}>أنشئ الاستراحة</button>
      </form>
    </main>
  )
}
