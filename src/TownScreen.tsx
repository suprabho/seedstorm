import { GearSix, Lamp, MapTrifold, Plant, Play, Question } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import type { Region } from './engine'
import { sea } from './kit/iso-glass.js'
import { PLOT, Plot } from './Plot'
import { StepsMenu } from './Steps'
import { TOWN_HEIGHT, Trail, placeOf } from './Trail'
import { PLOTS, aimOf, status } from './path'
import { FACTS_NEEDED, NEED, freeLand, isBuilt, type PlotId, type Save } from './save'
import { BUILDINGS, WONDERS, type BuildingId, type WonderId } from './town'
import { Big, Dots, Plain, Round, Sheet, fmt } from './ui'
import { FACTS, sourceOf } from './wonders'

const isWonder = (id: PlotId): id is WonderId => WONDERS.some(w => w.id === id)
export const nameOf = (id: PlotId) => PLOTS.find(p => p.id === id)!.name
const DAY = 864e5
export const isDim = (s: Save, id: PlotId) => !isWonder(id) && isBuilt(s, id) && Date.now() - (s.skills[id]?.last ?? 0) > 3 * DAY
export const partOf = (s: Save, id: PlotId) => isBuilt(s, id) ? 1 : isWonder(id) ? (s.facts[id]?.length ?? 0) / FACTS_NEEDED : (s.right[id as BuildingId] ?? 0) / NEED
export const REGION_NAMES: Record<Region, string> = { coast: 'Coast', stepwell: 'Dusk', night: 'Night' }
export const regionsOf = (s: Save): Region[] => ['coast', ...(isBuilt(s, 'stepwell') ? ['stepwell' as const] : []), ...(isBuilt(s, 'planetarium') ? ['night' as const] : [])]

type Props = { save: Save; fresh: PlotId | null; sheet?: PlotId; region: Region; setRegion: (r: Region) => void; run: () => void; practise: (id: string) => void; study: (id: PlotId) => void; settings: () => void; map: () => void; ready: boolean }
/** `sheet` opens with that building's details showing. */
export function Town({ save, fresh, sheet, region, setRegion, run, practise, study, settings, map, ready }: Props) {
  const [open, setOpen] = useState<PlotId | null>(sheet ?? null)
  const back = useRef<HTMLCanvasElement>(null), list = useRef<HTMLDivElement>(null)
  useEffect(() => { const c = back.current!; c.width = 215; c.height = 450; sea(c.getContext('2d')!, 215, 450) }, [])
  // Open on the building that comes next, with the way to it in view.
  useEffect(() => {
    const i = PLOTS.findIndex(p => !isBuilt(save, p.id)), box = list.current!
    if (!fresh && i > 0) box.scrollTop = placeOf[i].top + PLOT.y - (box.clientHeight - 250) * 0.6
  }, [])
  // A building just finished sits at the top, so the five steps that lead on from it show below.
  useEffect(() => { if (fresh) list.current!.scrollTop = placeOf[PLOTS.findIndex(p => p.id === fresh)].top - 50 }, [fresh])
  const free = freeLand(save), aim = aimOf(save), regions = regionsOf(save)
  return (
    <div className="absolute inset-0 z-10 overflow-hidden">
      <canvas ref={back} aria-hidden className="absolute inset-0 size-full" />
      <div ref={list} className="absolute inset-0 isolate overflow-x-hidden overflow-y-auto pt-[max(.75rem,var(--sat))] pb-[calc(18rem+var(--sab))]">
        <div className="relative mx-auto w-[360px]" style={{ height: TOWN_HEIGHT }}>
          {PLOTS.map((p, i) => <Trail key={p.id} i={i} save={save} ready={ready} practise={practise} see={setOpen} />)}
          {PLOTS.map((p, i) => {
            const built = isBuilt(save, p.id), begun = save.claimed.includes(p.id), dim = isDim(save, p.id), can = begun || (aim?.id === p.id && aim.ready)
            return (
              <button key={p.id} id={`plot-${p.id}`} onClick={() => setOpen(p.id)} className="plot pointer-events-none absolute flex cursor-pointer flex-col items-center"
                style={{ left: placeOf[i].x - PLOT.x, top: placeOf[i].top, width: PLOT.w, height: 244 }}>
                <Plot id={p.id} part={partOf(save, p.id)} dim={dim} className={fresh === p.id ? 'rise' : ''} />
                {/* Only the building itself takes taps, so the steps beside it can be tapped too. */}
                <span className="pointer-events-auto absolute [clip-path:polygon(30%_0,70%_0,70%_50%,100%_68%,100%_78%,50%_100%,0_78%,0_68%,30%_50%)]" style={{ left: PLOT.x - 94, top: PLOT.y - 130, width: 188, height: 194 }} />
                <span className="pointer-events-auto absolute z-10 flex -translate-x-1/2 flex-col items-center leading-tight" style={{ left: PLOT.x + (i % 2 ? -20 : 20), top: 214 }}>
                  <b className="text-center text-lg leading-[1.1] whitespace-pre">{p.name.replace(' ', '\n')}</b>
                  {!built && <span className={`rounded-full px-2.5 text-base whitespace-nowrap ${can ? 'gold font-bold text-ink' : 'bg-ink/45'}`}>{begun ? 'Keep building' : can ? 'Ready to build' : `${fmt(p.land)} land`}</span>}
                  {dim && <span className="flex items-center gap-1 rounded-full bg-ink/45 px-2.5 text-base whitespace-nowrap"><Lamp weight="fill" /> Relight</span>}
                </span>
              </button>
            )
          })}
        </div>
      </div>
      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-3 p-3 pt-[max(.75rem,var(--sat))]">
        <p className="flex h-11 items-center gap-2 rounded-full pill px-4 text-xl font-bold whitespace-nowrap"><Plant weight="fill" className="text-seed" /> {fmt(free)} land</p>
        <span className="flex-1" />
        <button onClick={map} className="pointer-events-auto flex h-11 cursor-pointer items-center gap-2 rounded-full pill px-4 text-xl font-bold"><MapTrifold weight="fill" className="text-seed" /> Map</button>
        <Round label="Settings" onClick={settings}><GearSix weight="fill" /></Round>
      </header>
      <footer className="absolute inset-x-0 bottom-0 glass rounded-t-3xl px-5 pt-3 pb-[max(1.25rem,calc(var(--sab)+.5rem))]">
        {regions.length > 1 && (
          <div className="flex gap-2" role="radiogroup" aria-label="Where to run">
            {regions.map(r => <button key={r} role="radio" aria-checked={region === r} onClick={() => setRegion(r)} className={`h-11 flex-1 cursor-pointer rounded-xl text-lg font-semibold ${region === r ? 'bg-white text-ink' : 'bg-white/14'}`}>{REGION_NAMES[r]}</button>)}
          </div>
        )}
        <p className={`text-center text-lg leading-snug ${regions.length > 1 ? 'mt-2' : ''}`}>{status(save, fmt)}</p>
        <StepsMenu save={save} practise={practise} full={run} build={setOpen} ready={ready} skip />
      </footer>
      {open && <Detail id={open} save={save} close={() => setOpen(null)} study={() => { const id = open; setOpen(null); study(id) }} />}
    </div>
  )
}

