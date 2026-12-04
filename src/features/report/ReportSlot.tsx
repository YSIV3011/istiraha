import { Link } from 'react-router-dom'
import { previousMonth } from '../../lib/roast'
import { riyadhDate } from '../../lib/time'
import { registerDashboardSlot } from '../home/slots'
import './report.css'

/** Days 1–7 of the month (Riyadh): last month's report is out. */
export function ReportSlot() {
  const now = new Date()
  if (Number(riyadhDate(now).slice(8, 10)) > 7) return null
  return (
    <Link to={`/more/report/${previousMonth(now)}`} className="report-slot">
      تقرير الفضايح نزل <span aria-hidden="true">🔥</span>
      <span className="report-slot-sub">مين الكريم ومين المديون؟ ادخل وشوف</span>
    </Link>
  )
}

registerDashboardSlot('report', ReportSlot)
