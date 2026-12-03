import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '../../components/Toast'
import { qk } from '../../data/queries'
import { useRepo } from '../../data/RepoContext'
import type { NotifyKind } from '../../data/types'
import { enablePush, isStandalone, permission, type PushResult } from '../../push/subscribe'

const ROWS: { kind: NotifyKind; label: string; hint: string }[] = [
  { kind: 'expense', label: 'مصروف يشملك', hint: 'أحد سجّل شي لك فيه نصيب' },
  { kind: 'vote', label: 'تصويت جديد', hint: 'أحد يبي يشتري للاستراحة بـ 500 وفوق' },
  { kind: 'transfer', label: 'أحد حوّل لك', hint: 'عشان تشيّك حسابك' },
  { kind: 'stock_out', label: 'غرض خلص', hint: 'قهوة، موية، مناديل… الأساسيات' },
  { kind: 'reminder', label: 'تذكير الجلسة', hint: 'يوم الجلسة، إذا ما اعتذرت' },
  { kind: 'report', label: 'تقرير الشهر', hint: 'أول كل شهر، ومعه شوية تحميص' },
]

function PhoneStatus() {
  const repo = useRepo()
  const toast = useToast()
  const [result, setResult] = useState<PushResult | null>(null)
  const state = result ?? permission()
  if (state === 'unsupported' || !isStandalone())
    return <p className="muted small">التنبيهات توصل بس للتطبيق المثبّت: افتح الموقع في سفاري ← مشاركة ← «إضافة إلى الشاشة الرئيسية».</p>
  if (state === 'granted') return <p className="small push-on">شغّالة على هالجوال ✓</p>
  if (state === 'denied') return <p className="muted small">مقفلة على هالجوال. افتحها من إعدادات الآيفون ← الإشعارات ← استراحة.</p>
  if (state === 'unavailable') return <p className="muted small">التنبيهات ما جهزت من عندنا للحين. أول ما تجهز تشتغل لحالها.</p>
  return (
    <button type="button" className="btn btn-primary" onClick={() => void enablePush(repo).then(setResult, () => toast('ما ضبطت، جرّب مرة ثانية', 'err'))}>
      فعّل التنبيهات على هالجوال
    </button>
  )
}

/** Settings: which kinds of push this member wants. Stored on the server, so it follows them to a new phone. */
export default function NotificationPrefs() {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { data: prefs } = useQuery({ queryKey: qk.prefs, queryFn: () => repo.prefs() })

  const toggle = async (k: NotifyKind, on: boolean) => {
    const before = qc.getQueryData<Record<NotifyKind, boolean>>(qk.prefs)
    qc.setQueryData(qk.prefs, { ...before, [k]: on })
    try {
      await repo.setPref(k, on)
    } catch {
      qc.setQueryData(qk.prefs, before)
      toast('ما انحفظ، تأكد من النت', 'err')
    }
  }

  return (
    <section className="set-card" aria-labelledby="notif-h">
      <h2 id="notif-h">التنبيهات</h2>
      <PhoneStatus />
      <ul className="pref-list">
        {ROWS.map(({ kind, label, hint }) => (
          <li key={kind} className="pref-row">
            <span className="pref-text">
              <label htmlFor={`pref-${kind}`}>{label}</label>
              <span id={`pref-${kind}-hint`} className="pref-hint">{hint}</span>
            </span>
            <input id={`pref-${kind}`} type="checkbox" role="switch" className="switch" aria-describedby={`pref-${kind}-hint`}
              checked={prefs?.[kind] ?? true} onChange={e => void toggle(kind, e.target.checked)} />
          </li>
        ))}
      </ul>
    </section>
  )
}
