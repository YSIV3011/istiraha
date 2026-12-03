import { useEffect, useState } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { RepoProvider, useRealtime } from './data/RepoContext'
import { pickRepo } from './data/pickRepo'
import type { Repo } from './data/repo'
import BottomTabs from './components/BottomTabs'
import Fab from './components/Fab'
import Gate from './features/auth/Gate'
import Home from './features/home/Home'

function Placeholder({ title }: { title: string }) {
  return <main className="screen"><h1>{title}</h1></main>
}

export function Shell() {
  useRealtime()
  return (
    <>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/expenses" element={<Placeholder title="المصاريف" />} />
        <Route path="/stock" element={<Placeholder title="الأغراض" />} />
        <Route path="/plans" element={<Placeholder title="الطلعات" />} />
        <Route path="/more" element={<Placeholder title="المزيد" />} />
      </Routes>
      <Fab />
      <BottomTabs />
    </>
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
