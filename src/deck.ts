import type { Rng } from './math'

/** How many questions each building remembers. It must be more than the kinds of question any building has. */
export const MEMORY = 30
/** One of 0 to n − 1: any that hasn't been seen yet, or else one of the half seen longest ago. `seen` is oldest first. */
export const notLately = (r: Rng, n: number, seen: number[], from = Array.from({ length: n }, (_, i) => i)): number => {
  const fresh = from.filter(i => !seen.includes(i)), old = [...from].sort((a, b) => seen.lastIndexOf(a) - seen.lastIndexOf(b))
  const pool = fresh.length ? fresh : old.slice(0, Math.ceil(old.length / 2))
  return pool[Math.floor(r() * pool.length)]
}
/** Puts a question at the end of the list, as the one seen most recently. */
export const remember = (seen: string[] = [], key: string) => [...seen.filter(k => k !== key), key].slice(-MEMORY)
/** Joins two lists. The one that already holds the other's newest question is ahead, so its order wins; `a` wins a tie. */
export const mergeSeen = (a: string[], b: string[]) => {
  const [first, last] = b.includes(a[a.length - 1]) && !a.includes(b[b.length - 1]) ? [a, b] : [b, a]
  return [...first.filter(k => !last.includes(k)), ...last].slice(-MEMORY)
}
