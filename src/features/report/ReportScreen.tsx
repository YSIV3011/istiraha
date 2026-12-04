import { Link, Navigate, useParams } from 'react-router-dom'
import Money from '../../components/Money'
import { useMe, useMembers } from '../../data/RepoContext'
import { CATEGORY_EMOJI, CATEGORY_LABELS, type Category } from '../../data/types'
import { pickJoke, type Situation } from '../../lib/jokes'
import { formatSAR } from '../../lib/money'
import { AWARD_ORDER, AWARD_TITLE, monthLabel, monthsSince, previousMonth, type AwardKey } from '../../lib/roast'
import { useJokes } from '../jokes/useJokes'
import { useReport } from './useReport'
import './report.css'

const AWARD_EMOJI: Record<AwardKey, string> = { karim: '💸', madyoon: '🧾', hader: '🛋️', ghayeb: '👻', yikhallis: '🫙', abta: '🐌', talab: '🗳️' }
const MONEY_AWARDS: AwardKey[] = ['karim', 'madyoon']

/** "ليلة واحدة"، "ليلتين"، "3 ليالي"، "11 ليلة" and the like. */
function count(n: number, [one, two, few, many]: [string, string, string, string]): string {
  if (n === 1) return one
  if (n === 2) return two
  return n <= 10 ? `${n} ${few}` : `${n} ${many}`
}

function valueText(key: AwardKey, v: number): string {
  switch (key) {
    case 'karim': return `دفع ${formatSAR(v)}`
    case 'madyoon': return `عليه ${formatSAR(v)}`
    case 'hader': return `حضر ${count(v, ['ليلة وحدة', 'ليلتين', 'ليالي', 'ليلة'])}`
    case 'ghayeb': return v === 0 ? 'ولا ليلة' : `حضر ${count(v, ['ليلة وحدة', 'ليلتين', 'ليالي', 'ليلة'])} بس`
    case 'yikhallis': return `خلّص ${count(v, ['غرض واحد', 'غرضين', 'أغراض', 'غرض'])} زيادة على اللي اشتراه`
    case 'abta': return `${count(v, ['يوم واحد', 'يومين', 'أيام', 'يوم'])} بالأحمر`
    case 'talab': return `طلب ${count(v, ['تصويت واحد', 'تصويتين', 'تصويتات', 'تصويت'])}`
  }
}

/** Same month and award → same line every time the report is opened. */
const seedOf = (s: string) => {
  let h = 2166136261
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return (h >>> 0) / 4294967296
}

export function ReportRedirect() {
  return <Navigate to={`/more/report/${previousMonth(new Date())}`} replace />
}

export default function ReportScreen() {
  const { month = previousMonth(new Date()) } = useParams()
  const valid = /^\d{4}-(0[1-9]|1[0-2])$/.test(month)
  const { meId } = useMe()
  const { data: members = [] } = useMembers()
  const { pool } = useJokes()
  const { report, firstExpenseAt, isLoading, isError } = useReport(valid ? month : previousMonth(new Date()))
  const months = monthsSince(firstExpenseAt, new Date())
  if (!valid) return <Navigate to="/more/report" replace />
  const member = (id: string) => members.find(m => m.id === id)
  const cats = report ? (Object.entries(report.byCategory) as [Category, number][]).sort((a, b) => b[1] - a[1]) : []

  return (
    <main className="screen report">
      <Link to="/more" className="back">→ المزيد</Link>
      <h1>تقرير الفضايح <span className="report-month">{monthLabel(month)}</span></h1>
      {months.length > 1 && (
        <nav className="report-months" aria-label="الشهور">
          {months.map(m => (
            <Link key={m} to={`/more/report/${m}`} className="chip" aria-current={m === month ? 'page' : undefined}>{monthLabel(m)}</Link>
          ))}
        </nav>
      )}
      {isLoading && <p className="muted">{pickJoke('loading', {}, pool, () => seedOf(month))}</p>}
      {isError && <p className="form-error">ما قدرنا نجيب بيانات الشهر. {pickJoke('error', {}, pool, () => seedOf(month))}</p>}
      {report && (
        <>
          <section className="report-spend" aria-label="المصاريف">
            <p className="report-total-label">صرفتوا هالشهر</p>
            <Money h={report.totalH} className="report-total" />
            {cats.length > 0 ? (
              <ul className="report-cats">
                {cats.map(([c, h]) => (
                  <li key={c}>
                    <span><span aria-hidden="true">{CATEGORY_EMOJI[c]} </span>{CATEGORY_LABELS[c]}</span>
                    <span className="report-bar" aria-hidden="true"><i style={{ width: `${Math.max(4, Math.round((h / report.totalH) * 100))}%` }} /></span>
                    <Money h={h} />
                  </li>
                ))}
              </ul>
            ) : <p className="muted small">ولا ريال. شهر زهد؟</p>}
          </section>

          <div className="awards">
            {AWARD_ORDER.map(key => {
              const a = report.awards[key]
              const m = a ? member(a.memberId) : undefined
              const name = m?.name
              const line = a && name
                ? pickJoke(`award_${key}` as Situation, { name, amount: MONEY_AWARDS.includes(key) ? formatSAR(a.value) : undefined }, pool, () => seedOf(`${month}:${key}`))
                : null
              return (
                <section key={key} className={`award aw-${key}${a ? '' : ' none'}`} aria-label={AWARD_TITLE[key]}>
                  <p className="award-title"><span aria-hidden="true">{AWARD_EMOJI[key]} </span>{AWARD_TITLE[key]}</p>
                  {a && m ? (
                    <>
                      <p className="award-winner">{m.emoji} {m.id === meId ? `${m.name} (أنت)` : m.name}</p>
                      <p className="award-value">{valueText(key, a.value)}</p>
                      <p className="award-joke">{line}</p>
                    </>
                  ) : <p className="muted small">محد أخذها هالشهر</p>}
                </section>
              )
            })}
          </div>
        </>
      )}
    </main>
  )
}
