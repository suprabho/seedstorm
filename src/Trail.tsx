import { Check, Plant, Question } from '@phosphor-icons/react'
import { useEffect, useRef } from 'react'
import type { Region } from './engine'
import { glassSprite, pool } from './kit/iso-glass.js'
import { PAL, tile } from './kit/iso-kit.js'
import { DPR, PLOT, made } from './Plot'
import { PRACTICE, nextStep, practiceOf } from './practice'
import { FACTS_NEEDED, NEED, freeLand, isBuilt, type PlotId, type Save } from './save'
import { BUILDINGS, WONDERS } from './town'
import { fmt } from './ui'

const PLOTS = [...BUILDINGS, ...WONDERS]
// How far down each stone is from the last, half a stone's width, and where a path leaves one plot and meets the next.
const EVERY = 28, STONE = 23, LEAVE = { x: 56, y: 49 }, MEET = { x: 64, y: 36 }
// The Stepwell is wider than its plot, so the path stops a little sooner.
const meetY = (i: number) => MEET.y + (PLOTS[i].id === 'stepwell' ? 18 : 0)
const needOf = (i: number) => (i < BUILDINGS.length ? NEED : FACTS_NEEDED)
/** The Coast's practice steps lead to the first building, so the way there is longer. */
const practiceOn = (i: number) => (i ? [] : PRACTICE.coast)
/** Which side of the town a building stands on, and how far down. Wonders ask more questions, so the way to them is longer. */
export const placeOf = PLOTS.reduce<{ x: number; top: number }[]>((out, _, i) => [...out, { x: i % 2 ? 92 : 268, top: i ? out[i - 1].top + LEAVE.y + needOf(i) * EVERY + meetY(i) : 34 + practiceOn(0).length * EVERY }], [])
export const TOWN_HEIGHT = placeOf[placeOf.length - 1].top + 264

/**
 * The building the path has reached: one already begun, or else the first not built. `ready` is when everything before its
 * questions is done, so the Granary waits for the practice steps. Others can still be opened and built early, but the town doesn't point to them.
 */
export const aimOf = (s: Save) => {
  const left = PLOTS.filter(p => !isBuilt(s, p.id)), begun = left.find(p => s.claimed.includes(p.id)), p = begun ?? left[0]
  return p && { ...p, begun: !!begun, ready: !!begun || (p.land <= freeLand(s) && (p !== PLOTS[0] || !nextStep(s.practised, 'coast'))) }
}
export type Step = { kind: 'practice' | 'land' | 'question'; n: number; id?: string; done: boolean; now: boolean }
/**
 * The way to a building: any practice steps, then enough land, then its questions. The path fills in order: enough land is
 * ticked only once the path has reached it, and the rest only when the player has really done it.
 * One step in the whole town is `now`, and it is the one the panel below the town offers.
 */
export const stepsTo = (s: Save, i: number, region: Region = 'coast'): Step[] => {
  const p = PLOTS[i], built = isBuilt(s, p.id), aim = aimOf(s), next = region === 'coast' ? nextStep(s.practised, 'coast')?.id : undefined
  const right = i < BUILDINGS.length ? s.right[p.id as keyof Save['right']] ?? 0 : s.facts[p.id as keyof Save['facts']]?.length ?? 0
  const steps: Step[] = [
    ...practiceOn(i).map((q, k) => ({ kind: 'practice' as const, n: k + 1, id: q.id, done: s.practised.includes(q.id), now: q.id === next })),
    { kind: 'land', n: 1, done: built || s.claimed.includes(p.id) || (aim?.id === p.id && aim.ready), now: false },
    ...Array.from({ length: needOf(i) }, (_, k) => ({ kind: 'question' as const, n: k + 1, done: built || k < right, now: false })),
  ]
  const first = !next && aim?.id === p.id && steps.find(q => q.kind !== 'practice' && !q.done)
  if (first) first.now = true
  return steps
}

/** Stepping stones slanting across from one building to the next. They lie beneath the buildings, so both ends tuck under. */
export function Trail({ i, save, region, ready, go, practise }: { i: number; save: Save; region: Region; ready: boolean; go: (id: PlotId, next: boolean) => void; practise: (id: string) => void }) {
  const p = PLOTS[i], steps = stepsTo(save, i, region), of = steps.length, side = i % 2 ? 1 : -1, end = placeOf[i].top + PLOT.y - meetY(i)
  const x1 = placeOf[i].x + side * MEET.x, x0 = (i % 2 ? 268 : 92) - side * LEAVE.x
  return <>{steps.map(({ kind, n, id, done, now }, k) => {
    const x = x0 + ((x1 - x0) * k) / (of - 1), y = end - (of - 1 - k) * EVERY
    const what = id ? `practice ${n}, ${practiceOf(id)!.name}` : kind === 'land' ? `clear ${fmt(p.land)} land` : `question ${n}`
    return (
      <button key={k} disabled={!!id && !ready} onClick={() => (id ? practise(id) : go(p.id, now && kind === 'question'))} aria-label={`${p.name}, step ${k + 1} of ${of}: ${what}${done ? ', done' : now ? ', next' : ''}`} aria-current={now ? 'step' : undefined}
        className="absolute grid h-[30px] w-[48px] cursor-pointer place-items-center" style={{ left: x - 24, top: y - 15 }}>
        <Stone look={done ? 'done' : now ? 'now' : 'later'} />
        <span className={`relative grid h-6 place-items-center text-[17px] leading-none font-bold ${done ? 'text-white' : 'text-ink'} ${done || now ? '' : 'opacity-60'}`}>{done ? <Check weight="bold" /> : id ? n : kind === 'land' ? <Plant weight="fill" /> : <Question weight="bold" />}</span>
      </button>
    )
  })}</>
}

const COLOURS = { done: PAL.leaf, now: PAL.seed, later: '#E3E0EE' }
function Stone({ look }: { look: keyof typeof COLOURS }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!, k = c.getContext('2d')!
    c.width = 60 * DPR; c.height = 46 * DPR; k.setTransform(DPR, 0, 0, DPR, 30 * DPR, 19 * DPR)
    pool(k, 0, 6, 20, PAL.shadow, 0.4)
    const g = glassSprite(made(`step-${look}`, () => [...tile(COLOURS[look], 0.2)]), { U: STONE, dpr: DPR })
    k.globalAlpha = look === 'later' ? 0.72 : 1; k.drawImage(g.canvas, g.x, g.y, g.w, g.h)
  }, [look])
  return <canvas ref={ref} aria-hidden className={`absolute -top-1 left-1/2 -ml-[30px] ${look === 'now' ? 'step-now' : ''}`} style={{ width: 60, height: 46 }} />
}
