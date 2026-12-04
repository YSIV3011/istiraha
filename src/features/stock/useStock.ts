import { useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '../../components/Toast'
import { qk } from '../../data/queries'
import { useMe, useRepo } from '../../data/RepoContext'
import { nextLevel, type StockItem } from '../../lib/stock'
import { useJokes } from '../jokes/useJokes'

export function useStock() {
  const repo = useRepo()
  return useQuery({ queryKey: qk.stock, queryFn: () => repo.stock() })
}

/** One tap cycles the level. The screen updates at once; the server catches up. Marking خلص tells everyone. */
export function useCycleLevel() {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { meId, me } = useMe()
  const { joke } = useJokes()
  const pending = useRef(0)

  return async (id: string) => {
    const current = qc.getQueryData<StockItem[]>(qk.stock)?.find(i => i.id === id)
    if (!current) return
    const level = nextLevel(current.level)
    await qc.cancelQueries({ queryKey: qk.stock })
    qc.setQueryData<StockItem[]>(qk.stock, old =>
      old?.map(i => (i.id === id ? { ...i, level, updatedBy: meId, updatedAt: new Date().toISOString() } : i)))
    pending.current += 1
    try {
      await repo.setStockLevel(id, level)
      if (level === 'out') {
        repo.notify('stock_out', id).catch(() => {})
        toast(`${joke('stock_out', { item: current.name, name: me?.name })} بلّغنا الشباب 📣`)
      }
    } catch {
      toast('ما انحفظ، تأكد من النت 📡', 'err')
    } finally {
      pending.current -= 1
      // Refetch once the last tap has landed, so a quick double tap never flickers back.
      if (pending.current === 0) void qc.invalidateQueries({ queryKey: qk.stock })
    }
  }
}
