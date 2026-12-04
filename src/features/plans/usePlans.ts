import { useQuery } from '@tanstack/react-query'
import { qk } from '../../data/queries'
import { useRepo } from '../../data/RepoContext'

export function useNights() {
  const repo = useRepo()
  return useQuery({ queryKey: qk.nights, queryFn: () => repo.nights() })
}

export function useOutings() {
  const repo = useRepo()
  return useQuery({ queryKey: qk.outings, queryFn: () => repo.outings() })
}

export function useIdeas() {
  const repo = useRepo()
  return useQuery({ queryKey: qk.ideas, queryFn: () => repo.ideas() })
}

export function usePlaces() {
  const repo = useRepo()
  return useQuery({ queryKey: qk.places, queryFn: () => repo.places() })
}
