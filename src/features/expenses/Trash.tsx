import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import Money from '../../components/Money'
import { useToast } from '../../components/Toast'
import { useMe, useMembers, useRepo } from '../../data/RepoContext'
import { qk } from '../../data/queries'
import { CATEGORY_EMOJI } from '../../data/types'
import { formatRiyadh } from '../../lib/time'
import './expenses.css'

const RESTORE_ERRORS: Record<string, string> = {
  too_old: 'فات عليها 30 يوم، راحت للأبد 🪦',
  not_found: 'أحد رجّعها قبلك',
  forbidden: 'بس اللي أضافها يقدر يرجّعها',
}

export default function Trash() {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { meId } = useMe()
  const { data: members = [] } = useMembers()
  const { data, isLoading } = useQuery({ queryKey: qk.trash, queryFn: () => repo.trash() })

  const restore = async (id: string) => {
    try {
      await repo.restoreExpense(id)
      toast('رجعت ✓')
    } catch (err) {
      toast(RESTORE_ERRORS[(err as Error).message] ?? 'ما رجعت، تأكد من النت', 'err')
    }
    for (const key of [['expenses'], ['history'], ['activity']]) void qc.invalidateQueries({ queryKey: key })
  }

  return (
    <main className="screen">
      <Link to="/more" className="back">→ المزيد</Link>
      <h1>المحذوفات</h1>
      <p className="muted small">ترجع خلال 30 يوم من حذفها. بعدها تروح للأبد.</p>
      {isLoading && <p className="muted">لحظة…</p>}
      {data?.length === 0 && <div className="empty"><p className="empty-title">ما فيه شي محذوف. نظيفين 🧼</p></div>}
      <ul className="exp-list">
        {data?.map(e => (
          <li key={e.id} className="trash-row">
            <span className="exp-cat" aria-hidden="true">{CATEGORY_EMOJI[e.category]}</span>
            <span className="exp-main">
              <span className="exp-title">{e.title}</span>
              <span className="exp-sub">انحذفت {formatRiyadh(new Date(e.deletedAt!), 'date')}</span>
            </span>
            <Money h={e.totalH} />
            {e.createdBy === meId
              ? <button type="button" className="btn btn-ghost btn-small" onClick={() => restore(e.id)}>رجّعها</button>
              : <span className="muted small">يرجّعها {members.find(m => m.id === e.createdBy)?.name ?? 'اللي أضافها'}</span>}
          </li>
        ))}
      </ul>
    </main>
  )
}
