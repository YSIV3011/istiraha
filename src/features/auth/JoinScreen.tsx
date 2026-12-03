import { useState, type FormEvent } from 'react'
import { useRepo } from '../../data/RepoContext'
import type { JoinMember } from '../../data/types'
import PinPad from './PinPad'

const BAD_CODE = 'الكود غلط، اطلبه من القروب'
const MESSAGES: Record<string, string> = {
  bad_pin: 'الرقم غلط 🤨',
  locked: 'انقفلت 15 دقيقة، روح سوّ شاهي ☕',
}

type Props = { initialCode: string; onCodeAccepted: (code: string) => void; onJoined: () => void }

export default function JoinScreen({ initialCode, onCodeAccepted, onJoined }: Props) {
  const repo = useRepo()
  const [code, setCode] = useState(initialCode.toUpperCase())
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [members, setMembers] = useState<JoinMember[] | null>(null)
  const [picked, setPicked] = useState<JoinMember | null>(null)

  const checkCode = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const list = await repo.listJoinMembers(code)
      if (!list) { setError(BAD_CODE); return }
      onCodeAccepted(code.trim().toUpperCase())
      setMembers(list)
    } catch {
      setError('ما قدرنا نوصل للسيرفر. جرّب مرة ثانية.')
    } finally {
      setBusy(false)
    }
  }

  const claim = async (pin: string) => {
    const result = await repo.claimMember(code, picked!.id, pin).catch(() => 'failed' as const)
    if (result === 'ok') { onJoined(); return null }
    if (result === 'bad_code') { setPicked(null); setMembers(null); setError(BAD_CODE); return null }
    return MESSAGES[result] ?? 'صار خطأ، جرّب مرة ثانية'
  }

  if (picked) {
    return (
      <main className="auth">
        <div className="who">{picked.emoji} {picked.name}</div>
        <PinPad mode={picked.hasPin ? 'enter' : 'create'} onComplete={claim} />
        <button type="button" className="btn btn-ghost" onClick={() => setPicked(null)}>مو أنا، ارجع</button>
      </main>
    )
  }

  if (members) {
    return (
      <main className="auth">
        <h1 className="auth-h">مين أنت؟</h1>
        <div className="member-grid">
          {members.map(m => (
            <button key={m.id} type="button" className="member-pick" onClick={() => setPicked(m)}>
              <span className="member-emoji" aria-hidden="true">{m.emoji}</span>
              <span>{m.name}</span>
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-ghost" onClick={() => setMembers(null)}>غيّر الكود</button>
      </main>
    )
  }

  return (
    <main className="auth">
      <h1 className="neon-title">استراحة</h1>
      <form className="auth-form" onSubmit={checkCode}>
        <label htmlFor="join-code" className="auth-h">كود الاستراحة</label>
        <input
          id="join-code"
          className="code-input"
          dir="ltr"
          autoFocus
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          value={code}
          onChange={e => setCode(e.target.value.toUpperCase())}
        />
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy || code.trim().length < 6}>التالي</button>
      </form>
    </main>
  )
}
