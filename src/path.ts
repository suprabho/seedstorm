import { PRACTICE, nextStep, type Practice } from './practice'
import { FACTS_NEEDED, NEED, freeLand, isBuilt, type PlotId, type Save } from './save'
import { BUILDINGS, WONDERS } from './town'

/**
 * The path through the town: five practice steps, a full level, then a building, and on to the next. Every screen asks `nextMove`
 * what comes next, so the stones, the panel below the town, the map and the screens after a run can't disagree.
 */
export const PLOTS = [...BUILDINGS, ...WONDERS]
export const needOf = (id: PlotId) => (BUILDINGS.some(b => b.id === id) ? NEED : FACTS_NEEDED)
/** The building the path has reached: the first one not built. Others can be built early, but the path doesn't skip ahead to them. */
export const aimOf = (s: Save) => {
  const p = PLOTS.find(q => !isBuilt(s, q.id))
  if (!p) return
  const begun = s.claimed.includes(p.id), short = begun ? 0 : Math.max(0, p.land - freeLand(s)), step = nextStep(s.practised, p.id)
  return { ...p, begun, short, step, ready: begun || (!step && !short) }
}
/** The building whose five steps are on show. Once everything stands, that is the last one. */
export const stretchOf = (s: Save): PlotId => (aimOf(s) ?? PLOTS[PLOTS.length - 1]).id
export type Move = { kind: 'practise'; step: Practice; n: number } | { kind: 'level' } | { kind: 'build'; id: PlotId; name: string; begun: boolean }
/** What to do next. A building already begun is finished before anything else. */
export const nextMove = (s: Save): Move => {
  const aim = aimOf(s)
  if (!aim) return { kind: 'level' }
  if (aim.step && !aim.begun) return { kind: 'practise', step: aim.step, n: PRACTICE[aim.id].indexOf(aim.step) + 1 }
  return aim.begun || (aim.ready && s.felled.includes(aim.id)) ? { kind: 'build', id: aim.id, name: aim.name, begun: aim.begun } : { kind: 'level' }
}
export type Step = { n: number; id: string; name: string; state: 'done' | 'now' | 'open' | 'later' }
/** The five steps to a building. Behind the path's furthest point all are done. Beyond it all are for later. */
export const stepsTo = (s: Save, id: PlotId): Step[] => {
  const aim = aimOf(s), at = PLOTS.findIndex(p => p.id === id), here = aim ? PLOTS.findIndex(p => p.id === aim.id) : PLOTS.length
  return PRACTICE[id].map((p, i) => ({
    n: i + 1, id: p.id, name: p.name,
    state: at < here ? 'done' : at > here ? 'later' : s.practised.includes(p.id) ? 'done' : p.id === aim!.step?.id ? 'now' : 'open',
  }))
}
/** A line about the building the path leads to. */
export const status = (s: Save, fmt: (n: number) => string) => {
  const aim = aimOf(s)
  return !aim ? 'Everything is built.' : aim.begun ? `The ${aim.name} is waiting for you.` : aim.step ? `Practice on the way to the ${aim.name}` : aim.short ? `${fmt(aim.short)} more land for the ${aim.name}` : `You have enough land for the ${aim.name}.`
}
