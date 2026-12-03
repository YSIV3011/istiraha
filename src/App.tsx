import { useEffect } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import BottomTabs from './components/BottomTabs'
import Fab from './components/Fab'

function Placeholder({ title }: { title: string }) {
  return <main className="screen"><h1>{title}</h1></main>
}

export function Shell() {
  return (
    <>
      <Routes>
        <Route path="/" element={<Placeholder title="استراحة" />} />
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

export default function App() {
  useEffect(() => {
    document.documentElement.dir = 'rtl'
    document.documentElement.lang = 'ar'
  }, [])
  return (
    <HashRouter>
      <Shell />
    </HashRouter>
  )
}
