import { useEffect, useState } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { RepoProvider, useRealtime } from './data/RepoContext'
import { isLive, pickRepo } from './data/pickRepo'
import type { Repo } from './data/repo'
import BottomTabs from './components/BottomTabs'
import Fab from './components/Fab'
import Gate from './features/auth/Gate'
import Dashboard from './features/home/Dashboard'
import ExpenseDetail from './features/expenses/ExpenseDetail'
import { ExpenseFormProvider, useExpenseForm } from './features/expenses/ExpenseFormContext'
import ExpenseList from './features/expenses/ExpenseList'
import Trash from './features/expenses/Trash'
import MoreMenu from './features/settings/MoreMenu'
import Settings from './features/settings/Settings'
import ActivityLog from './features/activity/ActivityLog'
import OfflineBanner from './components/OfflineBanner'
import BalancesScreen from './features/balances/BalancesScreen'
import StockScreen from './features/stock/StockScreen'
import './features/stock/StockSlot'
import VotesScreen from './features/votes/VotesScreen'
import './features/votes/VotesSlot'
import OrdersScreen from './features/orders/OrdersScreen'
import OrderScreen from './features/orders/OrderScreen'
import './features/orders/OrdersSlot'
import { ToastProvider } from './components/Toast'
import PlansScreen from './features/plans/PlansScreen'
import WatchList from './features/watch/WatchList'
import InsideJokes from './features/jokes/InsideJokes'
import ReportScreen, { ReportRedirect } from './features/report/ReportScreen'
import './features/report/ReportSlot'
import './features/plans/PlanSlot'

function ShellFab() {
  const { openExpenseForm } = useExpenseForm()
  return <Fab onClick={() => openExpenseForm()} />
}

export function Shell() {
  useRealtime()
  return (
    <ToastProvider>
      <ExpenseFormProvider>
        <OfflineBanner />
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/expenses" element={<ExpenseList />} />
          <Route path="/expenses/:id" element={<ExpenseDetail />} />
          <Route path="/balances" element={<BalancesScreen />} />
          <Route path="/stock" element={<StockScreen />} />
          <Route path="/votes" element={<VotesScreen />} />
          <Route path="/orders" element={<OrdersScreen />} />
          <Route path="/orders/:id" element={<OrderScreen />} />
          <Route path="/plans" element={<PlansScreen />} />
          <Route path="/more" element={<MoreMenu />} />
          <Route path="/more/settings" element={<Settings />} />
          <Route path="/more/activity" element={<ActivityLog />} />
          <Route path="/more/trash" element={<Trash />} />
          <Route path="/more/watch" element={<WatchList />} />
          <Route path="/more/jokes" element={<InsideJokes />} />
          <Route path="/more/report" element={<ReportRedirect />} />
          <Route path="/more/report/:month" element={<ReportScreen />} />
        </Routes>
        <ShellFab />
        <BottomTabs />
      </ExpenseFormProvider>
    </ToastProvider>
  )
}

/** `persist` keeps the last data on the phone for offline opens; on by default for the real backend. */
export default function App({ repo, persist }: { repo?: Repo; persist?: boolean }) {
  const [r] = useState(() => repo ?? pickRepo(import.meta.env))
  const [keep] = useState(() => persist ?? (!repo && isLive(import.meta.env)))
  useEffect(() => {
    document.documentElement.dir = 'rtl'
    document.documentElement.lang = 'ar'
  }, [])
  return (
    <RepoProvider repo={r} persist={keep}>
      <HashRouter>
        <Gate>
          <Shell />
        </Gate>
      </HashRouter>
    </RepoProvider>
  )
}
