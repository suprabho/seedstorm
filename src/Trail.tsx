import { Check, Plant } from '@phosphor-icons/react'
import { useEffect, useRef } from 'react'
import { glassSprite, pool } from './kit/iso-glass.js'
import { PAL, tile } from './kit/iso-kit.js'
import { DPR, PLOT, made } from './Plot'
import { FACTS_NEEDED, NEED, freeLand, isBuilt, type PlotId, type Save } from './save'
import { BUILDINGS, WONDERS } from './town'
import { fmt } from './ui'

const PLOTS = [...BUILDINGS, ...WONDERS]
// How far down each stone is from the last, half a stone's width, and where a path leaves one plot and meets the next.
const EVERY = 28, STONE = 23, LEAVE = { x: 56, y: 49 }, MEET = { x: 64, y: 36 }
// The Stepwell is wider than its plot, so the path stops a little sooner.
const meetY = (i: number) => MEET.y + (PLOTS[i].id === 'stepwell' ? 18 : 0)
const needOf = (i: number) => (i < BUILDINGS.length ? NEED : FACTS_NEEDED)
/** Which side of the town a building stands on, and how far down. Wonders ask more questions, so the way to them is longer. */
export const placeOf = PLOTS.reduce<{ x: number; top: number }[]>((out, _, i) => [...out, { x: i % 2 ? 92 : 268, top: i ? out[i - 1].top + LEAVE.y + needOf(i) * EVERY + meetY(i) : 34 }], [])
export const TOWN_HEIGHT = placeOf[placeOf.length - 1].top + 264

/** What it takes to raise a building: clear its land, then answer its questions. `now` is the step to take next, or -1. */
export const stepsTo = (s: Save, i: number) => {
  const p = PLOTS[i], need = needOf(i), begun = s.claimed.includes(p.id)
  const right = i < BUILDINGS.length ? s.right[p.id as keyof Save['right']] ?? 0 : s.facts[p.id as keyof Save['facts']]?.length ?? 0
  const done = isBuilt(s, p.id) ? need + 1 : begun ? 1 + Math.min(need, right) : 0
  return { of: need + 1, done, now: done <= need && (begun || freeLand(s) >= p.land) ? done : -1 }
}

/** Stepping stones slanting across from one building to the next. They lie beneath the buildings, so both ends tuck under. */
export function Trail({ i, save, go }: { i: number; save: Save; go: (id: PlotId, next: boolean) => void }) {
  const p = PLOTS[i], { of, done, now } = stepsTo(save, i), side = i % 2 ? 1 : -1, end = placeOf[i].top + PLOT.y - meetY(i)
  const x1 = placeOf[i].x + side * MEET.x, x0 = (i % 2 ? 268 : 92) - side * LEAVE.x
  return <>{Array.from({ length: of }, (_, k) => {
    const x = x0 + ((x1 - x0) * k) / (of - 1), y = end - (of - 1 - k) * EVERY, what = k ? `question ${k}` : `clear ${fmt(p.land)} land`
    return (
      <button key={k} onClick={() => go(p.id, k === now)} aria-label={`${p.name}, step ${k + 1} of ${of}: ${what}${k < done ? ', done' : k === now ? ', next' : ''}`} aria-current={k === now ? 'step' : undefined}
        className="absolute grid h-[30px] w-[48px] cursor-pointer place-items-center" style={{ left: x - 24, top: y - 15 }}>
        <Stone look={k < done ? 'done' : k === now ? 'now' : 'later'} />
        <span className={`relative grid h-6 place-items-center text-[17px] leading-none font-bold ${k < done ? 'text-white' : 'text-ink'} ${k > done || now < 0 && k >= done ? 'opacity-60' : ''}`}>{k < done ? <Check weight="bold" /> : k ? k : <Plant weight="fill" />}</span>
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
