import { render, screen } from '@testing-library/react'
import App from './App'

it('renders the five tabs right-to-left for a joined member', async () => {
  render(<App />)
  for (const t of ['الرئيسية', 'المصاريف', 'الأغراض', 'الطلعات', 'المزيد']) expect(await screen.findByText(t)).toBeInTheDocument()
  expect(document.documentElement.dir).toBe('rtl')
  expect(document.documentElement.lang).toBe('ar')
})
