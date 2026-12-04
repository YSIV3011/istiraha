import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useOrders } from '../orders/useOrders'
import { useWatch } from '../watch/useWatch'
import { nextOf, type Night, type Outing } from '../../lib/plans'
import { formatRiyadh } from '../../lib/time'
import Ideas from './Ideas'
import NightForm from './NightForm'
import OutingForm from './OutingForm'
import Places from './Places'
import RsvpButtons from './RsvpButtons'
import { useNights, useOutings } from './usePlans'
import { useJokeLine } from '../jokes/useJokes'
import './plans.css'

type Tab = 'next' | 'ideas' | 'places'
const TABS: [Tab, string][] = [['next', 'الجاي'], ['ideas', 'أفكار'], ['places', 'أماكن']]

function NightCard({ night, onNew, onEdit }: { night: Night | null; onNew: () => void; onEdit: (n: Night) => void }) {
  const { data: orders = [] } = useOrders()
  const emptyLine = useJokeLine('empty_plans')
  const order = night?.orderId ? orders.find(o => o.id === night.orderId) : undefined
  const { data: watchItems = [] } = useWatch()
  const watch = night?.watchItemId ? watchItems.find(w => w.id === night.watchItemId) : undefined
  return (
    <section className="plan-card night" aria-labelledby="plan-night-h">
      <div className="plan-card-top">
        <h2 id="plan-night-h">الجلسة الجاية</h2>
        {night && <button type="button" className="plan-edit" onClick={() => onEdit(night)}>عدّلها</button>}
      </div>
      {!night ? (
        <div className="plan-empty">
          <p className="muted">ما فيه جلسة محددة. {emptyLine}</p>
          <button type="button" className="btn btn-primary btn-small" onClick={onNew}>حدد جلسة</button>
        </div>
      ) : (
        <>
          <p className="plan-when">{formatRiyadh(new Date(night.startsAt), 'datetime')}</p>
          <dl className="plan-facts">
            <div>
              <dt>الأكل</dt>
              <dd>{order ? <Link to={`/orders/${order.id}`}>{night.food || order.place}</Link> : night.food || <span className="muted">ما تقرر</span>}</dd>
            </div>
            {watch && <div><dt>نشوف</dt><dd><Link to="/more/watch">{watch.title}</Link></dd></div>}
            {night.notes && <div><dt>ملاحظات</dt><dd>{night.notes}</dd></div>}
          </dl>
          <RsvpButtons kind="night" refId={night.id} rsvps={night.rsvps} />
        </>
      )}
    </section>
  )
}

function OutingCard({ outing, onNew, onEdit }: { outing: Outing | null; onNew: () => void; onEdit: (o: Outing) => void }) {
  const emptyLine = useJokeLine('empty_plans')
  return (
    <section className="plan-card outing" aria-labelledby="plan-outing-h">
      <div className="plan-card-top">
        <h2 id="plan-outing-h">الطلعة الجاية</h2>
        {outing && <button type="button" className="plan-edit" onClick={() => onEdit(outing)}>عدّلها</button>}
      </div>
      {!outing ? (
        <div className="plan-empty">
          <p className="muted">ولا طلعة على الجدول. {emptyLine}</p>
          <button type="button" className="btn btn-primary btn-small" onClick={onNew}>حدد طلعة</button>
        </div>
      ) : (
        <>
          <p className="plan-title">{outing.title}</p>
          <p className="plan-when">{formatRiyadh(new Date(outing.startsAt), 'datetime')}</p>
          {(outing.placeUrl || outing.notes) && (
            <p className="plan-notes">
              {outing.notes}
              {outing.placeUrl && <a href={outing.placeUrl} target="_blank" rel="noopener noreferrer" className="idea-link">الخريطة</a>}
            </p>
          )}
          <RsvpButtons kind="outing" refId={outing.id} rsvps={outing.rsvps} />
        </>
      )}
    </section>
  )
}

export default function PlansScreen() {
  const [tab, setTab] = useState<Tab>('next')
  const { data: nights = [], isLoading: nLoading } = useNights()
  const { data: outings = [], isLoading: oLoading } = useOutings()
  const [nightForm, setNightForm] = useState<{ night?: Night } | null>(null)
  const [outingForm, setOutingForm] = useState<{ outing?: Outing } | null>(null)
  const now = new Date()

  return (
    <main className="screen plans">
      <h1>الطلعات</h1>
      <div className="seg" role="group" aria-label="القسم">
        {TABS.map(([t, label]) => (
          <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>{label}</button>
        ))}
      </div>

      {tab === 'next' && (nLoading || oLoading) && <p className="muted">لحظة…</p>}
      {tab === 'next' && !nLoading && !oLoading && (
        <div className="plans-pane">
          <NightCard night={nextOf(nights, now)} onNew={() => setNightForm({})} onEdit={n => setNightForm({ night: n })} />
          <OutingCard outing={nextOf(outings, now)} onNew={() => setOutingForm({})} onEdit={o => setOutingForm({ outing: o })} />
          <div className="plan-more">
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setNightForm({})}>جلسة ثانية</button>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setOutingForm({})}>طلعة ثانية</button>
          </div>
        </div>
      )}
      {tab === 'ideas' && <Ideas />}
      {tab === 'places' && <Places />}

      {nightForm && <NightForm night={nightForm.night} onClose={() => setNightForm(null)} />}
      {outingForm && <OutingForm outing={outingForm.outing} onClose={() => setOutingForm(null)} />}
    </main>
  )
}
