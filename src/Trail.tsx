import { Check } from '@phosphor-icons/react'
import { useEffect, useRef } from 'react'
import { glassSprite, pool } from './kit/iso-glass.js'
import { PAL, tile } from './kit/iso-kit.js'
import { DPR, PLOT, made } from './Plot'
import { PLOTS, stepsTo } from './path'
import type { PlotId, Save } from './save'

// How far down each stone is from the last, half a stone's width, and where a path leaves one plot and meets the next.
const EVERY = 30, STONE = 23, LEAVE = { x: 70, y: 49 }, MEET = { x: 64, y: 36 }, STONES = 5
// The Stepwell is wider than its plot, so the path stops a little sooner.
const meetY = (i: number) => MEET.y + (PLOTS[i].id === 'stepwell' ? 18 : 0)
/** Which side of the town a building stands on, and how far down. */
export const placeOf = PLOTS.reduce<{ x: number; top: number }[]>((out, _, i) => [...out, { x: i % 2 ? 92 : 268, top: i ? out[i - 1].top + LEAVE.y + STONES * EVERY + meetY(i) : 70 }], [])
export const TOWN_HEIGHT = placeOf[placeOf.length - 1].top + 264

/**
 * Five stepping stones slanting across from one building to the next, one for each practice step on the way. They lie beneath the
 * buildings, so both ends tuck under. Stones the path hasn't reached open the building they lead to, which says what it needs.
 */
export function Trail({ i, save, ready, see, practise }: { i: number; save: Save; ready: boolean; see: (id: PlotId) => void; practise: (id: string) => void }) {
  const p = PLOTS[i], side = i % 2 ? 1 : -1, end = placeOf[i].top + PLOT.y - meetY(i), x1 = placeOf[i].x + side * MEET.x, x0 = (i % 2 ? 268 : 92) - side * LEAVE.x
  return <>{stepsTo(save, p.id).map(({ n, id, name, state }, k) => {
    const x = x0 + ((x1 - x0) * k) / (STONES - 1), y = end - (STONES - 1 - k) * EVERY, done = state === 'done', now = state === 'now'
    return (
      <button key={id} disabled={!ready} onClick={() => (state === 'later' ? see(p.id) : practise(id))} aria-label={`${p.name}, practice ${n} of ${STONES}: ${name}${done ? ', done' : now ? ', next' : ''}`} aria-current={now ? 'step' : undefined}
        className="absolute grid h-[30px] w-[48px] cursor-pointer place-items-center" style={{ left: x - 24, top: y - 15 }}>
        <Stone look={done ? 'done' : now ? 'now' : 'later'} />
        <span className={`relative grid h-6 place-items-center text-[17px] leading-none font-bold ${done ? 'text-white' : 'text-ink'} ${done || now ? '' : 'opacity-60'}`}>{done ? <Check weight="bold" /> : n}</span>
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
