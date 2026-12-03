import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import type { ExpenseDraft } from '../../data/types'
import ExpenseForm from './ExpenseForm'

type Ctx = { openExpenseForm: (prefill?: Partial<ExpenseDraft>) => void }
const ExpenseFormCtx = createContext<Ctx>({ openExpenseForm: () => {} })

/** One expense form for the whole app. Pass an `id` in the prefill to edit; other fields prefill a new expense. */
export function ExpenseFormProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<{ key: number; prefill: Partial<ExpenseDraft> } | null>(null)
  const seq = useRef(0)
  const openExpenseForm = useCallback((prefill?: Partial<ExpenseDraft>) => setOpen({ key: ++seq.current, prefill: prefill ?? {} }), [])
  const value = useMemo(() => ({ openExpenseForm }), [openExpenseForm])
  return (
    <ExpenseFormCtx.Provider value={value}>
      {children}
      {open && <ExpenseForm key={open.key} prefill={open.prefill} onClose={() => setOpen(null)} />}
    </ExpenseFormCtx.Provider>
  )
}

export const useExpenseForm = () => useContext(ExpenseFormCtx)
