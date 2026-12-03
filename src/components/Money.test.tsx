import { render, screen } from '@testing-library/react'
import Money from './Money'

it('isolates the amount left-to-right inside Arabic text', () => {
  render(<p>عليك <Money h={1250} /> يا بطل</p>)
  const el = screen.getByText('12.50 ر.س')
  expect(el.tagName).toBe('BDI')
  expect(el).toHaveAttribute('dir', 'ltr')
})

it('applies the owed/owe tone', () => {
  render(<Money h={-300} sign tone="owe" />)
  expect(screen.getByText('-3.00 ر.س')).toHaveClass('money-owe')
})
