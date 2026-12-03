import { useEffect, useState } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { RepoProvider, useRealtime } from './data/RepoContext'
import { pickRepo } from './data/pickRepo'
import type { Repo } from './data/repo'
import BottomTabs from './components/BottomTabs'
import Fab from './components/Fab'
import Gate from './features/auth/Gate'
import Home from './features/home/Home'
import ExpenseDetail from './features/expenses/ExpenseDetail'
import { ExpenseFormProvider, useExpenseForm } from './features/expenses/ExpenseFormContext'
import ExpenseList from './features/expenses/ExpenseList'
import Trash from './features/expenses/Trash'
import More from './features/more/More'
import BalancesScreen from './features/balances/BalancesScreen'
import { ToastProvider } from './components/Toast'

function Placeholder({ title }: { title: string }) {
  return <main className="screen"><h1>{title}</h1></main>
}

function ShellFab() {
  const { openExpenseForm } = useExpenseForm()
  return <Fab onClick={() => openExpenseForm()} />
}

export function Shell() {
  useRealtime()
  return (
    <ToastProvider>
      <ExpenseFormProvider>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/expenses" element={<ExpenseList />} />
          <Route path="/expenses/:id" element={<ExpenseDetail />} />
          <Route path="/balances" element={<BalancesScreen />} />
          <Route path="/stock" element={<Placeholder title="الأغراض" />} />
          <Route path="/plans" element={<Placeholder title="الطلعات" />} />
          <Route path="/more" element={<More />} />
          <Route path="/more/trash" element={<Trash />} />
        </Routes>
        <ShellFab />
        <BottomTabs />
      </ExpenseFormProvider>
    </ToastProvider>
  )
}

export default function App({ repo }: { repo?: Repo }) {
  const [r] = useState(() => repo ?? pickRepo(import.meta.env))
  useEffect(() => {
    document.documentElement.dir = 'rtl'
    document.documentElement.lang = 'ar'
  }, [])
  return (
    <RepoProvider repo={r}>
      <HashRouter>
        <Gate>
          <Shell />
        </Gate>
      </HashRouter>
    </RepoProvider>
  )
}
