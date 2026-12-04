import { useCallback, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import builtIn from '../../content/jokes.json'
import { qk } from '../../data/queries'
import { useRepo } from '../../data/RepoContext'
import { mergePools, pickJoke, type JokeVars, type Situation } from '../../lib/jokes'

const BUILT_IN = builtIn as Record<Situation, string[]>

export function useInsideJokes() {
  const repo = useRepo()
  return useQuery({ queryKey: qk.insideJokes, queryFn: () => repo.insideJokes(), staleTime: 5 * 60_000 })
}

/** joke(situation, vars): a fresh random line from the built-in library plus the group's inside jokes. */
export function useJokes() {
  const { data: inside = [] } = useInsideJokes()
  const pool = useMemo(() => mergePools(BUILT_IN, inside), [inside])
  const joke = useCallback((s: Situation, vars: JokeVars = {}) => pickJoke(s, vars, pool), [pool])
  return { joke, pool }
}

/** One line that stays the same while the screen is open (no flicker on re-render). */
export function useJokeLine(s: Situation, vars: JokeVars = {}): string {
  const { pool } = useJokes()
  const [seed] = useState(Math.random)
  return pickJoke(s, vars, pool, () => seed)
}
