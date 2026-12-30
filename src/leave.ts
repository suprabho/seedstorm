import { makeRoad, type Kit, type Road } from './math'
import { makePractice } from './practice'
import type { Snapshot } from './engine'

/**
 * Keeps a stray sideways swipe from leaving the game. Returns a function that undoes it.
 *
 * A trackpad swipe can be cancelled outright. A phone's own back gesture can't, so the game keeps one spare
 * step in the browser's history: the first back uses that up and calls `onBack`, and only a second one leaves.
 */
export function guardBack(onBack: () => void) {
  // Pinching to zoom arrives as a wheel with ctrlKey, and stays allowed. Nothing in the game scrolls sideways.
  const wheel = (e: WheelEvent) => { if (!e.ctrlKey && e.deltaX && Math.abs(e.deltaX) >= Math.abs(e.deltaY) && e.cancelable) e.preventDefault() }
  // Browsers skip steps that were added without a tap or key press, so the spare step is put back on the next one.
  const arm = () => { try { if (!history.state?.seedstorm) history.pushState({ seedstorm: true }, '') } catch { /* some frames don't allow it */ } }
  const pop = (e: PopStateEvent) => { if (!e.state?.seedstorm) onBack() }
  document.addEventListener('wheel', wheel, { passive: false })
  document.addEventListener('pointerup', arm); document.addEventListener('keydown', arm)
  addEventListener('popstate', pop)
  return () => {
    document.removeEventListener('wheel', wheel)
    document.removeEventListener('pointerup', arm); document.removeEventListener('keydown', arm)
    removeEventListener('popstate', pop)
  }
}

// ---------- the run in progress, kept on this device ----------
const KEY = 'math-road-run'
type Kept = { v: 1; seed: number; kit: Kit; practice?: string; check: string; at: Snapshot }
/** Tells whether a road rebuilt from its seed is the same one, in case an update changed how roads are made. */
const check = (r: Road) => JSON.stringify([r.start, r.monolith, r.bestCount, r.stages])

export const packRun = (road: Road, at: Snapshot): string => JSON.stringify({ v: 1, seed: road.seed, kit: road.kit, practice: road.practice, check: check(road), at } satisfies Kept)
export const unpackRun = (text: string | null): { road: Road; at: Snapshot } | null => {
  try {
    const k = JSON.parse(text ?? 'null') as Kept | null
    if (k?.v !== 1) return null
    const road = k.practice ? makePractice(k.practice, k.seed) : makeRoad(k.seed, k.kit)
    return check(road) === k.check ? { road, at: k.at } : null
  } catch { return null }
}
export const keepRun = (road: Road, at: Snapshot | null) => { if (at) try { localStorage.setItem(KEY, packRun(road, at)) } catch { /* nothing to be done */ } }
export const dropRun = () => { try { localStorage.removeItem(KEY) } catch { /* same */ } }
export const keptRun = () => { try { return unpackRun(localStorage.getItem(KEY)) } catch { return null } }
