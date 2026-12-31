import { useCallback, useEffect, useRef, useState } from 'react'
import { MEMORY, mergeSeen } from './deck'
import { practiceOf } from './practice'
import { BUILDINGS, WONDERS, type BuildingId, type WonderId } from './town'
import { FACTS } from './wonders'

export type PlotId = BuildingId | WonderId
export type Skill = { level: number; streak: number; last: number }
export type Save = {
  v: 1; since: number // when this town was begun; starting over makes a newer one, which then wins any merge
  land: number; runs: number; wins: number
  claimed: PlotId[]
  right: Partial<Record<BuildingId, number>> // questions answered towards a building, up to 3
  facts: Partial<Record<WonderId, number[]>> // which of a Wonder's questions have been answered right
  raised: Partial<Record<PlotId, number>> // the number of runs made when it was finished
  skills: Partial<Record<BuildingId, Skill>>
  seen: Partial<Record<PlotId, string[]>> // questions asked lately, oldest first, so that they don't come back soon
  practised: string[] // practice steps done, by id
  felled: PlotId[] // buildings whose full level has been won on the way to them
  mute: boolean
}
export const NEED = 3, FACTS_NEEDED = 6
export const empty = (since = 0): Save => ({ v: 1, since, land: 0, runs: 0, wins: 0, claimed: [], right: {}, facts: {}, raised: {}, skills: {}, seen: {}, practised: [], felled: [], mute: false })
/** Whether anything has been done in this town yet. */
export const played = (s: Save) => s.runs > 0 || s.claimed.length > 0 || s.practised.length > 0 || s.land > 0
const LAND = Object.fromEntries([...BUILDINGS, ...WONDERS].map(p => [p.id, p.land])) as Record<PlotId, number>
export const freeLand = (s: Save) => Math.max(0, s.land - s.claimed.reduce((n, id) => n + LAND[id], 0))
export const isBuilt = (s: Save, id: PlotId) => s.raised[id] !== undefined

/** Joins two copies of a town so that nothing earned in either is lost. */
export const merge = (a: Save, b: Save): Save => {
  if (a.since !== b.since) return a.since > b.since ? a : b
  const both = <K extends string, V>(x: Partial<Record<K, V>>, y: Partial<Record<K, V>>, f: (p: V, q: V) => V) => {
    const out: Partial<Record<K, V>> = { ...x }
    for (const k of Object.keys(y) as K[]) out[k] = out[k] === undefined ? y[k] : f(out[k]!, y[k]!)
    return out
  }
  return {
    v: 1, since: a.since, land: Math.max(a.land, b.land), runs: Math.max(a.runs, b.runs), wins: Math.max(a.wins, b.wins), mute: a.mute,
    claimed: [...new Set([...a.claimed, ...b.claimed])], right: both(a.right, b.right, Math.max), raised: both(a.raised, b.raised, Math.min),
    facts: both(a.facts, b.facts, (p, q) => [...new Set([...p, ...q])].sort((x, y) => x - y)), skills: both(a.skills, b.skills, (p, q) => (p.last >= q.last ? p : q)), seen: both(a.seen, b.seen, mergeSeen),
    practised: [...new Set([...a.practised, ...b.practised])], felled: [...new Set([...a.felled, ...b.felled])],
  }
}
/** Accepts only what looks like a save, so a bad backup can't break the game. */
export const clean = (x: unknown): Save | null => {
  if (!x || typeof x !== 'object' || (x as Save).v !== 1) return null
  const o = x as Save, n = (q: unknown, hi = 1e9) => (typeof q === 'number' && isFinite(q) ? Math.min(hi, Math.max(0, Math.floor(q))) : 0), out = empty(n(o.since, 1e14))
  out.land = n(o.land); out.runs = n(o.runs); out.wins = n(o.wins); out.mute = o.mute === true
  if (Array.isArray(o.claimed)) out.claimed = [...new Set(o.claimed.filter(id => id in LAND))]
  if (Array.isArray(o.practised)) out.practised = [...new Set(o.practised.filter(id => typeof id === 'string' && practiceOf(id)))]
  if (Array.isArray(o.felled)) out.felled = [...new Set(o.felled.filter(id => id in LAND))]
  for (const { id } of BUILDINGS) {
    if (o.right?.[id]) out.right[id] = n(o.right[id], NEED)
    const k = o.skills?.[id]; if (k) out.skills[id] = { level: Math.max(1, n(k.level, 3)), streak: n(k.streak, 9), last: n(k.last, 1e14) }
  }
  for (const { id } of WONDERS) { const f = o.facts?.[id]; if (Array.isArray(f)) out.facts[id] = [...new Set(f.filter(i => Number.isInteger(i) && i >= 0 && i < FACTS[id].length))] }
  for (const id of Object.keys(LAND) as PlotId[]) { const k = o.seen?.[id]; if (Array.isArray(k)) out.seen[id] = k.filter(q => typeof q === 'string' && /^\d{1,3}(:[a-z\d]{1,8})?$/.test(q)).slice(-MEMORY) }
  for (const id of Object.keys(LAND) as PlotId[]) if (o.raised?.[id] !== undefined && out.claimed.includes(id)) out.raised[id] = n(o.raised[id])
  return out
}
export const toBackup = (s: Save) => btoa(JSON.stringify(s))
export const fromBackup = (t: string) => { try { return clean(JSON.parse(atob(t.trim()))) } catch { return null } }