export function Detail({ id, save, close, study }: { id: PlotId; save: Save; close: () => void; study: () => void }) {
  const p = PLOTS.find(q => q.id === id)!, built = isBuilt(save, id), begun = save.claimed.includes(id), free = freeLand(save), short = !begun && free < p.land
  const need = isWonder(id) ? FACTS_NEEDED : NEED, done = isWonder(id) ? save.facts[id]?.length ?? 0 : save.right[id as BuildingId] ?? 0
  return (
    <Sheet title={p.name} close={close}>
      <p className="mt-2 text-xl text-[#d6d2f4]">{p.idea}</p>
      <p className="mt-3 text-lg leading-snug"><b>{built ? 'Gives you:' : 'Will give you:'}</b> {p.gains}.</p>
      {!built && <div className="mt-3 flex items-center gap-3 text-lg"><Dots of={need} on={done} /> {done ? `${need - done} more to answer` : `${need} questions to answer`}</div>}
      {short && <p className="mt-3 text-lg leading-snug">You have {fmt(free)} of the {fmt(p.land)} land it needs. Every run clears more, win or lose.</p>}
      {!built && <Big onClick={study} disabled={short}><Question weight="bold" /> {begun ? 'Keep building' : `Use ${fmt(p.land)} land`}</Big>}
      {built && !isWonder(id) && <Big onClick={study}>{isDim(save, id) ? <><Lamp weight="fill" /> Relight the lamps</> : <><Play weight="fill" /> Practise</>}</Big>}
      {built && isWonder(id) && <Big onClick={study}><Question weight="bold" /> Learn something new</Big>}
      {built && isWonder(id) && (
        <ul className="mt-4 space-y-3 text-lg leading-snug">
          {FACTS[id].filter((_, i) => save.facts[id]?.includes(i)).map(f => <li key={f.page + f.ask}><b>{f.options[0]}.</b> {f.why} <a className="underline" href={sourceOf(f)} target="_blank" rel="noreferrer">Source</a></li>)}
        </ul>
      )}
      {!built && <Plain onClick={close}>Not now</Plain>}
    </Sheet>
  )
}
