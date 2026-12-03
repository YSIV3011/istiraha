import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import Avatar from '../../components/Avatar'
import Money from '../../components/Money'
import { useToast } from '../../components/Toast'
import { useMe, useMembers, useRepo } from '../../data/RepoContext'
import type { Member } from '../../data/types'
import type { Debt } from '../../lib/balances'
import { formatRiyadh } from '../../lib/time'
import SettleSheet from './SettleSheet'
import { useBalances } from './useBalances'
import '../expenses/expenses.css'
import './balances.css'

/** One line per debt; my own debts get the "حوّلت" button. */
function DebtList({ debts, meId, byId, onSettle }: { debts: Debt[]; meId: string | null; byId: Map<string, Member>; onSettle: (d: Debt) => void }) {
  const name = (id: string) => byId.get(id)?.name ?? '؟'
  const sentence = (d: Debt) =>
    d.fromId === meId ? `أنت تحوّل لـ ${name(d.toId)}` : d.toId === meId ? `${name(d.fromId)} يحوّل لك` : `${name(d.fromId)} يحوّل لـ ${name(d.toId)}`
  if (debts.length === 0) return <div className="empty"><p className="empty-title">كلكم صافين. استراحة مثالية 😇</p></div>
  return (
    <ul className="debt-list">
      {debts.map(d => (
        <li key={`${d.fromId}-${d.toId}`} className={`debt-row${d.fromId === meId ? ' mine' : d.toId === meId ? ' to-me' : ''}`}>
          <span className="debt-avatars" aria-hidden="true">
            <Avatar emoji={byId.get(d.fromId)?.emoji ?? '?'} size={34} />
            <span className="debt-arrow">←</span>
            <Avatar emoji={byId.get(d.toId)?.emoji ?? '?'} size={34} />
          </span>
          <span className="debt-text">
            <span>{sentence(d)}</span>
            <Money h={d.amountH} tone={d.fromId === meId ? 'owe' : d.toId === meId ? 'owed' : undefined} />
          </span>
          {d.fromId === meId && <button type="button" className="btn btn-primary btn-small" onClick={() => onSettle(d)}>حوّلت</button>}
        </li>
      ))}
    </ul>
  )
}

function verdict(h: number): string {
  if (h === 0) return 'صافي، ولا ريال 👌'
  if (h > 0) return 'لك فلوس عند الشباب. ذكّرهم بلطف… أو بدون لطف'
  if (h <= -20000) return 'حوّل قبل لا يبدأ الكلام عنك في القروب 👀'
  return 'عليك شوي، حوّلها وارتاح'
}

export default function BalancesScreen() {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { data: members = [] } = useMembers()
  const { meId } = useMe()
  const { net, simplified, pairwise, transfers, isLoading, isError } = useBalances()
  const [tab, setTab] = useState<'settle' | 'detail'>('settle')
  const [settling, setSettling] = useState<Debt | null>(null)
  const byId = new Map(members.map(m => [m.id, m]))
  const mine = meId ? net[meId] ?? 0 : 0
  const name = (id: string) => (id === meId ? 'أنت' : byId.get(id)?.name ?? '؟')

  const undo = async (id: string) => {
    try {
      await repo.deleteTransfer(id)
      toast('انشال التحويل')
    } catch (err) {
      toast((err as Error).message === 'not_found' ? 'أحد شاله قبلك' : 'ما انشال، تأكد من النت', 'err')
    }
    for (const key of [['transfers'], ['activity']]) void qc.invalidateQueries({ queryKey: key })
  }

  return (
    <main className="screen">
      <Link to="/" className="back">→ الرئيسية</Link>
      <section className={`net-hero ${mine > 0 ? 'pos' : mine < 0 ? 'neg' : 'zero'}`} aria-label="رصيدك">
        <span className="net-label">{mine > 0 ? 'لك' : mine < 0 ? 'عليك' : 'رصيدك'}</span>
        <Money h={Math.abs(mine)} className="net-amount" />
        <span className="net-verdict">{verdict(mine)}</span>
      </section>

      {isError && <p className="form-error" role="alert">ما قدرنا نجيب الحسابات. تأكد من النت.</p>}
      {isLoading && <p className="muted">لحظة…</p>}

      <div className="tabs-row" role="tablist" aria-label="طريقة العرض">
        <button type="button" role="tab" aria-selected={tab === 'settle'} onClick={() => setTab('settle')}>تسوية</button>
        <button type="button" role="tab" aria-selected={tab === 'detail'} onClick={() => setTab('detail')}>بالتفصيل</button>
      </div>

      {tab === 'settle' ? (
        <div role="tabpanel" aria-label="تسوية">
          <p className="muted small tab-hint">أقل عدد تحويلات يصفّي الكل.</p>
          <DebtList debts={simplified} meId={meId} byId={byId} onSettle={setSettling} />
        </div>
      ) : (
        <div role="tabpanel" aria-label="بالتفصيل">
          <h2 className="section-h">رصيد كل واحد</h2>
          <ul className="net-list">
            {members.map(m => {
              const h = net[m.id] ?? 0
              return (
                <li key={m.id} data-testid={`net-${m.id}`} data-net-h={h}>
                  <Avatar emoji={m.emoji} size={34} />
                  <span className="net-name">{name(m.id)}</span>
                  <Money h={h} sign={h !== 0} tone={h > 0 ? 'owed' : h < 0 ? 'owe' : undefined} />
                </li>
              )
            })}
          </ul>
          <h2 className="section-h">مين لمين، بدون اختصار</h2>
          <DebtList debts={pairwise} meId={meId} byId={byId} onSettle={setSettling} />
        </div>
      )}

      <h2 className="section-h">التحويلات</h2>
      {transfers.length === 0 ? (
        <p className="muted small">ما فيه تحويلات للحين.</p>
      ) : (
        <ul className="transfer-list" aria-label="التحويلات">
          {transfers.map(t => (
            <li key={t.id}>
              <span className="transfer-text">
                <span>{t.fromId === meId ? `أنت حوّلت لـ ${name(t.toId)}` : t.toId === meId ? `${name(t.fromId)} حوّل لك` : `${name(t.fromId)} حوّل لـ ${name(t.toId)}`}</span>
                <span className="muted small">{formatRiyadh(new Date(t.createdAt), 'datetime')}</span>
              </span>
              <Money h={t.amountH} />
              <button type="button" className="btn btn-ghost btn-small" onClick={() => undo(t.id)}>تراجع</button>
            </li>
          ))}
        </ul>
      )}

      {settling && meId && byId.get(settling.toId) && (
        <SettleSheet fromId={meId} to={byId.get(settling.toId)!} suggestedH={settling.amountH} onClose={() => setSettling(null)} />
      )}
    </main>
  )
}