const KEY = 'math-road-town'
const readLocal = () => { try { return clean(JSON.parse(localStorage.getItem(KEY) ?? 'null')) } catch { return null } }
type Doc = { get(): Promise<{ exists: boolean; data(): unknown; metadata?: { fromCache?: boolean } }>; set(x: unknown): Promise<unknown> }
type Claude = { use(name: 'db'): Promise<{ doc(p: string): Doc } | null>; use(name: 'user'): Promise<{ id(): Promise<string | null> } | null> }

/** The town, kept on this device, and in the player's account too when the page is open in Claude. */
export function useSave() {
  const [save, set] = useState<Save>(() => readLocal() ?? empty())
  const [place, setPlace] = useState<'account' | 'device' | 'none'>('device')
  const now = useRef(save), doc = useRef<Doc | null>(null), timer = useRef(0), busy = useRef(false)
  const push = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = window.setTimeout(async () => {
      if (!doc.current || busy.current) { if (busy.current) push(); return }
      busy.current = true
      try { await doc.current.set(JSON.parse(JSON.stringify(now.current))); setPlace('account') } catch { setPlace('device') } finally { busy.current = false }
    }, 700)
  }, [])
  // Another tab, or the installed app, shares this storage. Joining what it saved keeps an old copy from wiping newer progress.
  const joined = useCallback(() => { const kept = readLocal(); return kept ? merge(now.current, kept) : now.current }, [])
  const put = useCallback((s: Save) => {
    now.current = s; set(s)
    try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { if (!doc.current) setPlace('none') }
    push()
  }, [push])
  const update = useCallback((f: (s: Save) => Save) => put(f(joined())), [put, joined])
  useEffect(() => {
    const other = (e: StorageEvent) => { if (e.key === KEY && e.newValue) { now.current = joined(); set(now.current) } }
    addEventListener('storage', other)
    return () => removeEventListener('storage', other)
  }, [joined])
  useEffect(() => {
    let gone = false
    void (async () => {
      const c = (window as unknown as { claude?: Claude }).claude
      // Outside Claude the only copy is on this device, so ask the browser not to clear it when space runs low.
      if (!c?.use) { void navigator.storage?.persist?.().catch(() => {}); return }
      try {
        const [db, user] = await Promise.all([c.use('db'), c.use('user')]), id = await user?.id()
        if (!db || !id) return
        const d = db.doc(`data/users/${id}/town`), snap = await d.get()
        if (gone || snap.metadata?.fromCache) return
        const kept = snap.exists ? clean(snap.data()) : null
        doc.current = d
        // A town that has never been played gives way to the stored one.
        if (kept) put(!played(now.current) ? kept : merge(now.current, kept)); else if (played(now.current)) push()
        setPlace('account')
      } catch { /* this device still keeps it */ }
    })()
    return () => { gone = true }
  }, [push, put])
  return { save, update, put, place }
}
