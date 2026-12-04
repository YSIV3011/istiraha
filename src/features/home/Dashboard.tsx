import { Link } from 'react-router-dom'
import Money from '../../components/Money'
import { useMe, useMembers } from '../../data/RepoContext'
import PushCard from '../../push/PushCard'
import TonightStrip from '../attendance/TonightStrip'
import { useBalances } from '../balances/useBalances'
import { DashboardSlot, SLOT_ORDER } from './slots'
import { formatSAR } from '../../lib/money'
import { useJokeLine } from '../jokes/useJokes'
import './home.css'

function BalanceCard() {
  const { meId } = useMe()
  const { data: members = [] } = useMembers()
  const { net, simplified, isLoading } = useBalances()
  const mine = meId ? net[meId] ?? 0 : 0
  const tone = mine > 0 ? 'pos' : mine < 0 ? 'neg' : 'zero'
  const name = (id: string) => members.find(m => m.id === id)?.name ?? '؟'
  const myDebts = simplified.filter(d => d.fromId === meId)
  const owedBy = simplified.filter(d => d.toId === meId).length

  let hint = 'ما عليك ولا لك. عيشة هنية'
  if (myDebts.length === 1) hint = `تحوّل لـ ${name(myDebts[0].toId)} وتخلص`
  else if (myDebts.length > 1) hint = `عليك تحويلات لـ ${myDebts.length} أشخاص`
  else if (owedBy > 0) hint = owedBy === 1 ? 'واحد عليه يحوّل لك' : `${owedBy} عليهم يحوّلون لك`

  return (
    <Link to="/balances" className={`balance-card ${tone}`}>
      <span className="balance-top">
        <span className="balance-label">رصيدك</span>
        <span className="balance-word">{mine > 0 ? 'لك' : mine < 0 ? 'عليك' : 'صافي'}</span>
      </span>
      {isLoading ? <span className="balance-amount muted">…</span> : <Money h={Math.abs(mine)} className="balance-amount" />}
      <span className="balance-hint">{hint}</span>
      <span className="balance-go" aria-hidden="true">←</span>
    </Link>
  )
}

/** The rotating line: a roast with my name when I owe the most, otherwise a random dashboard line. */
function DashLine() {
  const { me } = useMe()
  const { net } = useBalances()
  const worst = Object.entries(net).reduce<[string, number] | null>((w, [id, v]) => (v < 0 && (!w || v < w[1]) ? [id, v] : w), null)
  const mine = !!me && worst?.[0] === me.id
  const line = useJokeLine(mine ? 'big_debt' : 'dashboard', mine ? { name: me!.name, amount: formatSAR(-worst![1]) } : {})
  return <p className="dash-line">{line}</p>
}

export default function Dashboard() {
  const { me } = useMe()
  return (
    <main className="screen dash">
      <header className="dash-head">
        <h1 className="dash-title">استراحة</h1>
        {me && <span className="dash-hello">هلا {me.name} {me.emoji}</span>}
      </header>
      <BalanceCard />
      <TonightStrip />
      <PushCard />
      {SLOT_ORDER.map(name => <DashboardSlot key={name} name={name} />)}
      <DashLine />
    </main>
  )
}
