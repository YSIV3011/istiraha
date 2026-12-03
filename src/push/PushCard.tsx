import { useEffect, useRef, useState } from 'react'
import { useToast } from '../components/Toast'
import { useMe, useRepo } from '../data/RepoContext'
import { enablePush, isStandalone, permission } from './subscribe'
import './push.css'

const LATER_KEY = 'istiraha.push.later'
const LATER_MS = 7 * 86_400_000

type View = 'ask' | 'busy' | 'denied' | 'unavailable' | 'hidden'

function firstView(): View {
  if (permission() !== 'default' || !isStandalone()) return 'hidden'
  return Date.now() - Number(localStorage.getItem(LATER_KEY) ?? 0) < LATER_MS ? 'hidden' : 'ask'
}

/**
 * Dashboard: asks once to turn on notifications, only in the installed app and only while undecided.
 * When they're already allowed, re-saves this phone's subscription quietly (e.g. after signing back in).
 */
export default function PushCard() {
  const repo = useRepo()
  const { meId } = useMe()
  const toast = useToast()
  const [view, setView] = useState<View>(firstView)
  const synced = useRef<string | null>(null)

  useEffect(() => {
    if (!meId || synced.current === meId || permission() !== 'granted' || !isStandalone()) return
    synced.current = meId
    enablePush(repo).catch(() => {})
  }, [meId, repo])

  const later = () => {
    localStorage.setItem(LATER_KEY, String(Date.now()))
    setView('hidden')
  }

  const turnOn = async () => {
    setView('busy')
    try {
      const r = await enablePush(repo)
      if (r === 'granted') {
        setView('hidden')
        toast('تمام، ما نزعجك إلا بالمهم 🔔')
      } else setView(r === 'denied' ? 'denied' : r === 'unavailable' ? 'unavailable' : 'hidden')
    } catch {
      setView('ask')
      toast('ما ضبطت، جرّب مرة ثانية', 'err')
    }
  }

  if (view === 'hidden') return null
  return (
    <section className="push-card" aria-labelledby="push-card-h">
      <h2 id="push-card-h">خلّك على خبر</h2>
      {view === 'denied' ? (
        <p>رفضت؟ براحتك. لو غيّرت رأيك: من إعدادات الآيفون ← الإشعارات ← استراحة.</p>
      ) : view === 'unavailable' ? (
        <p>سمحت لنا، بس التنبيهات ما جهزت من عندنا للحين. أول ما تجهز تشتغل لحالها.</p>
      ) : (
        <p>نبلّغك بس إذا انسجل عليك شي، أو أحد حوّل لك، أو فيه تصويت، أو خلص غرض. لا سوالف ولا إزعاج.</p>
      )}
      {view === 'denied' || view === 'unavailable' ? (
        <button type="button" className="btn btn-ghost" onClick={later}>طيب</button>
      ) : (
        <div className="push-btns">
          <button type="button" className="btn btn-primary" disabled={view === 'busy'} onClick={() => void turnOn()}>
            {view === 'busy' ? 'لحظة…' : <>فعّل التنبيهات <span aria-hidden="true">🔔</span></>}
          </button>
          <button type="button" className="btn btn-ghost" onClick={later}>مو الحين</button>
        </div>
      )}
    </section>
  )
}
